"""
Payment Verification Endpoint
Allows users to verify/revalidate pending payments with Paystack
"""
import os
import requests
from decimal import Decimal
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from dotenv import load_dotenv

from database import get_db
import models
from security import get_current_user

load_dotenv()

router = APIRouter(prefix="/api/payments", tags=["payments"])

PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")
PAYSTACK_API_URL = "https://api.paystack.co/transaction/verify"


class VerifyPaymentRequest(BaseModel):
    reference: str


@router.post("/verify")
async def verify_payment(
    payload: VerifyPaymentRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Verify a payment with Paystack and credit user if successful.
    
    This handles cases where:
    - User paid but closed the app before confirmation
    - Webhook failed or was delayed
    - User wants to manually verify their payment
    
    Flow:
    1. Check if transaction already exists (idempotency)
    2. Query Paystack API to verify payment status
    3. If successful and not yet recorded, credit user account
    4. Create transaction record
    """
    reference = payload.reference.strip()
    
    # Check if transaction already processed
    existing_tx = db.query(models.Transaction).filter(
        models.Transaction.description.like(f"%{reference}%")
    ).first()
    
    if existing_tx:
        return {
            "status": "already_processed",
            "message": "This payment has already been recorded",
            "transaction": {
                "id": existing_tx.id,
                "amount": float(existing_tx.amount),
                "module": existing_tx.module.value,
                "created_at": existing_tx.created_at.isoformat()
            }
        }
    
    # Verify payment with Paystack API
    headers = {
        "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json"
    }
    
    try:
        response = requests.get(
            f"{PAYSTACK_API_URL}/{reference}",
            headers=headers,
            timeout=10
        )
        response.raise_for_status()
        result = response.json()
    except requests.exceptions.RequestException as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to verify payment with Paystack: {str(e)}"
        )
    
    # Check Paystack response
    if not result.get("status"):
        raise HTTPException(
            status_code=400,
            detail=result.get("message", "Payment verification failed")
        )
    
    data = result.get("data", {})
    payment_status = data.get("status")
    amount_kobo = data.get("amount", 0)
    amount_total_naira = Decimal(str(amount_kobo)) / Decimal('100')
    
    # Remove the 1.8% processing fee to get the base amount
    # Total = Base × 1.018, so Base = Total / 1.018
    amount_naira = (amount_total_naira / Decimal('1.018')).quantize(Decimal('0.01'))
    
    customer_email = data.get("customer", {}).get("email", "")
    
    # Validate payment status
    if payment_status != "success":
        return {
            "status": "payment_not_successful",
            "message": f"Payment status: {payment_status}",
            "paystack_status": payment_status
        }
    
    # Validate user email matches
    if customer_email.lower() != current_user.email.lower():
        raise HTTPException(
            status_code=403,
            detail="This payment belongs to a different user"
        )
    
    # Determine module from reference
    module = None
    if reference.startswith("DEPOSIT_"):
        module = models.ModuleType.deposits
    elif reference.startswith("SAVINGS_"):
        module = models.ModuleType.savings
    elif reference.startswith("SHARES_"):
        module = models.ModuleType.shares
    elif reference.startswith("LOAN_REPAY_"):
        module = models.ModuleType.loans
    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid payment reference format"
        )
    
    # Get user's account for this module
    account = db.query(models.Account).filter(
        models.Account.user_id == current_user.id,
        models.Account.module == module
    ).first()
    
    if not account:
        raise HTTPException(
            status_code=404,
            detail=f"Account not found for module: {module.value}"
        )
    
    # Credit account
    old_balance = account.balance
    account.balance = (account.balance + amount_naira).quantize(Decimal('0.01'))
    
    # Parse Paystack's paid_at timestamp
    paid_at_str = data.get("paid_at")
    paid_at = None
    if paid_at_str:
        try:
            # Paystack returns ISO format: "2026-12-29T13:11:23.000Z"
            paid_at = datetime.fromisoformat(paid_at_str.replace('Z', '+00:00'))
        except (ValueError, AttributeError):
            # If parsing fails, use current time as fallback
            paid_at = datetime.now(timezone.utc)
    else:
        paid_at = datetime.now(timezone.utc)
    
    # Create transaction record with actual payment time
    transaction = models.Transaction(
        user_id=current_user.id,
        module=module,
        tx_type=models.TxType.credit,
        amount=amount_naira,
        description=f"Monthly {module.value} payment (Ref: {reference})",
        balance_after=account.balance,
        created_at=paid_at  # Use Paystack's payment time, not validation time
    )
    db.add(transaction)
    
    db.commit()
    db.refresh(transaction)
    
    # Format payment time for user message
    paid_at_formatted = paid_at.strftime("%d %b %Y, %H:%M")
    
    return {
        "status": "success",
        "message": f"Payment verified! ₦{amount_naira:,.2f} credited to your {module.value} account (Paid: {paid_at_formatted})",
        "transaction": {
            "id": transaction.id,
            "amount": float(amount_naira),
            "module": module.value,
            "old_balance": float(old_balance),
            "new_balance": float(account.balance),
            "paid_at": paid_at.isoformat(),
            "created_at": transaction.created_at.isoformat()
        }
    }


@router.get("/pending")
async def get_pending_payments(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get list of successful Paystack payments that haven't been logged yet.
    
    Queries Paystack API for user's recent transactions and checks which ones
    are missing from our database.
    
    Note: Paystack's 'customer' filter parameter doesn't work reliably,
    so we fetch ALL recent transactions and filter by email in Python.
    """
    headers = {
        "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json"
    }
    
    try:
        # Query Paystack for ALL recent transactions (last 100)
        # We filter by email in Python because Paystack's customer param is unreliable
        response = requests.get(
            "https://api.paystack.co/transaction",
            headers=headers,
            params={
                "perPage": 100
            },
            timeout=10
        )
        response.raise_for_status()
        result = response.json()
    except requests.exceptions.RequestException as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to fetch transactions from Paystack: {str(e)}"
        )
    
    if not result.get("status"):
        raise HTTPException(
            status_code=400,
            detail=result.get("message", "Failed to fetch transactions")
        )
    
    paystack_transactions = result.get("data", [])
    pending_payments = []
    user_email_lower = current_user.email.lower()
    
    # Filter transactions for this user and check if logged
    for txn in paystack_transactions:
        # Only check successful transactions
        if txn.get("status") != "success":
            continue
        
        # Filter by user's email
        customer = txn.get("customer", {})
        txn_email = customer.get("email", "").lower()
        
        if txn_email != user_email_lower:
            continue  # Skip transactions from other users
        
        reference = txn.get("reference", "")
        
        # Check if already in database
        existing_tx = db.query(models.Transaction).filter(
            models.Transaction.description.like(f"%{reference}%")
        ).first()
        
        if not existing_tx:
            # This payment is not logged yet!
            amount_kobo = txn.get("amount", 0)
            amount_total_naira = float(amount_kobo) / 100
            
            # Remove the 1.8% processing fee to get the base amount
            # Total = Base × 1.018, so Base = Total / 1.018
            amount_naira = round(amount_total_naira / 1.018, 2)
            
            # Determine module from reference
            module = "unknown"
            if reference.startswith("DEPOSIT_"):
                module = "deposits"
            elif reference.startswith("SAVINGS_"):
                module = "savings"
            elif reference.startswith("SHARES_"):
                module = "shares"
            elif reference.startswith("LOAN_REPAY_"):
                module = "loans"
            
            pending_payments.append({
                "reference": reference,
                "amount": amount_naira,
                "module": module,
                "paid_at": txn.get("paid_at"),
                "channel": txn.get("channel")
            })
    
    return {
        "status": "success",
        "count": len(pending_payments),
        "pending_payments": pending_payments,
        "message": f"Found {len(pending_payments)} unlogged payment(s)" if pending_payments else "All payments are up to date!"
    }

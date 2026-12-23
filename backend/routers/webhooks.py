"""
Paystack Webhook Handler
Verifies and processes payment notifications from Paystack server-side
"""
import hashlib
import hmac
import os
from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Request, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select
from dotenv import load_dotenv

from database import get_db
import models

load_dotenv()

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])

# Use webhook secret for signature verification (more secure than API secret key)
PAYSTACK_WEBHOOK_SECRET = os.getenv("PAYSTACK_WEBHOOK_SECRET") or os.getenv("PAYSTACK_SECRET_KEY", "")


def verify_paystack_signature(payload: bytes, signature: str) -> bool:
    """
    Verify that the webhook came from Paystack by checking the signature.
    
    Args:
        payload: Raw request body as bytes
        signature: X-Paystack-Signature header value
        
    Returns:
        True if signature is valid, False otherwise
    """
    if not PAYSTACK_WEBHOOK_SECRET:
        print("⚠️ WARNING: PAYSTACK_WEBHOOK_SECRET not set!")
        return False
    
    # Compute HMAC SHA512 hash
    computed_signature = hmac.new(
        key=PAYSTACK_WEBHOOK_SECRET.encode('utf-8'),
        msg=payload,
        digestmod=hashlib.sha512
    ).hexdigest()
    
    return hmac.compare_digest(computed_signature, signature)


@router.post("/paystack")
async def paystack_webhook(
    request: Request,
    db: Session = Depends(get_db)
):
    """
    Handle Paystack webhook events.
    
    Paystack sends webhooks for:
    - charge.success (payment successful)
    - charge.failed (payment failed)
    - transfer.success (withdrawal sent)
    - transfer.failed (withdrawal failed)
    
    Reference: https://paystack.com/docs/payments/webhooks/
    """
    # Get raw body and signature
    body = await request.body()
    signature = request.headers.get("X-Paystack-Signature", "")
    
    # Verify signature
    if not verify_paystack_signature(body, signature):
        raise HTTPException(status_code=401, detail="Invalid signature")
    
    # Parse JSON payload
    try:
        event = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {str(e)}")
    
    event_type = event.get("event")
    data = event.get("data", {})
    
    print(f"📩 Received Paystack webhook: {event_type}")
    print(f"   Reference: {data.get('reference')}")
    
    # Handle different event types
    if event_type == "charge.success":
        await handle_payment_success(data, db)
    elif event_type == "charge.failed":
        await handle_payment_failed(data, db)
    else:
        print(f"ℹ️  Unhandled event type: {event_type}")
    
    return {"status": "success"}


async def handle_payment_success(data: dict, db: Session):
    """
    Handle successful payment from Paystack.
    
    Only credit the user's account AFTER Paystack confirms payment.
    """
    reference = data.get("reference", "")
    amount_kobo = data.get("amount", 0)
    amount_naira = Decimal(str(amount_kobo)) / Decimal('100')  # Convert kobo to naira with Decimal precision
    customer_email = data.get("customer", {}).get("email", "")
    status = data.get("status")
    
    # Validate payment is truly successful
    if status != "success":
        print(f"⚠️ Payment status is '{status}', not 'success'. Skipping.")
        return
    
    # Determine module and user from reference
    # Reference format: DEPOSIT_123456789, SAVINGS_123456789, etc.
    module = None
    user = None
    
    if reference.startswith("DEPOSIT_"):
        module = models.ModuleType.deposits
    elif reference.startswith("SAVINGS_"):
        module = models.ModuleType.savings
    elif reference.startswith("SHARES_"):
        module = models.ModuleType.shares
    elif reference.startswith("LOAN_REPAY_"):
        module = models.ModuleType.loans
    else:
        print(f"⚠️ Unknown reference format: {reference}")
        return
    
    # Find user by email
    user = db.query(models.User).filter(models.User.email == customer_email).first()
    if not user:
        print(f"⚠️ User not found: {customer_email}")
        return
    
    # Check if transaction already processed (idempotency check)
    existing_tx = db.query(models.Transaction).filter(
        models.Transaction.description.like(f"%{reference}%")
    ).first()
    
    if existing_tx:
        print(f"✅ Transaction already processed: {reference}")
        return
    
    try:
        # Get account with row-level locking
        account = db.execute(
            select(models.Account)
            .where(models.Account.user_id == user.id)
            .where(models.Account.module == module)
            .with_for_update()  # Lock row to prevent race conditions
        ).scalar_one_or_none()
        
        if not account:
            account = models.Account(
                user_id=user.id,
                module=module,
                balance=Decimal('0.00')
            )
            db.add(account)
            db.flush()
        
        # Process based on module
        if module == models.ModuleType.loans:
            # Loan repayment - find active loan and reduce balance
            await handle_loan_repayment(user, amount_naira, reference, account, db)
        else:
            # Regular deposit (deposits, savings, shares)
            account.balance = account.balance + amount_naira
            
            # Create transaction record
            transaction = models.Transaction(
                user_id=user.id,
                module=module,
                tx_type=models.TxType.credit,
                amount=amount_naira,
                description=f"Online payment (Ref: {reference})",
                balance_after=account.balance,
                created_at=datetime.now(timezone.utc)
            )
            db.add(transaction)
        
        db.commit()  # Atomically commits both balance update and ledger entry
        print(f"✅ Payment credited: {user.full_name} - ₦{amount_naira:,.2f} to {module.value}")
    except Exception as e:
        db.rollback()  # Rollback on any failure
        print(f"❌ Payment processing failed: {str(e)}")
        raise


async def handle_loan_repayment(user: models.User, amount: Decimal, reference: str, account: models.Account, db: Session):
    """Handle loan repayment specifically"""
    # Find active loans for this user
    loans = db.query(models.Loan).filter(
        models.Loan.user_id == user.id,
        models.Loan.status == models.LoanStatus.active
    ).order_by(models.Loan.disbursed_at).all()
    
    if not loans:
        print(f"⚠️ No active loans found for user {user.email}")
        return
    
    # Apply payment to oldest loan first
    loan = loans[0]
    
    # Record loan payment
    loan_payment = models.LoanPayment(
        loan_id=loan.id,
        user_id=user.id,
        amount=amount,
        note=f"Online payment (Ref: {reference})",
        paid_at=datetime.now(timezone.utc)
    )
    db.add(loan_payment)
    
    # Update loan balance
    loan.amount_repaid = loan.amount_repaid + amount
    
    # Check if loan is fully paid
    if loan.total_repayable - loan.amount_repaid <= Decimal('0.00'):
        loan.status = models.LoanStatus.completed
        print(f"🎉 Loan {loan.id} fully repaid!")
    
    # Update account balance (loans account shows total outstanding)
    if account:
        account.balance = max(Decimal('0.00'), account.balance - amount)
    
    # Create transaction record
    transaction = models.Transaction(
        user_id=user.id,
        module=models.ModuleType.loans,
        tx_type=models.TxType.debit,
        amount=amount,
        description=f"Loan repayment (Ref: {reference})",
        balance_after=account.balance if account else Decimal('0.00'),
        created_at=datetime.now(timezone.utc)
    )
    db.add(transaction)


async def handle_payment_failed(data: dict, db: Session):
    """
    Handle failed payment from Paystack.
    Log the failure but don't credit anything.
    """
    reference = data.get("reference", "")
    customer_email = data.get("customer", {}).get("email", "")
    
    print(f"❌ Payment failed: {customer_email} - {reference}")
    
    # TODO: Optionally notify user via email/SMS
    # TODO: Store failed payment attempts for analytics

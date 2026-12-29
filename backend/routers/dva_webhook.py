"""
DVA Webhook Handler
Processes Paystack webhooks for dedicated virtual account payments
"""
import os
import hashlib
import hmac
from decimal import Decimal
from datetime import datetime, timezone
from fastapi import APIRouter, Request, HTTPException
from sqlalchemy.orm import Session
from dotenv import load_dotenv

from database import SessionLocal
import models

load_dotenv()

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])

PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")


def verify_paystack_signature(payload: bytes, signature: str) -> bool:
    """Verify that webhook came from Paystack."""
    computed_signature = hmac.new(
        PAYSTACK_SECRET_KEY.encode('utf-8'),
        payload,
        hashlib.sha512
    ).hexdigest()
    return hmac.compare_digest(computed_signature, signature)


@router.post("/paystack/dva")
async def paystack_dva_webhook(request: Request):
    """
    Handle Paystack DVA webhook events.
    
    Event: dedicatedaccount.assign.success
    Triggered when: User transfers money to their DVA
    """
    # Get raw body for signature verification
    body = await request.body()
    signature = request.headers.get("x-paystack-signature", "")
    
    # Verify signature
    if not verify_paystack_signature(body, signature):
        raise HTTPException(status_code=401, detail="Invalid signature")
    
    # Parse JSON
    payload = await request.json()
    event = payload.get("event")
    data = payload.get("data", {})
    
    # We only care about successful DVA transfers
    if event != "dedicatedaccount.assign.success":
        return {"status": "ignored", "event": event}
    
    # Extract payment details
    customer_email = data.get("customer", {}).get("email", "").lower()
    amount_kobo = data.get("amount", 0)
    amount_naira = Decimal(str(amount_kobo)) / Decimal('100')
    narration = data.get("transaction", {}).get("narration", "")
    paid_at_str = data.get("transaction", {}).get("paid_at")
    
    # Parse paid_at timestamp
    paid_at = None
    if paid_at_str:
        try:
            paid_at = datetime.fromisoformat(paid_at_str.replace('Z', '+00:00'))
        except (ValueError, AttributeError):
            paid_at = datetime.now(timezone.utc)
    else:
        paid_at = datetime.now(timezone.utc)
    
    db = SessionLocal()
    
    try:
        # Find user by email
        user = db.query(models.User).filter(
            models.User.email == customer_email
        ).first()
        
        if not user:
            # Log and ignore - might be test payment or wrong email
            print(f"❌ DVA Webhook: User not found for email {customer_email}")
            return {"status": "ignored", "reason": "user_not_found"}
        
        # Try to extract reference from narration
        reference = extract_reference_from_narration(narration)
        
        if reference:
            # Check if we have a pending payment with this reference
            pending = db.query(models.PendingPayment).filter(
                models.PendingPayment.reference == reference,
                models.PendingPayment.user_id == user.id,
                models.PendingPayment.status == models.PaymentStatus.pending
            ).first()
            
            if pending:
                # Perfect! We know exactly which module this is for
                module = pending.module
                
                # Check if already processed (idempotency)
                existing_tx = db.query(models.Transaction).filter(
                    models.Transaction.description.like(f"%{reference}%")
                ).first()
                
                if existing_tx:
                    pending.status = models.PaymentStatus.completed
                    pending.completed_at = paid_at
                    db.commit()
                    return {"status": "already_processed"}
                
                # Credit user account
                account = db.query(models.Account).filter(
                    models.Account.user_id == user.id,
                    models.Account.module == module
                ).first()
                
                if not account:
                    # Create account if doesn't exist
                    account = models.Account(
                        user_id=user.id,
                        module=module,
                        balance=Decimal('0')
                    )
                    db.add(account)
                    db.flush()
                
                # Update balance
                account.balance = (account.balance + amount_naira).quantize(Decimal('0.01'))
                
                # Create transaction record
                transaction = models.Transaction(
                    user_id=user.id,
                    module=module,
                    tx_type=models.TxType.credit,
                    amount=amount_naira,
                    description=f"Monthly {module.value} payment (Ref: {reference})",
                    balance_after=account.balance,
                    created_at=paid_at
                )
                db.add(transaction)
                
                # Mark pending payment as completed
                pending.status = models.PaymentStatus.completed
                pending.completed_at = paid_at
                
                db.commit()
                
                print(f"✅ DVA Webhook: Credited ₦{amount_naira} to {user.email} {module.value} (Ref: {reference})")
                
                return {
                    "status": "success",
                    "message": f"Payment credited to {module.value}",
                    "reference": reference,
                    "amount": float(amount_naira)
                }
            else:
                # Reference not found in pending payments
                # Could be old reference or manual transfer
                print(f"⚠️ DVA Webhook: Reference {reference} not found in pending payments")
        
        # If we reach here: no reference or reference not found
        # Store as unassigned payment for user to claim later
        # For now, just log and return success
        print(f"⚠️ DVA Webhook: Unassigned payment ₦{amount_naira} from {customer_email}")
        print(f"   Narration: {narration}")
        
        # TODO: Create "unassigned_payments" table or notification
        # For now, we'll just log it
        
        return {
            "status": "unassigned",
            "message": "Payment received but needs manual assignment",
            "amount": float(amount_naira),
            "narration": narration
        }
        
    except Exception as e:
        db.rollback()
        print(f"❌ DVA Webhook Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        db.close()


def extract_reference_from_narration(narration: str) -> str:
    """
    Extract payment reference from bank transfer narration.
    Looks for patterns like: SHARES_164496480, SAVINGS_123, etc.
    """
    if not narration:
        return ""
    
    narration_upper = narration.upper()
    
    # Look for module prefixes
    modules = ["SHARES_", "SAVINGS_", "DEPOSIT_", "DEPOSITS_", "LOAN_", "LOAN_REPAY_"]
    
    for module_prefix in modules:
        if module_prefix in narration_upper:
            # Find the reference starting from this prefix
            start_idx = narration_upper.index(module_prefix)
            # Extract until we hit a non-alphanumeric character or end of string
            reference = ""
            for char in narration[start_idx:]:
                if char.isalnum() or char == "_":
                    reference += char
                else:
                    break
            
            if reference:
                return reference
    
    return ""

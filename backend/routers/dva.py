"""
Dedicated Virtual Account (DVA) Management
Handles DVA creation, initialization, and webhook processing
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

router = APIRouter(prefix="/api/dva", tags=["dva"])

PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")
PAYSTACK_API_URL = "https://api.paystack.co"


class InitPaymentRequest(BaseModel):
    module: str  # 'shares', 'savings', 'deposits', 'loans'
    amount: float
    reference: str


@router.get("/account")
async def get_dva_account(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get user's DVA account details. Creates one if doesn't exist.
    """
    # Check if user already has DVA
    if current_user.dva_account_number:
        return {
            "status": "success",
            "account": {
                "account_number": current_user.dva_account_number,
                "bank_name": current_user.dva_bank_name,
                "account_name": current_user.dva_account_name,
                "created_at": current_user.dva_created_at.isoformat() if current_user.dva_created_at else None
            }
        }
    
    # Create DVA via Paystack API
    headers = {
        "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "email": current_user.email,
        "first_name": current_user.full_name.split()[0] if current_user.full_name else "Member",
        "last_name": " ".join(current_user.full_name.split()[1:]) if len(current_user.full_name.split()) > 1 else "User",
        "phone": current_user.phone_number or "+2348000000000",  # Required by Paystack
        "preferred_bank": "wema-bank"  # or "titan-paystack"
    }
    
    try:
        # Step 1: Create customer
        customer_response = requests.post(
            f"{PAYSTACK_API_URL}/customer",
            json=payload,
            headers=headers,
            timeout=15
        )
        customer_response.raise_for_status()
        customer_data = customer_response.json()
        
        if not customer_data.get("status"):
            raise HTTPException(
                status_code=400,
                detail=customer_data.get("message", "Failed to create customer")
            )
        
        customer_code = customer_data["data"]["customer_code"]
        
        # Step 2: Create DVA for customer
        dva_response = requests.post(
            f"{PAYSTACK_API_URL}/dedicated_account",
            json={
                "customer": customer_code,
                "preferred_bank": "wema-bank"
            },
            headers=headers,
            timeout=15
        )
        dva_response.raise_for_status()
        dva_data = dva_response.json()
        
        if not dva_data.get("status"):
            raise HTTPException(
                status_code=400,
                detail=dva_data.get("message", "Failed to create dedicated account")
            )
        
        # Save DVA details to user
        dva_info = dva_data["data"]
        current_user.dva_account_number = dva_info["account_number"]
        current_user.dva_bank_name = dva_info["bank"]["name"]
        current_user.dva_account_name = dva_info["account_name"]
        current_user.dva_customer_id = customer_code
        current_user.dva_created_at = datetime.now(timezone.utc)
        
        db.commit()
        db.refresh(current_user)
        
        return {
            "status": "success",
            "message": "Dedicated account created successfully",
            "account": {
                "account_number": current_user.dva_account_number,
                "bank_name": current_user.dva_bank_name,
                "account_name": current_user.dva_account_name,
                "created_at": current_user.dva_created_at.isoformat()
            }
        }
        
    except requests.exceptions.RequestException as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to create dedicated account: {str(e)}"
        )


@router.post("/init")
async def initialize_dva_payment(
    payload: InitPaymentRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Initialize a DVA payment - creates pending payment record.
    User will transfer to their DVA with this reference in narration.
    """
    # Validate module
    try:
        module = models.ModuleType(payload.module)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid module")
    
    # Check if reference already exists
    existing = db.query(models.PendingPayment).filter(
        models.PendingPayment.reference == payload.reference
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=400,
            detail="Reference already exists. Please try again."
        )
    
    # Create pending payment record
    pending_payment = models.PendingPayment(
        user_id=current_user.id,
        reference=payload.reference,
        module=module,
        amount=Decimal(str(payload.amount)),
        status=models.PaymentStatus.pending,
        payment_method="dva"
    )
    
    db.add(pending_payment)
    db.commit()
    db.refresh(pending_payment)
    
    # Ensure user has DVA (create if not)
    if not current_user.dva_account_number:
        # This will trigger DVA creation
        dva_result = await get_dva_account(current_user, db)
        account_info = dva_result["account"]
    else:
        account_info = {
            "account_number": current_user.dva_account_number,
            "bank_name": current_user.dva_bank_name,
            "account_name": current_user.dva_account_name
        }
    
    return {
        "status": "success",
        "message": "Payment initialized. Transfer to your dedicated account.",
        "payment": {
            "reference": payload.reference,
            "amount": float(payload.amount),
            "module": payload.module,
            "account": account_info
        }
    }


@router.get("/pending/{reference}")
async def check_pending_payment(
    reference: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Check status of a pending DVA payment.
    Frontend polls this while user is on the "waiting for payment" screen.
    """
    pending = db.query(models.PendingPayment).filter(
        models.PendingPayment.reference == reference,
        models.PendingPayment.user_id == current_user.id
    ).first()
    
    if not pending:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    return {
        "status": "success",
        "payment": {
            "reference": pending.reference,
            "amount": float(pending.amount),
            "module": pending.module.value,
            "status": pending.status.value,
            "created_at": pending.created_at.isoformat(),
            "completed_at": pending.completed_at.isoformat() if pending.completed_at else None
        }
    }

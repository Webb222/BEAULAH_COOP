from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
import security

router = APIRouter(prefix="/api/withdrawals", tags=["withdrawals"])


# ── Create withdrawal request ─────────────────────────────────────────────────

@router.post("/request", response_model=schemas.WithdrawalRequestOut, status_code=status.HTTP_201_CREATED)
@router.post("", response_model=schemas.WithdrawalRequestOut, status_code=status.HTTP_201_CREATED)
@router.post("/", response_model=schemas.WithdrawalRequestOut, status_code=status.HTTP_201_CREATED)
def create_withdrawal_request(
    payload: schemas.WithdrawalRequestCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """User submits withdrawal request with bank details."""
    
    # Check if module is valid
    try:
        module_type = models.ModuleType(payload.module)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid module: {payload.module}")
    
    # Check user has sufficient balance (FIRST CHECK - on submission)
    account = (
        db.query(models.Account)
        .filter(
            models.Account.user_id == current_user.id,
            models.Account.module == module_type,
        )
        .first()
    )
    
    if not account or account.balance < payload.amount:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient balance. Available: ₦{account.balance if account else 0:,.2f}"
        )
    
    # Check for pending withdrawal requests (prevent duplicate pending requests)
    pending = (
        db.query(models.WithdrawalRequest)
        .filter(
            models.WithdrawalRequest.user_id == current_user.id,
            models.WithdrawalRequest.module == module_type,
            models.WithdrawalRequest.status == models.WithdrawalStatus.pending,
        )
        .first()
    )
    
    if pending:
        raise HTTPException(
            status_code=400,
            detail=f"You already have a pending withdrawal request for {payload.module}. Please wait for approval."
        )
    
    # Create withdrawal request (balance NOT deducted yet - only on approval)
    withdrawal = models.WithdrawalRequest(
        user_id        = current_user.id,
        module         = module_type,
        amount         = payload.amount,
        bank_name      = payload.bank_name,
        account_number = payload.account_number,
        account_name   = payload.account_name,
        phone_number   = payload.phone_number,  # Save phone number
        reason         = payload.reason,
        status         = models.WithdrawalStatus.pending,
    )
    
    db.add(withdrawal)
    db.commit()
    db.refresh(withdrawal)
    
    return withdrawal


# ── List user's withdrawal requests ───────────────────────────────────────────

@router.get("", response_model=List[schemas.WithdrawalRequestOut])
@router.get("/", response_model=List[schemas.WithdrawalRequestOut])
def list_withdrawal_requests(
    module: str = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """List all withdrawal requests for current user, optionally filtered by module."""
    query = db.query(models.WithdrawalRequest).filter(
        models.WithdrawalRequest.user_id == current_user.id
    )
    
    if module:
        try:
            module_type = models.ModuleType(module)
            query = query.filter(models.WithdrawalRequest.module == module_type)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid module: {module}")
    
    requests = query.order_by(models.WithdrawalRequest.requested_at.desc()).all()
    return requests


# ── Cancel pending withdrawal request ─────────────────────────────────────────

@router.delete("/{request_id}", status_code=status.HTTP_200_OK)
@router.post("/{request_id}/cancel", status_code=status.HTTP_200_OK)
def cancel_withdrawal_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Cancel a pending withdrawal request."""
    withdrawal = (
        db.query(models.WithdrawalRequest)
        .filter(
            models.WithdrawalRequest.id == request_id,
            models.WithdrawalRequest.user_id == current_user.id,
        )
        .first()
    )
    
    if not withdrawal:
        raise HTTPException(status_code=404, detail="Withdrawal request not found.")
    
    if withdrawal.status != models.WithdrawalStatus.pending:
        raise HTTPException(
            status_code=400,
            detail="Only pending withdrawal requests can be cancelled."
        )
    
    db.delete(withdrawal)
    db.commit()
    
    return {"message": "Withdrawal request cancelled successfully."}

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
import security

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=schemas.AccountSummaryOut)
def summary(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Return balances for all 4 modules in one request."""
    accounts = (
        db.query(models.Account)
        .filter(models.Account.user_id == current_user.id)
        .all()
    )
    balances = {acc.module.value: round(acc.balance, 2) for acc in accounts}
    return schemas.AccountSummaryOut(
        deposits = balances.get("deposits", 0.0),
        savings  = balances.get("savings",  0.0),
        loans    = balances.get("loans",    0.0),
        shares   = balances.get("shares",   0.0),
    )


@router.get("/my-card", response_model=schemas.MemberDetailOut)
def get_my_transaction_card(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Get current member's full transaction card (same view as admin sees) - limited to recent 50 transactions"""
    
    # Get balances
    accounts = db.query(models.Account).filter(
        models.Account.user_id == current_user.id
    ).all()
    balances = {acc.module.value: acc.balance for acc in accounts}
    
    # Get recent transactions (limited to 50 for speed, sorted by most recent first)
    transactions = db.query(models.Transaction).filter(
        models.Transaction.user_id == current_user.id
    ).order_by(models.Transaction.created_at.desc()).limit(50).all()
    
    return schemas.MemberDetailOut(
        user=schemas.UserBasicOut(
            id=current_user.id,
            full_name=current_user.full_name,
            email=current_user.email,
            member_id=current_user.member_id,
            society=current_user.society
        ),
        balances=balances,
        transactions=[
            schemas.TransactionOut(
                id=tx.id,
                module=tx.module.value,
                tx_type=tx.tx_type.value,
                amount=tx.amount,
                description=tx.description,
                balance_after=tx.balance_after,
                created_at=tx.created_at
            )
            for tx in transactions
        ]
    )

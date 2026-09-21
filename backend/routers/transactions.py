from typing import List
from fastapi import APIRouter, Depends, HTTPException, Path, status
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
import security

router = APIRouter(prefix="/api/{module}", tags=["transactions"])

MODULES = {m.value for m in models.ModuleType}


def _validate_module(module: str) -> models.ModuleType:
    if module not in MODULES:
        raise HTTPException(status_code=404, detail=f"Module '{module}' not found.")
    return models.ModuleType(module)


def _get_account(user: models.User, module: models.ModuleType, db: Session) -> models.Account:
    acc = (
        db.query(models.Account)
        .filter(models.Account.user_id == user.id, models.Account.module == module)
        .first()
    )
    if not acc:
        # Auto-create if somehow missing
        acc = models.Account(user_id=user.id, module=module, balance=0.0)
        db.add(acc)
        db.commit()
        db.refresh(acc)
    return acc


# ── Balance ───────────────────────────────────────────────────────────────────

@router.get("/balance", response_model=schemas.BalanceOut)
def get_balance(
    module: str = Path(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    mod = _validate_module(module)
    acc = _get_account(current_user, mod, db)
    return schemas.BalanceOut(module=module, balance=round(acc.balance, 2))


# ── Transaction history ───────────────────────────────────────────────────────

@router.get("/transactions", response_model=List[schemas.TransactionOut])
def get_transactions(
    module: str = Path(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    mod = _validate_module(module)
    txs = (
        db.query(models.Transaction)
        .filter(
            models.Transaction.user_id == current_user.id,
            models.Transaction.module  == mod,
        )
        .order_by(models.Transaction.created_at.desc())
        .all()
    )
    return txs


# ── Credit ────────────────────────────────────────────────────────────────────

@router.post("/credit", response_model=schemas.TransactionOut, status_code=status.HTTP_201_CREATED)
def credit(
    payload: schemas.TransactionRequest,
    module: str = Path(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    mod = _validate_module(module)
    acc = _get_account(current_user, mod, db)
    acc.balance = round(acc.balance + payload.amount, 2)

    tx = models.Transaction(
        user_id       = current_user.id,
        module        = mod,
        tx_type       = models.TxType.credit,
        amount        = payload.amount,
        description   = payload.description or "Credit",
        balance_after = acc.balance,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


# ── Debit ─────────────────────────────────────────────────────────────────────

@router.post("/debit", response_model=schemas.TransactionOut, status_code=status.HTTP_201_CREATED)
def debit(
    payload: schemas.TransactionRequest,
    module: str = Path(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    mod = _validate_module(module)
    acc = _get_account(current_user, mod, db)

    if payload.amount > acc.balance:
        raise HTTPException(status_code=400, detail="Insufficient balance.")

    acc.balance = round(acc.balance - payload.amount, 2)

    tx = models.Transaction(
        user_id       = current_user.id,
        module        = mod,
        tx_type       = models.TxType.debit,
        amount        = payload.amount,
        description   = payload.description or "Debit",
        balance_after = acc.balance,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx

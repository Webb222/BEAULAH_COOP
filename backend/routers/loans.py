from datetime import datetime, timezone, timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
import security
from utils.email import send_loan_approval_email, send_loan_rejection_email

router = APIRouter(prefix="/api/loans", tags=["loans"])


def _to_loan_out(loan: models.Loan) -> schemas.LoanOut:
    """Convert ORM Loan → LoanOut, computing outstanding balance."""
    return schemas.LoanOut(
        id                = loan.id,
        principal         = loan.principal,
        interest_rate     = loan.interest_rate,
        tenure_months     = loan.tenure_months,
        monthly_repayment = loan.monthly_repayment,
        total_repayable   = loan.total_repayable,
        amount_repaid     = loan.amount_repaid,
        outstanding       = round(loan.total_repayable - loan.amount_repaid, 2),
        purpose           = loan.purpose,
        status            = loan.status.value,
        disbursed_at      = loan.disbursed_at,
        due_date          = loan.due_date,
        payments          = [
            schemas.LoanPaymentOut(
                id      = p.id,
                loan_id = p.loan_id,
                amount  = p.amount,
                note    = p.note,
                paid_at = p.paid_at,
            )
            for p in sorted(loan.payments, key=lambda x: x.paid_at, reverse=True)
        ],
    )


# ── Apply for a loan ──────────────────────────────────────────────────────────

@router.post("/apply", response_model=schemas.LoanOut, status_code=status.HTTP_201_CREATED)
def apply_loan(
    payload: schemas.LoanApplicationRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    # Check if user has any pending loans
    pending_loan = db.query(models.Loan).filter(
        models.Loan.user_id == current_user.id,
        models.Loan.status == models.LoanStatus.pending
    ).first()
    
    if pending_loan:
        raise HTTPException(
            status_code=400, 
            detail="You already have a pending loan application. Please wait for approval or cancel it first."
        )
    
    # User applies for loan WITHOUT interest rate - admin will set it later
    # Loan is created with pending status until admin approves
    
    loan = models.Loan(
        user_id           = current_user.id,
        principal         = payload.principal,
        interest_rate     = 0.0,  # Admin sets this on approval
        tenure_months     = payload.tenure_months,
        monthly_repayment = 0.0,  # Calculated after admin sets rate
        total_repayable   = payload.principal,  # Will be updated on approval
        amount_repaid     = 0.0,
        purpose           = payload.purpose,
        bank_name         = payload.bank_name,
        account_number    = payload.account_number,
        account_name      = payload.account_name,
        phone_number      = payload.phone_number,
        guarantor_name    = payload.guarantor_name,
        guarantor_phone   = payload.guarantor_phone,
        status            = models.LoanStatus.pending,  # Pending until admin approves
        due_date          = None,  # Set after approval
    )
    db.add(loan)
    db.commit()
    db.refresh(loan)
    
    # After admin approves and sets interest rate, they call approve_loan.py
    # which will calculate monthly_repayment, total_repayable, and due_date
    
    return _to_loan_out(loan)


# ── List all loans for current user ───────────────────────────────────────────

@router.get("/", response_model=List[schemas.LoanOut])
def list_loans(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """List all loans for current user - OPTIMIZED with eager loading"""
    from sqlalchemy.orm import joinedload
    
    # Eager load payments to prevent N+1 query
    loans = (
        db.query(models.Loan)
        .filter(models.Loan.user_id == current_user.id)
        .options(joinedload(models.Loan.payments))
        .order_by(models.Loan.disbursed_at.desc())
        .all()
    )
    return [_to_loan_out(l) for l in loans]


# ── Summary — MUST be before /{loan_id} to avoid shadowing ───────────────────

@router.get("/summary/overview", response_model=schemas.LoanSummaryOut)
def loan_summary(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    # Only include active and completed loans in summary (exclude pending)
    loans = db.query(models.Loan).filter(
        models.Loan.user_id == current_user.id,
        models.Loan.status.in_([models.LoanStatus.active, models.LoanStatus.completed])
    ).all()

    total_borrowed    = sum(l.principal       for l in loans)
    total_repaid      = sum(l.amount_repaid   for l in loans)
    total_outstanding = sum(round(l.total_repayable - l.amount_repaid, 2) for l in loans)
    active_loans      = sum(1 for l in loans if l.status == models.LoanStatus.active)
    completed_loans   = sum(1 for l in loans if l.status == models.LoanStatus.completed)

    return schemas.LoanSummaryOut(
        total_borrowed    = round(total_borrowed, 2),
        total_repaid      = round(total_repaid, 2),
        total_outstanding = round(total_outstanding, 2),
        active_loans      = active_loans,
        completed_loans   = completed_loans,
    )


# ── Get a single loan ─────────────────────────────────────────────────────────

@router.get("/{loan_id}", response_model=schemas.LoanOut)
def get_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    loan = db.query(models.Loan).filter(
        models.Loan.id      == loan_id,
        models.Loan.user_id == current_user.id,
    ).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")
    return _to_loan_out(loan)


    return _to_loan_out(loan)


# ── Admin: Approve loan and set interest rate ─────────────────────────────────

@router.put("/{loan_id}/approve", response_model=schemas.LoanOut)
def approve_loan(
    loan_id: int,
    interest_rate: float,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
    background_tasks: BackgroundTasks = None
):
    """
    Admin endpoint to approve loan and set interest rate.
    This calculates monthly payment, total repayable, and updates account balance.
    Creates notification for user and changes loan status from pending to active.
    """
    from decimal import Decimal
    from routers.notifications import create_notification, NotificationCreate
    
    loan = db.query(models.Loan).filter(models.Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")
    
    if loan.status != models.LoanStatus.pending:
        raise HTTPException(status_code=400, detail="Only pending loans can be approved.")
    
    # Convert interest_rate to Decimal for calculations
    interest_rate_decimal = Decimal(str(interest_rate))
    
    # Calculate loan details based on admin-set interest rate
    total_interest    = (loan.principal * (interest_rate_decimal / Decimal('100')) * Decimal(str(loan.tenure_months))).quantize(Decimal('0.01'))
    total_repayable   = (loan.principal + total_interest).quantize(Decimal('0.01'))
    monthly_repayment = (total_repayable / Decimal(str(loan.tenure_months))).quantize(Decimal('0.01'))
    due_date          = datetime.now(timezone.utc) + timedelta(days=30 * loan.tenure_months)
    
    # Update loan
    loan.interest_rate     = interest_rate_decimal
    loan.monthly_repayment = monthly_repayment
    loan.total_repayable   = total_repayable
    loan.due_date          = due_date
    loan.status            = models.LoanStatus.active
    
    # Update loans account balance
    acc = (
        db.query(models.Account)
        .filter(
            models.Account.user_id == loan.user_id,
            models.Account.module  == models.ModuleType.loans,
        )
        .first()
    )
    if not acc:
        acc = models.Account(user_id=loan.user_id, module=models.ModuleType.loans, balance=Decimal('0.00'))
        db.add(acc)
    
    acc.balance = (acc.balance + total_repayable).quantize(Decimal('0.01'))
    
    # Log as a transaction (credit = money received)
    tx = models.Transaction(
        user_id       = loan.user_id,
        module        = models.ModuleType.loans,
        tx_type       = models.TxType.credit,
        amount        = loan.principal,
        description   = f"Loan disbursed — {loan.purpose}",
        balance_after = acc.balance,
    )
    db.add(tx)
    
    # Create notification for user
    notification = NotificationCreate(
        user_id=loan.user_id,
        title="🎉 Loan Application Approved!",
        message=f"Great news! Your loan application for ₦{loan.principal:,.2f} has been approved. The funds will be disbursed to your bank account ({loan.bank_name} - {loan.account_number[-4:]}). Monthly repayment: ₦{monthly_repayment:,.2f} for {loan.tenure_months} months.",
        type="approval",
        priority="high",
        data={
            "loan_id": loan.id,
            "principal": float(loan.principal),
            "interest_rate": float(interest_rate),
            "tenure_months": loan.tenure_months,
            "monthly_repayment": float(monthly_repayment),
            "total_repayable": float(total_repayable),
            "bank_name": loan.bank_name,
            "account_number": loan.account_number[-4:]  # Last 4 digits only
        }
    )
    create_notification(db, notification)
    
    db.commit()
    db.refresh(loan)
    
    # Send email notification in background AFTER response
    if background_tasks:
        user = db.query(models.User).filter(models.User.id == loan.user_id).first()
        if user:
            background_tasks.add_task(
                send_loan_approval_email,
                member_email=user.email,
                member_name=user.full_name,
                loan_amount=float(loan.principal),
                loan_type=loan.purpose or "Personal Loan"
            )
    
    return _to_loan_out(loan)


# ── Admin: Reject loan application ────────────────────────────────────────────

@router.put("/{loan_id}/reject", status_code=status.HTTP_200_OK)
def reject_loan(
    loan_id: int,
    reason: str = "Your loan application has been reviewed and cannot be approved at this time.",
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
    background_tasks: BackgroundTasks = None
):
    """
    Admin endpoint to reject a pending loan application.
    Creates a rejection notification for the user and deletes the loan application.
    """
    from routers.notifications import create_notification, NotificationCreate
    
    loan = db.query(models.Loan).filter(models.Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")
    
    if loan.status != models.LoanStatus.pending:
        raise HTTPException(
            status_code=400, 
            detail="Only pending loan applications can be rejected."
        )
    
    # Store loan details before deletion for notification
    user_id = loan.user_id
    principal = loan.principal
    purpose = loan.purpose
    
    # Create notification for user BEFORE deleting
    notification = NotificationCreate(
        user_id=user_id,
        title="❌ Loan Application Declined",
        message=f"Your loan application for ₦{principal:,.2f} has been reviewed and declined. {reason} Please contact your cooperative society for more information.",
        type="rejection",
        priority="normal",
        data={
            "loan_id": loan.id,
            "principal": float(principal),
            "purpose": purpose,
            "reason": reason
        }
    )
    create_notification(db, notification)
    
    # Send email notification before deleting (in background)
    if background_tasks:
        user = db.query(models.User).filter(models.User.id == user_id).first()
        if user:
            background_tasks.add_task(
                send_loan_rejection_email,
                member_email=user.email,
                member_name=user.full_name,
                loan_amount=float(principal),
                loan_type=purpose or "Personal Loan",
                reason=reason
            )
    
    # Delete the loan application
    db.delete(loan)
    db.commit()
    
    return {"message": "Loan application rejected successfully"}


# ── Make a repayment ──────────────────────────────────────────────────────────

@router.post("/{loan_id}/repay", response_model=schemas.LoanOut, status_code=status.HTTP_201_CREATED)
def repay_loan(
    loan_id: int,
    payload: schemas.LoanPaymentRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    loan = db.query(models.Loan).filter(
        models.Loan.id      == loan_id,
        models.Loan.user_id == current_user.id,
    ).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")
    if loan.status == models.LoanStatus.completed:
        raise HTTPException(status_code=400, detail="This loan is already fully repaid.")

    from decimal import Decimal
    
    # Convert payload.amount to Decimal
    amount_decimal = Decimal(str(payload.amount))
    
    outstanding = (loan.total_repayable - loan.amount_repaid).quantize(Decimal('0.01'))
    
    # Minimum payment validation
    if amount_decimal < Decimal('100.00'):
        raise HTTPException(
            status_code=400,
            detail=f"Minimum repayment amount is ₦100.00",
        )
    
    # Allow overpayment - users can pay more than outstanding if they want
    # This allows early loan clearance at any time before the last month
    actual_payment = min(amount_decimal, loan.total_repayable - loan.amount_repaid).quantize(Decimal('0.01'))
    
    # If they overpay, we only apply up to the outstanding amount
    if amount_decimal > outstanding:
        # Log that they overpaid but we're only applying what's needed
        payload.note = f"{payload.note or 'Loan repayment'} (Paid: ₦{amount_decimal:,.2f}, Applied: ₦{actual_payment:,.2f})"
        amount_decimal = actual_payment

    # Record payment
    payment = models.LoanPayment(
        loan_id = loan.id,
        user_id = current_user.id,
        amount  = amount_decimal,
        note    = payload.note or "Loan repayment",
    )
    db.add(payment)

    loan.amount_repaid = (loan.amount_repaid + amount_decimal).quantize(Decimal('0.01'))

    # Mark completed if fully paid
    if (loan.total_repayable - loan.amount_repaid).quantize(Decimal('0.01')) <= Decimal('0'):
        loan.status = models.LoanStatus.completed

    # Update account balance (debit = reducing outstanding)
    acc = (
        db.query(models.Account)
        .filter(
            models.Account.user_id == current_user.id,
            models.Account.module  == models.ModuleType.loans,
        )
        .first()
    )
    if acc:
        acc.balance = max(Decimal('0.00'), (acc.balance - amount_decimal).quantize(Decimal('0.01')))

    # Log as a transaction (debit = repayment reduces balance owed)
    tx = models.Transaction(
        user_id       = current_user.id,
        module        = models.ModuleType.loans,
        tx_type       = models.TxType.debit,
        amount        = amount_decimal,
        description   = payload.note or "Loan repayment",
        balance_after = acc.balance if acc else Decimal('0.00'),
    )
    db.add(tx)
    db.commit()
    db.refresh(loan)
    return _to_loan_out(loan)


# ── Clear all loans data (for testing) ────────────────────────────────────────

@router.delete("/clear-all")
def clear_all_loans(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Delete all loans, payments, and reset loans account balance to 0 for current user."""
    # Delete all loan payments
    db.query(models.LoanPayment).filter(models.LoanPayment.user_id == current_user.id).delete()
    
    # Delete all loans
    db.query(models.Loan).filter(models.Loan.user_id == current_user.id).delete()
    
    # Delete all loan transactions
    db.query(models.Transaction).filter(
        models.Transaction.user_id == current_user.id,
        models.Transaction.module == models.ModuleType.loans,
    ).delete()
    
    # Reset loans account balance
    acc = (
        db.query(models.Account)
        .filter(
            models.Account.user_id == current_user.id,
            models.Account.module == models.ModuleType.loans,
        )
        .first()
    )
    if acc:
        acc.balance = 0.0
    
    db.commit()
    return {"message": "All loans data cleared successfully."}


# ── Cancel/Delete a pending loan ──────────────────────────────────────────────

@router.delete("/{loan_id}", status_code=status.HTTP_200_OK)
def cancel_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Cancel a pending loan application. Only pending loans can be cancelled."""
    loan = db.query(models.Loan).filter(
        models.Loan.id == loan_id,
        models.Loan.user_id == current_user.id,
    ).first()
    
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")
    
    if loan.status != models.LoanStatus.pending:
        raise HTTPException(
            status_code=400, 
            detail="Only pending loan applications can be cancelled."
        )
    
    db.delete(loan)
    db.commit()
    
    return {"message": "Loan application cancelled successfully."}

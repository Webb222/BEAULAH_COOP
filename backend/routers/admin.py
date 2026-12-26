from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import func, select
from decimal import Decimal

from database import get_db
import models
import schemas
import security
from routers.notifications import create_notification, NotificationCreate
from utils.email import send_withdrawal_status_email

router = APIRouter(prefix="/api/admin", tags=["admin"])


# ── Get all pending loan applications ─────────────────────────────────────────

@router.get("/loans/pending", response_model=List[schemas.LoanOutWithUser])
def get_pending_loans(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Get all pending loan applications (admin only)"""
    # TODO: Add admin role check
    
    loans = db.query(models.Loan).filter(
        models.Loan.status == models.LoanStatus.pending
    ).all()
    
    return [
        schemas.LoanOutWithUser(
            id=loan.id,
            principal=loan.principal,
            interest_rate=loan.interest_rate,
            tenure_months=loan.tenure_months,
            monthly_repayment=loan.monthly_repayment,
            total_repayable=loan.total_repayable,
            amount_repaid=loan.amount_repaid,
            outstanding=round(loan.total_repayable - loan.amount_repaid, 2),
            purpose=loan.purpose,
            status=loan.status.value,
            disbursed_at=loan.disbursed_at,
            due_date=loan.due_date,
            user=schemas.UserBasicOut(
                id=loan.user.id,
                full_name=loan.user.full_name,
                email=loan.user.email,
                member_id=loan.user.member_id
            ),
            payments=[]
        )
        for loan in loans
    ]


# ── Get all pending withdrawal requests ───────────────────────────────────────

@router.get("/withdrawals/pending", response_model=List[schemas.WithdrawalRequestOutWithUser])
def get_pending_withdrawals(
    module: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Get all pending withdrawal requests for a module (admin only)"""
    # TODO: Add admin role check
    
    try:
        module_enum = models.ModuleType(module)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid module type")
    
    withdrawals = db.query(models.WithdrawalRequest).filter(
        models.WithdrawalRequest.module == module_enum,
        models.WithdrawalRequest.status == models.WithdrawalStatus.pending
    ).all()
    
    return [
        schemas.WithdrawalRequestOutWithUser(
            id=w.id,
            module=w.module.value,
            amount=w.amount,
            bank_name=w.bank_name,
            account_number=w.account_number,
            account_name=w.account_name,
            phone_number=w.phone_number,
            reason=w.reason,
            status=w.status.value,
            requested_at=w.requested_at,
            processed_at=w.processed_at,
            user=schemas.UserBasicOut(
                id=w.user.id,
                full_name=w.user.full_name,
                email=w.user.email,
                member_id=w.user.member_id
            )
        )
        for w in withdrawals
    ]


# ── Approve withdrawal request ────────────────────────────────────────────────

@router.post("/withdrawals/{withdrawal_id}/approve")
def approve_withdrawal_request(
    withdrawal_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
    background_tasks: BackgroundTasks = None
):
    """Approve a withdrawal request, process the debit, and delete the request (admin only)"""
    # TODO: Add admin role check
    
    withdrawal = db.query(models.WithdrawalRequest).filter(
        models.WithdrawalRequest.id == withdrawal_id
    ).first()
    
    if not withdrawal:
        raise HTTPException(status_code=404, detail="Withdrawal request not found")
    
    if withdrawal.status != models.WithdrawalStatus.pending:
        raise HTTPException(status_code=400, detail="Withdrawal request is not pending")
    
    try:
        # Store details before deletion
        user_id = withdrawal.user_id
        module = withdrawal.module
        amount = Decimal(str(withdrawal.amount))  # Convert to Decimal for precision
        bank_name = withdrawal.bank_name
        account_number = withdrawal.account_number
        reason = withdrawal.reason
        
        # Get account with row-level locking
        account = db.execute(
            select(models.Account)
            .where(models.Account.user_id == user_id)
            .where(models.Account.module == module)
            .with_for_update()  # Lock row to prevent race conditions
        ).scalar_one_or_none()
        
        if not account:
            raise HTTPException(status_code=404, detail="Account not found")
        
        if account.balance < amount:
            raise HTTPException(status_code=400, detail="Insufficient balance")
        
        account.balance = account.balance - amount
        
        # Create transaction record
        tx = models.Transaction(
            user_id=user_id,
            module=module,
            tx_type=models.TxType.debit,
            amount=amount,
            description=f"Withdrawal: {reason}",
            balance_after=account.balance
        )
        db.add(tx)
        
        # Create notification for user
        notification = NotificationCreate(
            user_id=user_id,
            title="💰 Withdrawal Approved",
            message=f"Your {module.value} withdrawal request of ₦{amount:,.2f} has been approved and the funds have been wired to your account.",
            type="approval",
            priority="high",
            data={
                "withdrawal_id": withdrawal_id,
                "module": module.value,
                "amount": float(amount),
                "bank_name": bank_name,
                "account_number": account_number[-4:]  # Last 4 digits only
            }
        )
        
        create_notification(db, notification)
        
        # Delete the withdrawal request after processing
        db.delete(withdrawal)
        
        db.commit()  # Atomically commits balance update, ledger entry, and notification
        
        # Send email notification in background AFTER response
        if background_tasks:
            user = db.query(models.User).filter(models.User.id == user_id).first()
            if user:
                background_tasks.add_task(
                    send_withdrawal_status_email,
                    member_email=user.email,
                    member_name=user.full_name,
                    amount=float(amount),
                    account_type=module.value.capitalize(),
                    status="Approved"
                )
        
        return {"message": "Withdrawal approved and processed"}
    except HTTPException:
        raise  # Re-raise validation errors
    except Exception as e:
        db.rollback()  # Rollback all changes on failure
        raise HTTPException(status_code=500, detail=f"Withdrawal processing failed: {str(e)}")


# ── Reject withdrawal request ─────────────────────────────────────────────────

@router.post("/withdrawals/{withdrawal_id}/reject")
def reject_withdrawal_request(
    withdrawal_id: int,
    reason: str = "Your withdrawal request has been reviewed and cannot be processed at this time.",
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
    background_tasks: BackgroundTasks = None
):
    """Reject a withdrawal request, send notification, and delete the request (admin only)"""
    # TODO: Add admin role check
    
    withdrawal = db.query(models.WithdrawalRequest).filter(
        models.WithdrawalRequest.id == withdrawal_id
    ).first()
    
    if not withdrawal:
        raise HTTPException(status_code=404, detail="Withdrawal request not found")
    
    if withdrawal.status != models.WithdrawalStatus.pending:
        raise HTTPException(status_code=400, detail="Withdrawal request is not pending")
    
    # Store details before deletion
    user_id = withdrawal.user_id
    module = withdrawal.module
    amount = withdrawal.amount
    
    # Create notification for user
    notification = NotificationCreate(
        user_id=user_id,
        title="❌ Withdrawal Request Declined",
        message=f"Your {module.value} withdrawal request of ₦{amount:,.2f} has been reviewed and declined. {reason}",
        type="rejection", 
        priority="normal",
        data={
            "withdrawal_id": withdrawal_id,
            "module": module.value,
            "amount": float(amount),
            "reason": reason
        }
    )
    
    create_notification(db, notification)
    
    # Delete the withdrawal request after creating notification
    db.delete(withdrawal)
    
    db.commit()
    
    # Send email notification in background AFTER response
    if background_tasks:
        user = db.query(models.User).filter(models.User.id == user_id).first()
        if user:
            background_tasks.add_task(
                send_withdrawal_status_email,
                member_email=user.email,
                member_name=user.full_name,
                amount=float(amount),
                account_type=module.value.capitalize(),
                status="Rejected",
                reason=reason
            )
    
    return {"message": "Withdrawal request rejected"}


# ── Get all users with balances ───────────────────────────────────────────────

@router.get("/users", response_model=List[schemas.UserWithBalances])
def get_all_users(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Get all users with their balances (admin only) - OPTIMIZED with eager loading"""
    # TODO: Add admin role check
    
    from sqlalchemy.orm import joinedload
    
    # Eager load accounts to prevent N+1 query - loads all accounts in single query
    users = db.query(models.User).filter(
        models.User.is_admin == False
    ).options(
        joinedload(models.User.accounts)
    ).all()
    
    result = []
    for user in users:
        # Accounts are already loaded, no additional query
        balances = {acc.module.value: acc.balance for acc in user.accounts}
        
        result.append(schemas.UserWithBalances(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            member_id=user.member_id,
            society=user.society,
            balances=balances
        ))
    
    return result


# ── Get dashboard statistics ──────────────────────────────────────────────────

@router.get("/stats", response_model=schemas.DashboardStatsOut)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Get dashboard statistics (admin only)"""
    # TODO: Add admin role check
    
    # Total members (non-admin users)
    total_members = db.query(models.User).filter(models.User.is_admin == False).count()
    
    # Total balances per module
    deposits_total = db.query(models.Account).filter(
        models.Account.module == models.ModuleType.deposits
    ).with_entities(func.sum(models.Account.balance)).scalar() or 0.0
    
    savings_total = db.query(models.Account).filter(
        models.Account.module == models.ModuleType.savings
    ).with_entities(func.sum(models.Account.balance)).scalar() or 0.0
    
    loans_total = db.query(models.Account).filter(
        models.Account.module == models.ModuleType.loans
    ).with_entities(func.sum(models.Account.balance)).scalar() or 0.0
    
    shares_total = db.query(models.Account).filter(
        models.Account.module == models.ModuleType.shares
    ).with_entities(func.sum(models.Account.balance)).scalar() or 0.0
    
    # Pending requests
    pending_loans = db.query(models.Loan).filter(
        models.Loan.status == models.LoanStatus.pending
    ).count()
    
    pending_withdrawals = db.query(models.WithdrawalRequest).filter(
        models.WithdrawalRequest.status == models.WithdrawalStatus.pending
    ).count()
    
    return schemas.DashboardStatsOut(
        total_members=total_members,
        total_deposits=round(deposits_total, 2),
        total_savings=round(savings_total, 2),
        total_loans=round(loans_total, 2),
        total_shares=round(shares_total, 2),
        pending_loans=pending_loans,
        pending_withdrawals=pending_withdrawals
    )


# ── Get member detail with transactions ───────────────────────────────────────

@router.get("/members/{user_id}", response_model=schemas.MemberDetailOut)
def get_member_detail(
    user_id: int,
    limit: int = 100,  # Allow customizable limit (default 100)
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Get a member's full detail with balances and recent transactions (admin only)"""
    # TODO: Add admin role check
    
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get balances
    accounts = db.query(models.Account).filter(
        models.Account.user_id == user_id
    ).all()
    balances = {acc.module.value: acc.balance for acc in accounts}
    
    # Get recent transactions (customizable limit, sorted by most recent first)
    transactions = db.query(models.Transaction).filter(
        models.Transaction.user_id == user_id
    ).order_by(models.Transaction.created_at.desc()).limit(min(limit, 500)).all()  # Max 500
    
    return schemas.MemberDetailOut(
        user=schemas.UserBasicOut(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            member_id=user.member_id,
            society=user.society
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


# ── Admin manually add transaction for a member ───────────────────────────────

@router.post("/members/transaction")
def admin_manual_transaction(
    req: schemas.AdminManualTransactionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Admin manually adds a credit/debit transaction for a member (for offline payments)"""
    # TODO: Add admin role check
    
    # Verify user exists
    user = db.query(models.User).filter(models.User.id == req.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get module enum
    try:
        module_enum = models.ModuleType(req.module)
        tx_type_enum = models.TxType(req.tx_type)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid module or transaction type")
    
    try:
        # Get account with row-level locking
        account = db.execute(
            select(models.Account)
            .where(models.Account.user_id == req.user_id)
            .where(models.Account.module == module_enum)
            .with_for_update()  # Lock row to prevent race conditions
        ).scalar_one_or_none()
        
        if not account:
            raise HTTPException(status_code=404, detail="Account not found")
        
        # Convert to Decimal for precision
        amount = Decimal(str(req.amount))
        
        # If balance_after is manually provided (for historical data), use it directly
        if req.balance_after is not None:
            # Admin is manually setting the balance (for historical imports)
            balance_after = Decimal(str(req.balance_after))
            account.balance = balance_after
        else:
            # Normal flow: calculate balance based on transaction type
            # Check for sufficient balance if debit
            if tx_type_enum == models.TxType.debit:
                if account.balance < amount:
                    raise HTTPException(status_code=400, detail="Insufficient balance")
                account.balance = account.balance - amount
            else:  # credit
                account.balance = account.balance + amount
            
            balance_after = account.balance
        
        # Create transaction record
        tx = models.Transaction(
            user_id=req.user_id,
            module=module_enum,
            tx_type=tx_type_enum,
            amount=amount,
            description=req.description or f"Manual {req.tx_type} by admin",
            balance_after=balance_after
        )
        
        # If created_at is provided (during edit), use it to preserve original date
        if req.created_at:
            try:
                from datetime import datetime, timezone
                # Parse ISO format date string
                tx.created_at = datetime.fromisoformat(req.created_at.replace('Z', '+00:00'))
            except (ValueError, AttributeError):
                # If parsing fails, use current time
                pass
        
        db.add(tx)
        db.commit()  # Atomically commits balance update and ledger entry
        db.refresh(tx)
        
        return {
            "message": f"Transaction recorded successfully",
            "new_balance": float(account.balance),
            "transaction_id": tx.id
        }
    except HTTPException:
        raise  # Re-raise validation errors
    except Exception as e:
        db.rollback()  # Rollback all changes on failure
        raise HTTPException(status_code=500, detail=f"Transaction failed: {str(e)}")


# ── Batch Import Historical Data (FAST) ───────────────────────────────────────

@router.post("/members/historical-data/batch")
def batch_import_historical_data(
    req: schemas.HistoricalDataBatchRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),
):
    """
    Fast batch import of historical data for a member.
    Creates all transactions in a single database transaction.
    """
    from datetime import datetime
    
    # Verify user exists
    user = db.query(models.User).filter(models.User.id == req.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        created_count = 0
        
        # Group transactions by module to process them together
        from collections import defaultdict
        transactions_by_module = defaultdict(list)
        
        for hist_tx in req.transactions:
            # Skip if no credit or debit
            if hist_tx.credit == 0 and hist_tx.debit == 0:
                continue
            transactions_by_module[hist_tx.module].append(hist_tx)
        
        # Process each module's transactions
        for module_name, hist_txs in transactions_by_module.items():
            module_enum = models.ModuleType(module_name)
            
            # Get account with locking
            account = db.execute(
                select(models.Account)
                .where(models.Account.user_id == req.user_id)
                .where(models.Account.module == module_enum)
                .with_for_update()
            ).scalar_one_or_none()
            
            if not account:
                raise HTTPException(status_code=404, detail=f"Account not found for module {module_name}")
            
            # Sort transactions by date to process chronologically
            hist_txs_sorted = sorted(hist_txs, key=lambda x: x.meeting_date)
            
            # Process each month's transactions for this module
            for hist_tx in hist_txs_sorted:
                # Parse meeting date
                try:
                    meeting_datetime = datetime.fromisoformat(hist_tx.meeting_date.replace('Z', '+00:00'))
                except (ValueError, AttributeError):
                    raise HTTPException(status_code=400, detail=f"Invalid date format: {hist_tx.meeting_date}")
                
                # Determine if we should use manual balance
                use_manual_balance = hist_tx.balance is not None and hist_tx.balance > 0
                
                # Create credit transaction if exists
                if hist_tx.credit > 0:
                    credit_amount = Decimal(str(hist_tx.credit))
                    
                    if not use_manual_balance:
                        # Calculate balance
                        account.balance = account.balance + credit_amount
                    
                    tx = models.Transaction(
                        user_id=req.user_id,
                        module=module_enum,
                        tx_type=models.TxType.credit,
                        amount=credit_amount,
                        description=f"Meeting {hist_tx.meeting_date} - Historical data",
                        balance_after=account.balance,
                        created_at=meeting_datetime
                    )
                    db.add(tx)
                    created_count += 1
                
                # Create debit transaction if exists
                if hist_tx.debit > 0:
                    debit_amount = Decimal(str(hist_tx.debit))
                    
                    if not use_manual_balance:
                        # Calculate balance
                        account.balance = account.balance - debit_amount
                    
                    tx = models.Transaction(
                        user_id=req.user_id,
                        module=module_enum,
                        tx_type=models.TxType.debit,
                        amount=debit_amount,
                        description=f"Meeting {hist_tx.meeting_date} - Historical data",
                        balance_after=account.balance,
                        created_at=meeting_datetime
                    )
                    db.add(tx)
                    created_count += 1
                
                # Set manual balance AFTER both transactions are created (if provided)
                if use_manual_balance:
                    account.balance = Decimal(str(hist_tx.balance))
        
        # Commit all transactions at once
        db.commit()
        
        return {
            "message": "Historical data imported successfully",
            "transactions_created": created_count,
            "user_id": req.user_id
        }
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Batch import failed: {str(e)}")


# ── Get all pending requests (loans + withdrawals) ────────────────────────────

@router.get("/requests/pending", response_model=schemas.PendingRequestsOut)
def get_all_pending_requests(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Get all pending loan applications and withdrawal requests - OPTIMIZED with eager loading"""
    
    from sqlalchemy.orm import joinedload
    
    # Helper function to get user balances
    def get_user_balances(user_id: int) -> dict:
        accounts = db.query(models.Account).filter(
            models.Account.user_id == user_id
        ).all()
        return {acc.module.value: round(acc.balance, 2) for acc in accounts}
    
    # Get pending loans with eager loaded users
    loans = db.query(models.Loan).filter(
        models.Loan.status == models.LoanStatus.pending
    ).options(
        joinedload(models.Loan.user)
    ).all()
    
    loans_out = []
    for loan in loans:
        # Get user balances
        balances = get_user_balances(loan.user.id)
        
        loans_out.append(
            schemas.LoanOutWithUser(
                id=loan.id,
                principal=loan.principal,
                interest_rate=loan.interest_rate,
                tenure_months=loan.tenure_months,
                monthly_repayment=loan.monthly_repayment,
                total_repayable=loan.total_repayable,
                amount_repaid=loan.amount_repaid,
                outstanding=round(loan.total_repayable - loan.amount_repaid, 2),
                purpose=loan.purpose,
                status=loan.status.value,
                disbursed_at=loan.disbursed_at,
                due_date=loan.due_date,
                created_at=loan.disbursed_at,  # Use disbursed_at as created_at
                phone_number=loan.phone_number,
                guarantor_name=loan.guarantor_name,
                guarantor_phone=loan.guarantor_phone,
                bank_name=loan.bank_name,
                account_number=loan.account_number,
                account_name=loan.account_name,
                user=schemas.UserBasicOut(
                    id=loan.user.id,
                    full_name=loan.user.full_name,
                    email=loan.user.email,
                    member_id=loan.user.member_id,
                    society=loan.user.society,
                    balances=balances
                ),
                payments=[]
            )
        )
    
    # Get all pending withdrawals with eager loaded users
    withdrawals = db.query(models.WithdrawalRequest).filter(
        models.WithdrawalRequest.status == models.WithdrawalStatus.pending
    ).options(
        joinedload(models.WithdrawalRequest.user)
    ).all()
    
    withdrawals_out = []
    for w in withdrawals:
        # Get user balances
        balances = get_user_balances(w.user.id)
        
        withdrawals_out.append(
            schemas.WithdrawalRequestOutWithUser(
                id=w.id,
                module=w.module.value,
                amount=w.amount,
                bank_name=w.bank_name,
                account_number=w.account_number,
                account_name=w.account_name,
                reason=w.reason,
                status=w.status.value,
                requested_at=w.requested_at,
                created_at=w.requested_at,  # Use requested_at as created_at
                processed_at=w.processed_at,
                user=schemas.UserBasicOut(
                    id=w.user.id,
                    full_name=w.user.full_name,
                    email=w.user.email,
                    member_id=w.user.member_id,
                    society=w.user.society,
                    balances=balances
                )
            )
        )
    
    return schemas.PendingRequestsOut(
        loans=loans_out,
        withdrawals=withdrawals_out
    )


# ── Bulk shares deduction (admin initiates) ───────────────────────────────────

@router.post("/shares/deduct")
def bulk_shares_deduction(
    req: schemas.BulkSharesDeductionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Admin deducts a specified amount from members' shares balances (admin only)"""
    # TODO: Add admin role check
    
    from datetime import datetime, timezone
    
    # Parse the meeting date
    try:
        meeting_date = datetime.strptime(req.meeting_date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    
    # Convert amount to Decimal for precision
    amount = Decimal(str(req.amount))
    
    # Get target members (all if user_ids is empty, otherwise specific members)
    if req.user_ids:
        members = db.query(models.User).filter(
            models.User.id.in_(req.user_ids),
            models.User.is_admin == False
        ).all()
    else:
        # Deduct from all non-admin members
        members = db.query(models.User).filter(models.User.is_admin == False).all()
    
    if not members:
        raise HTTPException(status_code=404, detail="No members found")
    
    successful = []
    failed = []
    skipped = []
    
    try:
        for member in members:
            # Check if shares were already deducted for this member on this meeting date
            # Look for any DEBIT transaction in shares module on this date with matching description
            start_of_day = datetime.combine(meeting_date, datetime.min.time()).replace(tzinfo=timezone.utc)
            end_of_day = datetime.combine(meeting_date, datetime.max.time()).replace(tzinfo=timezone.utc)
            
            existing_deduction = db.query(models.Transaction).filter(
                models.Transaction.user_id == member.id,
                models.Transaction.module == models.ModuleType.shares,
                models.Transaction.tx_type == models.TxType.debit,
                models.Transaction.created_at >= start_of_day,
                models.Transaction.created_at <= end_of_day,
                models.Transaction.description.like(f"%{req.description}%")
            ).first()
            
            if existing_deduction:
                # Shares already deducted for this meeting - skip them
                skipped.append({
                    "member_id": member.member_id,
                    "name": member.full_name,
                    "reason": f"Already deducted ₦{existing_deduction.amount} on this date"
                })
                continue
            
            # Get shares account with row-level locking
            account = db.execute(
                select(models.Account)
                .where(models.Account.user_id == member.id)
                .where(models.Account.module == models.ModuleType.shares)
                .with_for_update()
            ).scalar_one_or_none()
            
            if not account:
                failed.append({
                    "member_id": member.member_id,
                    "name": member.full_name,
                    "reason": "Shares account not found"
                })
                continue
            
            # Check if sufficient balance
            if account.balance < amount:
                failed.append({
                    "member_id": member.member_id,
                    "name": member.full_name,
                    "reason": f"Insufficient balance (₦{account.balance})"
                })
                continue
            
            # Store old balance for reporting
            old_balance = account.balance
            
            # Deduct from shares
            account.balance = account.balance - amount
            
            # Create debit transaction
            tx = models.Transaction(
                user_id=member.id,
                module=models.ModuleType.shares,
                tx_type=models.TxType.debit,
                amount=amount,
                description=f"{req.description} - {meeting_date.strftime('%d %b %Y')} (Deducted by admin {current_user.email})",
                balance_after=account.balance,
                created_at=datetime.now(timezone.utc)
            )
            db.add(tx)
            
            successful.append({
                "member_id": member.member_id,
                "name": member.full_name,
                "old_balance": float(old_balance),
                "new_balance": float(account.balance)
            })
        
        db.commit()  # Atomic commit - all or nothing
        
        return {
            "message": f"Shares deduction completed",
            "meeting_date": req.meeting_date,
            "total_members": len(members),
            "successful": len(successful),
            "failed": len(failed),
            "skipped": len(skipped),
            "amount_per_member": float(amount),
            "total_deducted": float(amount * len(successful)),
            "successful_members": successful,
            "failed_members": failed,
            "skipped_members": skipped
        }
    except Exception as e:
        db.rollback()  # Rollback on any error
        raise HTTPException(status_code=500, detail=f"Shares deduction failed: {str(e)}")


# ── Update an existing transaction ────────────────────────────────────────────


# ── Batch Update Meeting Day (OPTIMIZED) ──────────────────────────────────────

@router.put("/transactions/batch-update")
def batch_update_meeting_day(
    req: schemas.MeetingDayBatchUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """
    OPTIMIZED: Update all transactions for a member's meeting day in ONE operation.
    Deletes old transactions and creates new ones in a single database transaction.
    Much faster than individual DELETE + POST calls.
    """
    try:
        # Step 1: Get old transactions and reverse their effect on balances
        old_transactions = db.query(models.Transaction).filter(
            models.Transaction.id.in_(req.old_transaction_ids)
        ).all()
        
        # Group old transactions by module to reverse their effects
        old_effects = {}  # {module: amount_to_reverse}
        for old_tx in old_transactions:
            module = old_tx.module.value
            if module not in old_effects:
                old_effects[module] = Decimal('0.00')
            
            # Reverse the transaction effect
            if old_tx.tx_type == models.TxType.credit:
                old_effects[module] -= old_tx.amount  # Subtract credits
            else:  # debit
                old_effects[module] += old_tx.amount  # Add back debits
        
        # Step 2: Delete old transactions
        db.query(models.Transaction).filter(
            models.Transaction.id.in_(req.old_transaction_ids)
        ).delete(synchronize_session=False)
        
        # Step 3: Get all affected accounts and reverse old transaction effects
        accounts_map = {}
        for module in ['shares', 'loans', 'savings', 'deposits']:
            account = db.query(models.Account).filter(
                models.Account.user_id == req.user_id,
                models.Account.module == models.ModuleType(module)
            ).first()
            
            if account:
                # Reverse the old transaction effects first
                if module in old_effects:
                    account.balance += old_effects[module]
                    account.balance = account.balance.quantize(Decimal('0.01'))
                accounts_map[module] = account
        
        # Step 4: Create new transactions and apply their effects to balances
        from datetime import datetime, timezone
        
        new_transactions = []
        for tx_data in req.new_transactions:
            module = tx_data.module
            tx_type = tx_data.tx_type
            amount = Decimal(str(tx_data.amount))
            
            # Get account
            account = accounts_map.get(module)
            if not account:
                # Create account if it doesn't exist
                account = models.Account(
                    user_id=req.user_id,
                    module=models.ModuleType(module),
                    balance=Decimal('0.00')
                )
                db.add(account)
                accounts_map[module] = account
            
            # Update balance
            if tx_type == 'credit':
                account.balance += amount
            else:  # debit
                account.balance -= amount
            
            account.balance = account.balance.quantize(Decimal('0.01'))
            
            # Create transaction
            new_tx = models.Transaction(
                user_id=req.user_id,
                module=models.ModuleType(module),
                tx_type=models.TxType(tx_type),
                amount=amount,
                description=tx_data.description or f"{module.title()} payment - Meeting day contribution",
                balance_after=account.balance,
                created_at=datetime.fromisoformat(req.meeting_date) if req.meeting_date else datetime.now(timezone.utc)
            )
            db.add(new_tx)
            new_transactions.append(new_tx)
        
        # Commit everything at once
        db.commit()
        
        # Refresh to get IDs
        for tx in new_transactions:
            db.refresh(tx)
        
        return {
            "message": "Meeting day updated successfully",
            "deleted_count": len(req.old_transaction_ids),
            "created_count": len(new_transactions),
            "new_transaction_ids": [tx.id for tx in new_transactions],
            "updated_balances": {
                module: float(account.balance)
                for module, account in accounts_map.items()
            }
        }
    
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Batch update failed: {str(e)}")


# ── Update Individual Transaction ─────────────────────────────────────────────

@router.put("/transactions/{transaction_id}")
def update_transaction(
    transaction_id: int,
    amount: float,
    description: str = "",
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """Admin updates an existing transaction amount (admin only)"""
    # TODO: Add admin role check
    
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero")
    
    # Get the transaction
    transaction = db.query(models.Transaction).filter(
        models.Transaction.id == transaction_id
    ).first()
    
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Store old values for audit trail
    old_amount = transaction.amount
    amount_diff = amount - old_amount
    
    # If amount increased (member brought additional cash), create a NEW transaction
    # If amount decreased (correction), just update the existing one
    if amount_diff > 0:
        # Get the account
        account = db.query(models.Account).filter(
            models.Account.user_id == transaction.user_id,
            models.Account.module == transaction.module
        ).first()
        
        if not account:
            raise HTTPException(status_code=404, detail="Account not found")
        
        # Update account balance
        account.balance = round(account.balance + amount_diff, 2)
        
        # Create a NEW transaction for the additional amount (keeps both in member's log)
        from datetime import datetime, timezone
        new_tx = models.Transaction(
            user_id=transaction.user_id,
            module=transaction.module,
            tx_type=transaction.tx_type,  # Same type (credit/debit)
            amount=abs(amount_diff),
            description=f"Additional {transaction.module.value} payment (Cash at meeting) - Added by admin {current_user.email}",
            balance_after=account.balance,
            created_at=datetime.now(timezone.utc)
        )
        db.add(new_tx)
        
        # Mark the original transaction as having additional payment
        transaction.description = f"{transaction.description} [Note: Additional ₦{amount_diff} payment added separately]"
        
        db.commit()
        db.refresh(new_tx)
        
        return {
            "message": "Additional payment recorded successfully",
            "original_amount": old_amount,
            "additional_amount": amount_diff,
            "total_amount": amount,
            "new_balance": account.balance,
            "new_transaction_id": new_tx.id
        }
    
    elif amount_diff < 0:
        # Amount decreased - this is a correction, update the existing transaction
        account = db.query(models.Account).filter(
            models.Account.user_id == transaction.user_id,
            models.Account.module == transaction.module
        ).first()
        
        if not account:
            raise HTTPException(status_code=404, detail="Account not found")
        
        # Update account balance based on transaction type
        if transaction.tx_type == models.TxType.credit:
            account.balance = round(account.balance + amount_diff, 2)  # Reduce balance
        else:  # debit
            account.balance = round(account.balance - amount_diff, 2)  # Increase balance
        
        # Check for negative balance
        if account.balance < 0:
            raise HTTPException(status_code=400, detail="Correction would result in negative balance")
        
        # Update transaction
        transaction.amount = round(amount, 2)
        transaction.balance_after = account.balance
        transaction.description = f"{transaction.description} [Corrected by admin {current_user.email}: ₦{old_amount} → ₦{amount}]"
        
        db.commit()
        
        return {
            "message": "Transaction corrected successfully",
            "old_amount": old_amount,
            "new_amount": transaction.amount,
            "new_balance": account.balance,
            "correction": amount_diff
        }
    
    else:
        # No change in amount
        return {
            "message": "No changes made",
            "amount": old_amount,
            "new_balance": transaction.balance_after
        }


# ── Get all transactions across all members ───────────────────────────────────

@router.get("/transactions/all", response_model=List[schemas.TransactionWithUser])
def get_all_transactions(
    limit: int = 50,  # Reduced from 100 for faster loading
    offset: int = 0,  # For pagination
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),  # ✅ Admin only
):
    """Get all transactions across all members (admin only) - OPTIMIZED with pagination and eager loading"""
    # TODO: Add admin role check
    
    from sqlalchemy.orm import joinedload
    
    # Eager load user to prevent N+1 query
    transactions = db.query(models.Transaction).options(
        joinedload(models.Transaction.user)
    ).order_by(
        models.Transaction.created_at.desc()
    ).offset(offset).limit(limit).all()
    
    return [
        schemas.TransactionWithUser(
            id=tx.id,
            module=tx.module.value,
            tx_type=tx.tx_type.value,
            amount=tx.amount,
            description=tx.description,
            balance_after=tx.balance_after,
            created_at=tx.created_at,
            user=schemas.UserBasicOut(
                id=tx.user.id,
                full_name=tx.user.full_name,
                email=tx.user.email,
                member_id=tx.user.member_id,
                society=tx.user.society
            )
        )
        for tx in transactions
    ]


# ── Bulk Import Historical Transactions from CSV ──────────────────────────────

@router.post("/bulk-import/transactions")
async def bulk_import_transactions(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),
):
    """
    Bulk import historical transactions from CSV file.
    
    Features:
    - Automatic date filtering (skips if transaction already exists on that date)
    - Balance continuity (continues from last transaction)
    - Loan tracking (creates/updates loan records automatically)
    - Chronological import (sorts by date)
    
    CSV Format:
    member_id,date,shares_credit,shares_debit,loans_credit,loans_debit,savings_credit,savings_debit,deposits_credit,deposits_debit,description
    """
    import csv
    import io
    from datetime import datetime, timezone
    
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")
    
    try:
        # Read CSV file
        contents = await file.read()
        csv_data = contents.decode('utf-8')
        csv_reader = csv.DictReader(io.StringIO(csv_data))
        
        # Parse all rows first and sort by date (chronological order)
        all_rows = []
        for row_num, row in enumerate(csv_reader, start=2):
            try:
                tx_date = datetime.strptime(row['date'].strip(), "%Y-%m-%d")
                row['parsed_date'] = tx_date
                row['row_num'] = row_num
                all_rows.append(row)
            except ValueError:
                continue  # Skip invalid dates in first pass
        
        # Sort by date (oldest first) for proper balance calculation
        all_rows.sort(key=lambda x: x['parsed_date'])
        
        imported = []
        failed = []
        skipped = []
        
        for row in all_rows:
            try:
                member_id = row['member_id'].strip()
                tx_date = row['parsed_date']
                row_num = row['row_num']
                
                # Get member
                member = db.query(models.User).filter(
                    models.User.member_id == member_id
                ).first()
                
                if not member:
                    failed.append({
                        "row": row_num,
                        "member_id": member_id,
                        "date": tx_date.strftime('%Y-%m-%d'),
                        "reason": "Member not found"
                    })
                    continue
                
                # Check for duplicate imports (same member, same date, same description)
                description = row.get('description', '').strip() or f"Imported - {tx_date.strftime('%d %b %Y')}"
                
                start_of_day = datetime.combine(tx_date.date(), datetime.min.time()).replace(tzinfo=timezone.utc)
                end_of_day = datetime.combine(tx_date.date(), datetime.max.time()).replace(tzinfo=timezone.utc)
                
                existing_import = db.query(models.Transaction).filter(
                    models.Transaction.user_id == member.id,
                    models.Transaction.created_at >= start_of_day,
                    models.Transaction.created_at <= end_of_day,
                    models.Transaction.description.like(f"%{description[:20]}%")  # Check first 20 chars
                ).first()
                
                if existing_import:
                    skipped.append({
                        "row": row_num,
                        "member_id": member_id,
                        "date": tx_date.strftime('%Y-%m-%d'),
                        "reason": f"Already imported (transaction exists on this date)"
                    })
                    continue
                
                # Parse amounts
                amounts = {
                    'shares': {
                        'credit': float(row.get('shares_credit', 0) or 0),
                        'debit': float(row.get('shares_debit', 0) or 0)
                    },
                    'loans': {
                        'credit': float(row.get('loans_credit', 0) or 0),
                        'debit': float(row.get('loans_debit', 0) or 0)
                    },
                    'savings': {
                        'credit': float(row.get('savings_credit', 0) or 0),
                        'debit': float(row.get('savings_debit', 0) or 0)
                    },
                    'deposits': {
                        'credit': float(row.get('deposits_credit', 0) or 0),
                        'debit': float(row.get('deposits_debit', 0) or 0)
                    }
                }
                
                # Create transactions for each module with non-zero amounts
                tx_created = 0
                for module_name, module_amounts in amounts.items():
                    module_enum = models.ModuleType(module_name)
                    
                    # Get or create account
                    account = db.query(models.Account).filter(
                        models.Account.user_id == member.id,
                        models.Account.module == module_enum
                    ).first()
                    
                    if not account:
                        account = models.Account(
                            user_id=member.id,
                            module=module_enum,
                            balance=0.0
                        )
                        db.add(account)
                        db.flush()
                    
                    # Process credit
                    if module_amounts['credit'] > 0:
                        account.balance = round(account.balance + module_amounts['credit'], 2)
                        tx = models.Transaction(
                            user_id=member.id,
                            module=module_enum,
                            tx_type=models.TxType.credit,
                            amount=module_amounts['credit'],
                            description=f"{description} (Credit)",
                            balance_after=account.balance,
                            created_at=tx_date
                        )
                        db.add(tx)
                        tx_created += 1
                        
                        # Special handling for loan disbursements
                        if module_name == 'loans' and module_amounts['credit'] > 0:
                            # Check if loan record exists
                            active_loan = db.query(models.Loan).filter(
                                models.Loan.user_id == member.id,
                                models.Loan.status == models.LoanStatus.active
                            ).first()
                            
                            # Create loan record if doesn't exist
                            if not active_loan:
                                loan = models.Loan(
                                    user_id=member.id,
                                    principal=module_amounts['credit'],
                                    interest_rate=5.0,  # Default 5%
                                    tenure_months=12,   # Default 12 months
                                    monthly_repayment=round(module_amounts['credit'] * 1.05 / 12, 2),
                                    total_repayable=round(module_amounts['credit'] * 1.05, 2),
                                    amount_repaid=0.0,
                                    purpose=f"Historical loan - {description}",
                                    status=models.LoanStatus.active,
                                    disbursed_at=tx_date
                                )
                                db.add(loan)
                                db.flush()
                    
                    # Process debit
                    if module_amounts['debit'] > 0:
                        account.balance = round(account.balance - module_amounts['debit'], 2)
                        tx = models.Transaction(
                            user_id=member.id,
                            module=module_enum,
                            tx_type=models.TxType.debit,
                            amount=module_amounts['debit'],
                            description=f"{description} (Debit)",
                            balance_after=account.balance,
                            created_at=tx_date
                        )
                        db.add(tx)
                        tx_created += 1
                        
                        # Special handling for loan repayments
                        if module_name == 'loans' and module_amounts['debit'] > 0:
                            # Find active loan to update
                            active_loan = db.query(models.Loan).filter(
                                models.Loan.user_id == member.id,
                                models.Loan.status == models.LoanStatus.active
                            ).first()
                            
                            if active_loan:
                                # Update loan repayment amount
                                active_loan.amount_repaid = round(active_loan.amount_repaid + module_amounts['debit'], 2)
                                
                                # Create loan payment record
                                payment = models.LoanPayment(
                                    loan_id=active_loan.id,
                                    user_id=member.id,
                                    amount=module_amounts['debit'],
                                    note=f"Historical payment - {description}",
                                    paid_at=tx_date
                                )
                                db.add(payment)
                                
                                # Check if loan is fully repaid
                                if active_loan.amount_repaid >= active_loan.total_repayable:
                                    active_loan.status = models.LoanStatus.completed
                
                if tx_created > 0:
                    imported.append({
                        "row": row_num,
                        "member_id": member_id,
                        "date": tx_date.strftime('%Y-%m-%d'),
                        "transactions": tx_created
                    })
                else:
                    skipped.append({
                        "row": row_num,
                        "member_id": member_id,
                        "date": tx_date.strftime('%Y-%m-%d'),
                        "reason": "No non-zero amounts"
                    })
                    
            except Exception as e:
                failed.append({
                    "row": row.get('row_num', 'Unknown'),
                    "member_id": row.get('member_id', 'Unknown'),
                    "date": row.get('parsed_date', datetime.now()).strftime('%Y-%m-%d') if 'parsed_date' in row else 'Invalid',
                    "reason": str(e)
                })
                continue
        
        # Commit all transactions
        db.commit()
        
        return {
            "message": "Bulk import completed with date filtering and loan tracking",
            "summary": {
                "total_rows": len(all_rows),
                "imported": len(imported),
                "failed": len(failed),
                "skipped": len(skipped)
            },
            "details": {
                "imported": imported[:20],  # First 20
                "failed": failed[:20],
                "skipped": skipped[:20]
            },
            "note": "Transactions sorted chronologically. Existing dates skipped. Loan records created/updated automatically."
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Import failed: {str(e)}")


@router.get("/bulk-import/template")
def download_import_template():
    """Download CSV template for bulk import"""
    from fastapi.responses import StreamingResponse
    import io
    
    template = """member_id,date,shares_credit,shares_debit,loans_credit,loans_debit,savings_credit,savings_debit,deposits_credit,deposits_debit,description
MEM-001,2026-01-15,200,0,0,0,0,0,0,0,Initial shares contribution
MEM-001,2026-02-15,200,50,0,0,500,0,1000,0,Monthly contribution
MEM-002,2026-01-15,200,0,0,0,0,0,0,0,Initial shares contribution"""
    
    return StreamingResponse(
        io.StringIO(template),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=transaction_import_template.csv"}
    )


# ── Delete a transaction ──────────────────────────────────────────────────────

@router.delete("/transactions/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_admin),
):
    """Delete a transaction and adjust account balance accordingly (admin only)"""
    
    # Get the transaction
    transaction = db.query(models.Transaction).filter(
        models.Transaction.id == transaction_id
    ).first()
    
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Get the account
    account = db.query(models.Account).filter(
        models.Account.user_id == transaction.user_id,
        models.Account.module == transaction.module
    ).first()
    
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    
    # Reverse the transaction effect on balance
    if transaction.tx_type == models.TxType.credit:
        # Was a credit, so remove it (subtract from balance)
        account.balance = round(account.balance - transaction.amount, 2)
    else:  # debit
        # Was a debit, so add it back (add to balance)
        account.balance = round(account.balance + transaction.amount, 2)
    
    # Check for negative balance
    if account.balance < 0:
        raise HTTPException(
            status_code=400, 
            detail=f"Cannot delete transaction: would result in negative balance (₦{account.balance})"
        )
    
    # Delete the transaction
    db.delete(transaction)
    db.commit()
    
    return {
        "message": "Transaction deleted successfully",
        "deleted_amount": transaction.amount,
        "deleted_type": transaction.tx_type.value,
        "new_balance": account.balance
    }


# ── Export Ledger to Excel ────────────────────────────────────────────────────

@router.get("/export/ledger")
def export_ledger_to_excel(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    """
    Export complete ledger to Excel with multiple sheets:
    - All Transactions (complete audit trail)
    - Member Balances (current balances)
    - Transaction Summary (by member and module)
    - Deposits Ledger, Savings Ledger, Shares Ledger, Loans Ledger
    """
    from fastapi.responses import StreamingResponse
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    from io import BytesIO
    from datetime import datetime, timezone
    
    try:
        # Create workbook
        wb = Workbook()
        wb.remove(wb.active)  # Remove default sheet
        
        # Define styles
        header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        header_font = Font(bold=True, color="FFFFFF", size=11)
        border = Border(
            left=Side(style='thin'),
            right=Side(style='thin'),
            top=Side(style='thin'),
            bottom=Side(style='thin')
        )
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 1: All Transactions (Complete Audit Trail)
        # ─────────────────────────────────────────────────────────────────────
        ws_all = wb.create_sheet("All Transactions")
        ws_all.append([
            "Transaction ID", "Date & Time", "Member ID", "Member Name", 
            "Module", "Type", "Amount (₦)", "Balance After (₦)", "Description"
        ])
        
        # Style header
        for cell in ws_all[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = border
        
        # Get all transactions with user info
        transactions = db.query(models.Transaction).join(
            models.User
        ).order_by(models.Transaction.created_at.desc()).all()
        
        for txn in transactions:
            ws_all.append([
                txn.id,
                txn.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                txn.user.member_id,
                txn.user.full_name,
                txn.module.value.upper(),
                txn.tx_type.value.upper(),
                float(txn.amount),
                float(txn.balance_after),
                txn.description
            ])
        
        # Auto-size columns
        for col_num in range(1, 10):
            column_letter = get_column_letter(col_num)
            max_length = 0
            for cell in ws_all[column_letter]:
                if cell.value:
                    max_length = max(max_length, len(str(cell.value)))
            ws_all.column_dimensions[column_letter].width = min(max_length + 2, 50)
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 2: Member Balances (Current Snapshot)
        # ─────────────────────────────────────────────────────────────────────
        ws_balances = wb.create_sheet("Member Balances")
        ws_balances.append([
            "Member ID", "Full Name", "Society", "Deposits (₦)", 
            "Savings (₦)", "Shares (₦)", "Loans (₦)", "Total Assets (₦)"
        ])
        
        for cell in ws_balances[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = border
        
        # Get all members with balances
        from sqlalchemy.orm import joinedload
        members = db.query(models.User).filter(
            models.User.is_admin == False
        ).options(joinedload(models.User.accounts)).all()
        
        for member in members:
            balances = {acc.module.value: float(acc.balance) for acc in member.accounts}
            deposits = balances.get('deposits', 0.0)
            savings = balances.get('savings', 0.0)
            shares = balances.get('shares', 0.0)
            loans = balances.get('loans', 0.0)
            total = deposits + savings + shares + loans
            
            ws_balances.append([
                member.member_id,
                member.full_name,
                member.society or "Unassigned",
                deposits,
                savings,
                shares,
                loans,
                total
            ])
        
        # Auto-size columns
        for col_num in range(1, 9):
            column_letter = get_column_letter(col_num)
            ws_balances.column_dimensions[column_letter].width = 18
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 3: Deposits Ledger
        # ─────────────────────────────────────────────────────────────────────
        ws_deposits = wb.create_sheet("Deposits Ledger")
        ws_deposits.append([
            "Date", "Member ID", "Member Name", "Type", 
            "Amount (₦)", "Balance After (₦)", "Description"
        ])
        
        for cell in ws_deposits[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        
        deposits_txns = db.query(models.Transaction).join(
            models.User
        ).filter(
            models.Transaction.module == models.ModuleType.deposits
        ).order_by(models.Transaction.created_at.desc()).all()
        
        for txn in deposits_txns:
            ws_deposits.append([
                txn.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                txn.user.member_id,
                txn.user.full_name,
                txn.tx_type.value.upper(),
                float(txn.amount),
                float(txn.balance_after),
                txn.description
            ])
        
        for col_num in range(1, 8):
            ws_deposits.column_dimensions[get_column_letter(col_num)].width = 20
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 4: Savings Ledger
        # ─────────────────────────────────────────────────────────────────────
        ws_savings = wb.create_sheet("Savings Ledger")
        ws_savings.append([
            "Date", "Member ID", "Member Name", "Type", 
            "Amount (₦)", "Balance After (₦)", "Description"
        ])
        
        for cell in ws_savings[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        
        savings_txns = db.query(models.Transaction).join(
            models.User
        ).filter(
            models.Transaction.module == models.ModuleType.savings
        ).order_by(models.Transaction.created_at.desc()).all()
        
        for txn in savings_txns:
            ws_savings.append([
                txn.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                txn.user.member_id,
                txn.user.full_name,
                txn.tx_type.value.upper(),
                float(txn.amount),
                float(txn.balance_after),
                txn.description
            ])
        
        for col_num in range(1, 8):
            ws_savings.column_dimensions[get_column_letter(col_num)].width = 20
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 5: Shares Ledger
        # ─────────────────────────────────────────────────────────────────────
        ws_shares = wb.create_sheet("Shares Ledger")
        ws_shares.append([
            "Date", "Member ID", "Member Name", "Type", 
            "Amount (₦)", "Balance After (₦)", "Description"
        ])
        
        for cell in ws_shares[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        
        shares_txns = db.query(models.Transaction).join(
            models.User
        ).filter(
            models.Transaction.module == models.ModuleType.shares
        ).order_by(models.Transaction.created_at.desc()).all()
        
        for txn in shares_txns:
            ws_shares.append([
                txn.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                txn.user.member_id,
                txn.user.full_name,
                txn.tx_type.value.upper(),
                float(txn.amount),
                float(txn.balance_after),
                txn.description
            ])
        
        for col_num in range(1, 8):
            ws_shares.column_dimensions[get_column_letter(col_num)].width = 20
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 6: Loans Ledger
        # ─────────────────────────────────────────────────────────────────────
        ws_loans = wb.create_sheet("Loans Ledger")
        ws_loans.append([
            "Date", "Member ID", "Member Name", "Type", 
            "Amount (₦)", "Balance After (₦)", "Description"
        ])
        
        for cell in ws_loans[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        
        loans_txns = db.query(models.Transaction).join(
            models.User
        ).filter(
            models.Transaction.module == models.ModuleType.loans
        ).order_by(models.Transaction.created_at.desc()).all()
        
        for txn in loans_txns:
            ws_loans.append([
                txn.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                txn.user.member_id,
                txn.user.full_name,
                txn.tx_type.value.upper(),
                float(txn.amount),
                float(txn.balance_after),
                txn.description
            ])
        
        for col_num in range(1, 8):
            ws_loans.column_dimensions[get_column_letter(col_num)].width = 20
        
        # ─────────────────────────────────────────────────────────────────────
        # Sheet 7: Transaction Summary (Aggregated by Member)
        # ─────────────────────────────────────────────────────────────────────
        ws_summary = wb.create_sheet("Transaction Summary")
        ws_summary.append([
            "Member ID", "Member Name", "Module", "Total Credits (₦)", 
            "Total Debits (₦)", "Net Amount (₦)", "Transaction Count"
        ])
        
        for cell in ws_summary[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        
        # Get aggregated data
        from sqlalchemy import case
        summary_query = db.query(
            models.User.member_id,
            models.User.full_name,
            models.Transaction.module,
            func.sum(
                case((models.Transaction.tx_type == models.TxType.credit, models.Transaction.amount), else_=0)
            ).label('total_credits'),
            func.sum(
                case((models.Transaction.tx_type == models.TxType.debit, models.Transaction.amount), else_=0)
            ).label('total_debits'),
            func.count(models.Transaction.id).label('tx_count')
        ).join(
            models.Transaction
        ).group_by(
            models.User.member_id,
            models.User.full_name,
            models.Transaction.module
        ).order_by(
            models.User.member_id,
            models.Transaction.module
        ).all()
        
        for row in summary_query:
            total_credits = float(row.total_credits or 0)
            total_debits = float(row.total_debits or 0)
            net = total_credits - total_debits
            
            ws_summary.append([
                row.member_id,
                row.full_name,
                row.module.value.upper(),
                total_credits,
                total_debits,
                net,
                row.tx_count
            ])
        
        for col_num in range(1, 8):
            ws_summary.column_dimensions[get_column_letter(col_num)].width = 20
        
        # Save to BytesIO
        excel_file = BytesIO()
        wb.save(excel_file)
        excel_file.seek(0)
        
        # Generate filename with timestamp
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        filename = f"Coop_Ledger_Export_{timestamp}.xlsx"
        
        return StreamingResponse(
            excel_file,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Export failed: {str(e)}")

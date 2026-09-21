"""
Admin tool to approve loans and set interest rates.
Run this from command line to approve pending loans.
"""
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))
os.chdir(os.path.join(os.path.dirname(__file__), 'backend'))

from database import SessionLocal
from models import Loan, LoanStatus, Account, Transaction, TxType, ModuleType
from datetime import datetime, timezone, timedelta

db = SessionLocal()

try:
    # Get all active loans
    loans = db.query(Loan).filter(Loan.status == LoanStatus.active).all()
    
    if not loans:
        print("No active loans to approve.")
        sys.exit(0)
    
    print("\n" + "="*60)
    print("PENDING LOAN APPLICATIONS")
    print("="*60)
    
    for i, loan in enumerate(loans, 1):
        print(f"\n{i}. Loan ID: {loan.id}")
        print(f"   Member: User #{loan.user_id}")
        print(f"   Amount: ₦{loan.principal:,.2f}")
        print(f"   Tenure: {loan.tenure_months} months")
        print(f"   Purpose: {loan.purpose}")
        print(f"   Current Interest Rate: {loan.interest_rate}%")
        print(f"   Current Monthly Payment: ₦{loan.monthly_repayment:,.2f}")
        print(f"   Current Total Repayable: ₦{loan.total_repayable:,.2f}")
        print(f"   Applied: {loan.disbursed_at}")
    
    print("\n" + "="*60)
    print("\nEnter loan ID to approve (or 'q' to quit): ", end="")
    choice = input().strip()
    
    if choice.lower() == 'q':
        print("Exiting...")
        sys.exit(0)
    
    try:
        loan_id = int(choice)
    except ValueError:
        print("Invalid input!")
        sys.exit(1)
    
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        print(f"Loan {loan_id} not found!")
        sys.exit(1)
    
    print(f"\nApproving Loan #{loan.id}")
    print(f"Amount: ₦{loan.principal:,.2f}")
    print(f"Tenure: {loan.tenure_months} months")
    print(f"\nEnter interest rate (% per month, e.g., 5 for 5%): ", end="")
    
    try:
        interest_rate = float(input().strip())
    except ValueError:
        print("Invalid interest rate!")
        sys.exit(1)
    
    if interest_rate < 0 or interest_rate > 100:
        print("Interest rate must be between 0 and 100!")
        sys.exit(1)
    
    # Calculate loan details
    total_interest = round(loan.principal * (interest_rate / 100) * loan.tenure_months, 2)
    total_repayable = round(loan.principal + total_interest, 2)
    monthly_repayment = round(total_repayable / loan.tenure_months, 2)
    due_date = datetime.now(timezone.utc) + timedelta(days=30 * loan.tenure_months)
    
    print(f"\n{'='*60}")
    print("LOAN CALCULATION")
    print("="*60)
    print(f"Principal:          ₦{loan.principal:,.2f}")
    print(f"Interest Rate:      {interest_rate}% per month")
    print(f"Tenure:             {loan.tenure_months} months")
    print(f"Total Interest:     ₦{total_interest:,.2f}")
    print(f"Total Repayable:    ₦{total_repayable:,.2f}")
    print(f"Monthly Payment:    ₦{monthly_repayment:,.2f}")
    print(f"Due Date:           {due_date.date()}")
    print("="*60)
    print("\nConfirm approval? (y/n): ", end="")
    
    confirm = input().strip().lower()
    if confirm != 'y':
        print("Approval cancelled.")
        sys.exit(0)
    
    # Update loan
    loan.interest_rate = interest_rate
    loan.monthly_repayment = monthly_repayment
    loan.total_repayable = total_repayable
    loan.due_date = due_date
    loan.status = LoanStatus.active
    
    # Update loans account balance
    acc = db.query(Account).filter(
        Account.user_id == loan.user_id,
        Account.module == ModuleType.loans
    ).first()
    
    if not acc:
        acc = Account(user_id=loan.user_id, module=ModuleType.loans, balance=0.0)
        db.add(acc)
    
    acc.balance = round(acc.balance + total_repayable, 2)
    
    # Log transaction
    tx = Transaction(
        user_id=loan.user_id,
        module=ModuleType.loans,
        tx_type=TxType.credit,
        amount=loan.principal,
        description=f"Loan approved and disbursed — {loan.purpose}",
        balance_after=acc.balance
    )
    db.add(tx)
    
    db.commit()
    
    print("\n✅ Loan approved successfully!")
    print(f"   Loan ID: {loan.id}")
    print(f"   Amount disbursed: ₦{loan.principal:,.2f}")
    print(f"   Member must repay: ₦{total_repayable:,.2f}")
    print(f"   Monthly payment: ₦{monthly_repayment:,.2f}")
    
except Exception as e:
    db.rollback()
    print(f"\n❌ Error: {e}")
    sys.exit(1)
finally:
    db.close()

"""Reset demo account balances to zero."""
import sys
import os

# Add backend to path before importing
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

# Change to backend directory to use the correct database
os.chdir(os.path.join(os.path.dirname(__file__), 'backend'))

from database import SessionLocal
from models import User, Account, Transaction, Loan, ModuleType

db = SessionLocal()

try:
    # Find demo user
    demo_user = db.query(User).filter(User.email == "demo@demo.com").first()
    
    if not demo_user:
        print("Demo user not found!")
        sys.exit(1)
    
    print(f"Found demo user: {demo_user.full_name} ({demo_user.email})")
    
    # Delete all transactions
    deleted_txs = db.query(Transaction).filter(Transaction.user_id == demo_user.id).delete()
    print(f"Deleted {deleted_txs} transactions")
    
    # Delete all loans
    deleted_loans = db.query(Loan).filter(Loan.user_id == demo_user.id).delete()
    print(f"Deleted {deleted_loans} loans")
    
    # Reset all account balances to 0
    accounts = db.query(Account).filter(Account.user_id == demo_user.id).all()
    for account in accounts:
        account.balance = 0.0
        print(f"Reset {account.module.value} balance to ₦0.00")
    
    db.commit()
    print("\n✅ Demo account reset successfully!")
    print("\nCurrent balances:")
    for account in accounts:
        print(f"  {account.module.value}: ₦{account.balance:.2f}")
    
except Exception as e:
    db.rollback()
    print(f"Error: {e}")
finally:
    db.close()

import sys
import os

# Change to backend directory to use correct database
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal, engine
from models import Loan, LoanPayment, Transaction, Account, ModuleType
from sqlalchemy import inspect

db = SessionLocal()
inspector = inspect(engine)
existing_tables = inspector.get_table_names()

print(f"Existing tables: {existing_tables}\n")

# Delete loan_payments if table exists
if 'loan_payments' in existing_tables:
    deleted_payments = db.query(LoanPayment).delete()
    print(f"Deleted {deleted_payments} loan payments")
else:
    print("Table 'loan_payments' does not exist, skipping...")

# Delete loans if table exists
if 'loans' in existing_tables:
    deleted_loans = db.query(Loan).delete()
    print(f"Deleted {deleted_loans} loans")
else:
    print("Table 'loans' does not exist, skipping...")

# Delete loan transactions if transactions table exists
if 'transactions' in existing_tables:
    deleted_txs = db.query(Transaction).filter(Transaction.module == ModuleType.loans).delete()
    print(f"Deleted {deleted_txs} loan transactions")
else:
    print("Table 'transactions' does not exist, skipping...")

# Reset all loans account balances to 0 if accounts table exists
if 'accounts' in existing_tables:
    accounts = db.query(Account).filter(Account.module == ModuleType.loans).all()
    for acc in accounts:
        acc.balance = 0.0
    print(f"Reset {len(accounts)} loans account balance(s) to 0")
else:
    print("Table 'accounts' does not exist, skipping...")

db.commit()
db.close()

print("\n✓ Cleared all existing loans data from database successfully!")

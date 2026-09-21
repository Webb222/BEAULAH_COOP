import sys
import os

# Change to backend directory to use correct database
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal, engine
from models import Transaction, Account, ModuleType
from sqlalchemy import inspect

db = SessionLocal()
inspector = inspect(engine)
existing_tables = inspector.get_table_names()

print(f"Existing tables: {existing_tables}\n")

# Delete deposit transactions if transactions table exists
if 'transactions' in existing_tables:
    deleted_txs = db.query(Transaction).filter(Transaction.module == ModuleType.deposits).delete()
    print(f"Deleted {deleted_txs} deposit transactions")
else:
    print("Table 'transactions' does not exist, skipping...")

# Reset all deposits account balances to 0 if accounts table exists
if 'accounts' in existing_tables:
    accounts = db.query(Account).filter(Account.module == ModuleType.deposits).all()
    for acc in accounts:
        acc.balance = 0.0
    print(f"Reset {len(accounts)} deposits account balance(s) to 0")
else:
    print("Table 'accounts' does not exist, skipping...")

db.commit()
db.close()

print("\n✓ Cleared all deposits data from database successfully!")

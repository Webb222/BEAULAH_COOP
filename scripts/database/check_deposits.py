import sys
import os

# Change to backend directory to use correct database
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal
from models import Transaction, Account, ModuleType

db = SessionLocal()

# Check deposits transactions
txs = db.query(Transaction).filter(Transaction.module == ModuleType.deposits).all()
print(f"Deposits transactions: {len(txs)}")
for tx in txs:
    print(f"  - {tx.tx_type}: ₦{tx.amount} | Balance after: ₦{tx.balance_after}")

# Check deposits accounts
accounts = db.query(Account).filter(Account.module == ModuleType.deposits).all()
print(f"\nDeposits accounts: {len(accounts)}")
for acc in accounts:
    print(f"  - User {acc.user_id}: Balance = ₦{acc.balance}")

db.close()

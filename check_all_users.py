#!/usr/bin/env python3
"""Check all users and their recent transactions for bulk import reference"""

import sys
sys.path.insert(0, 'backend')

from backend.database import get_db
from backend.models import User, Transaction, Account
from datetime import datetime

db = next(get_db())

print("=" * 100)
print("ALL USERS IN THE SYSTEM")
print("=" * 100)

users = db.query(User).all()

for user in users:
    print(f"\n{'='*100}")
    print(f"User: {user.full_name}")
    print(f"Member ID: {user.member_id}")
    print(f"Email: {user.email}")
    print(f"Society: {user.society or 'Unassigned'}")
    print(f"Is Admin: {user.is_admin}")
    
    # Get account balances
    print(f"\n📊 Current Balances:")
    accounts = db.query(Account).filter(Account.user_id == user.id).all()
    for acc in accounts:
        print(f"  {acc.module.value.upper()}: ₦{acc.balance:,.2f}")
    
    # Get recent transactions (last 5)
    print(f"\n📋 Recent Transactions (Last 5):")
    txs = db.query(Transaction).filter(
        Transaction.user_id == user.id
    ).order_by(Transaction.created_at.desc()).limit(5).all()
    
    if txs:
        for tx in txs:
            print(f"  {tx.created_at.strftime('%d/%m/%Y')} | {tx.module.value.upper():8} | {tx.tx_type.value.upper():6} | ₦{tx.amount:>8,.2f} | Bal: ₦{tx.balance_after:,.2f}")
    else:
        print("  No transactions yet")

print(f"\n{'='*100}")
print(f"TOTAL USERS: {len(users)}")
print("=" * 100)

db.close()

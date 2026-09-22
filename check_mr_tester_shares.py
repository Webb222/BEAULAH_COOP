#!/usr/bin/env python3
"""Check Mr Tester's shares transactions to debug grouping issue"""

import sys
sys.path.insert(0, 'backend')

from backend.database import get_db
from backend.models import Transaction, User
from datetime import datetime

db = next(get_db())

# Find Mr Tester
user = db.query(User).filter(User.full_name.like('%tester%')).first()
if not user:
    print("❌ Mr Tester not found")
    sys.exit(1)

print(f"✅ User: {user.full_name} (ID: {user.id})")
print("=" * 80)

# Get all shares transactions for 22 Sept 2026
print("\n📊 ALL Shares Transactions for 22 Sept 2026:")
print("-" * 80)

txs = db.query(Transaction).filter(
    Transaction.user_id == user.id,
    Transaction.module == 'shares'
).order_by(Transaction.created_at.desc()).all()

sept_22_txs = []
for tx in txs:
    tx_date = tx.created_at.strftime('%d %b %Y')
    if tx_date == '22 Sep 2026':
        sept_22_txs.append(tx)
        print(f"  ID: {tx.id}")
        print(f"  Date/Time: {tx.created_at}")
        print(f"  Type: {tx.tx_type.value.upper()}")
        print(f"  Amount: ₦{tx.amount:,.2f}")
        print(f"  Balance After: ₦{tx.balance_after:,.2f}")
        print(f"  Description: {tx.description}")
        print("-" * 80)

print(f"\n📈 SUMMARY:")
print(f"  Total transactions on 22 Sept 2026: {len(sept_22_txs)}")

if len(sept_22_txs) > 0:
    total_credit = sum(tx.amount for tx in sept_22_txs if tx.tx_type.value == 'credit')
    total_debit = sum(tx.amount for tx in sept_22_txs if tx.tx_type.value == 'debit')
    print(f"  Total Credit: ₦{total_credit:,.2f}")
    print(f"  Total Debit: ₦{total_debit:,.2f}")
    print(f"  Final Balance: ₦{sept_22_txs[0].balance_after:,.2f}")
    print(f"\n  Expected on Transaction Card:")
    print(f"    Credit: ₦{total_credit:,.2f}")
    print(f"    Debit: ₦{total_debit:,.2f}")
    print(f"    Balance: ₦{sept_22_txs[0].balance_after:,.2f}")

print("\n" + "=" * 80)
print("📋 ALL Shares Transactions (Most Recent 10):")
print("-" * 80)

recent_txs = db.query(Transaction).filter(
    Transaction.user_id == user.id,
    Transaction.module == 'shares'
).order_by(Transaction.created_at.desc()).limit(10).all()

for tx in recent_txs:
    print(f"ID: {tx.id} | {tx.created_at} | {tx.tx_type.value.upper()} ₦{tx.amount:,.2f} | Bal: ₦{tx.balance_after:,.2f}")
    print(f"  Desc: {tx.description[:80]}")

db.close()

"""
Script to investigate member deposit balance issue
"""
from database import SessionLocal
import models
from decimal import Decimal

db = SessionLocal()

# Find Mr tester (Mem-104)
user = db.query(models.User).filter(models.User.member_id == 'Mem-104').first()

if not user:
    print("❌ User with member_id 'Mem-104' not found!")
    exit(1)

print(f"✅ User Found: {user.full_name}")
print(f"   User ID: {user.id}")
print(f"   Member ID: {user.member_id}")
print(f"   Email: {user.email}")

print("\n" + "="*80)
print("CURRENT ACCOUNT BALANCES")
print("="*80)

accounts = db.query(models.Account).filter(models.Account.user_id == user.id).all()
for acc in accounts:
    print(f"  {acc.module.value.capitalize():<15} ₦{acc.balance:>10,.2f}")

print("\n" + "="*80)
print("RECENT DEPOSIT TRANSACTIONS (Last 10)")
print("="*80)

txs = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.module == models.ModuleType.deposits
).order_by(models.Transaction.created_at.desc()).limit(10).all()

if not txs:
    print("  ❌ No deposit transactions found!")
else:
    print(f"{'Date':<25} {'Type':<10} {'Amount':<15} {'Balance After':<15} {'Description':<40}")
    print("-"*80)
    for tx in txs:
        print(f"{str(tx.created_at):<25} {tx.tx_type.value:<10} ₦{tx.amount:>10,.2f}   ₦{tx.balance_after:>10,.2f}   {tx.description[:40]}")

print("\n" + "="*80)
print("CALCULATION CHECK")
print("="*80)

# Calculate what the balance SHOULD be based on transactions
total_credits = sum(tx.amount for tx in txs if tx.tx_type == models.TxType.credit)
total_debits = sum(tx.amount for tx in txs if tx.tx_type == models.TxType.debit)
calculated_balance = total_credits - total_debits

print(f"  Total Credits (last 10):  ₦{total_credits:>10,.2f}")
print(f"  Total Debits (last 10):   ₦{total_debits:>10,.2f}")
print(f"  Calculated Balance:       ₦{calculated_balance:>10,.2f}")
print(f"  Actual Account Balance:   ₦{accounts[0].balance if accounts else 0:>10,.2f}")

# Get the latest transaction
if txs:
    latest = txs[0]
    print(f"\n  Latest Transaction:")
    print(f"    Date: {latest.created_at}")
    print(f"    Type: {latest.tx_type.value}")
    print(f"    Amount: ₦{latest.amount:,.2f}")
    print(f"    Balance After: ₦{latest.balance_after:,.2f}")
    print(f"    Description: {latest.description}")

# Check if there are transactions from Nov 19
print("\n" + "="*80)
print("NOVEMBER 19, 2026 TRANSACTIONS")
print("="*80)

from datetime import datetime, timezone as tz
nov19_start = datetime(2026, 11, 19, 0, 0, 0, tzinfo=tz.utc)
nov19_end = datetime(2026, 11, 19, 23, 59, 59, tzinfo=tz.utc)

nov19_txs = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.created_at >= nov19_start,
    models.Transaction.created_at <= nov19_end
).all()

if not nov19_txs:
    print("  ℹ️  No transactions found for November 19, 2026")
else:
    print(f"  Found {len(nov19_txs)} transactions on Nov 19, 2026:")
    for tx in nov19_txs:
        print(f"    {tx.module.value} | {tx.tx_type.value} | ₦{tx.amount:,.2f} | {tx.description}")

db.close()

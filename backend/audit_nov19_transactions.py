"""
Detailed audit of Nov 19, 2026 transactions for Mr tester
Shows EXACTLY what happened in the database
"""
from database import SessionLocal
import models
from datetime import datetime, timezone as tz

db = SessionLocal()

# Find Mr tester
user = db.query(models.User).filter(models.User.member_id == 'Mem-104').first()

if not user:
    print("❌ User not found!")
    exit(1)

print(f"✅ User: {user.full_name} (ID: {user.id}, Member ID: {user.member_id})")
print("\n" + "="*100)
print("COMPLETE TRANSACTION LEDGER FOR NOVEMBER 19, 2026")
print("="*100)

# Get ALL transactions for Nov 19, 2026
nov19_start = datetime(2026, 11, 19, 0, 0, 0, tzinfo=tz.utc)
nov19_end = datetime(2026, 11, 19, 23, 59, 59, tzinfo=tz.utc)

all_txs = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.created_at >= nov19_start,
    models.Transaction.created_at <= nov19_end
).order_by(models.Transaction.created_at).all()

if not all_txs:
    print("ℹ️  No transactions found for November 19, 2026")
else:
    print(f"\nFound {len(all_txs)} transactions on Nov 19, 2026:\n")
    
    for i, tx in enumerate(all_txs, 1):
        print(f"Transaction #{i}")
        print(f"  ID: {tx.id}")
        print(f"  Time: {tx.created_at}")
        print(f"  Module: {tx.module.value.upper()}")
        print(f"  Type: {tx.tx_type.value.upper()}")
        print(f"  Amount: ₦{tx.amount:,.2f}")
        print(f"  Balance After: ₦{tx.balance_after:,.2f}")
        print(f"  Description: {tx.description}")
        print("-" * 100)

print("\n" + "="*100)
print("BREAKDOWN BY MODULE")
print("="*100)

modules = ['shares', 'loans', 'savings', 'deposits']
for module_name in modules:
    module_txs = [tx for tx in all_txs if tx.module.value == module_name]
    
    if not module_txs:
        continue
        
    print(f"\n{module_name.upper()}:")
    
    total_credit = sum(tx.amount for tx in module_txs if tx.tx_type == models.TxType.credit)
    total_debit = sum(tx.amount for tx in module_txs if tx.tx_type == models.TxType.debit)
    
    print(f"  Total Credits: ₦{total_credit:,.2f}")
    print(f"  Total Debits:  ₦{total_debit:,.2f}")
    print(f"  Net:           ₦{(total_credit - total_debit):,.2f}")
    
    # Show individual transactions
    for tx in module_txs:
        print(f"    • {tx.tx_type.value.upper()}: ₦{tx.amount:,.2f} → Balance After: ₦{tx.balance_after:,.2f}")

print("\n" + "="*100)
print("CURRENT ACCOUNT BALANCES (Real-time from database)")
print("="*100)

accounts = db.query(models.Account).filter(models.Account.user_id == user.id).all()
for acc in accounts:
    print(f"  {acc.module.value.capitalize():<15} ₦{acc.balance:>10,.2f}")

print("\n" + "="*100)
print("ANALYSIS")
print("="*100)

# Check for any anomalies
print("\n🔍 Checking for issues...")

for module_name in modules:
    module_txs = [tx for tx in all_txs if tx.module.value == module_name]
    
    if not module_txs:
        continue
    
    # Check if there are debits without corresponding credits
    credits = [tx for tx in module_txs if tx.tx_type == models.TxType.credit]
    debits = [tx for tx in module_txs if tx.tx_type == models.TxType.debit]
    
    if debits and not credits:
        print(f"\n⚠️  {module_name.upper()}: Found {len(debits)} DEBIT(s) but NO CREDITS!")
        print(f"   This means money was taken out without being deposited first.")
        for d in debits:
            print(f"   • Debit: ₦{d.amount:,.2f} at {d.created_at}")
            print(f"     Description: {d.description}")

db.close()

"""
Trace the exact source of Nov 19 transactions
Check all possible ways a transaction could be created
"""
from database import SessionLocal
import models
from datetime import datetime, timezone as tz, timedelta

db = SessionLocal()

user = db.query(models.User).filter(models.User.member_id == 'Mem-104').first()

print(f"✅ Investigating: {user.full_name} (ID: {user.id})")
print("\n" + "="*100)
print("TRACING TRANSACTION SOURCES FOR NOV 19, 2026")
print("="*100)

nov19_start = datetime(2026, 11, 19, 0, 0, 0, tzinfo=tz.utc)
nov19_end = datetime(2026, 11, 19, 23, 59, 59, tzinfo=tz.utc)

all_txs = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.created_at >= nov19_start,
    models.Transaction.created_at <= nov19_end
).order_by(models.Transaction.created_at).all()

print("\n📋 POSSIBLE TRANSACTION SOURCES:")
print("   1. Admin manual entry via /api/admin/members/transaction")
print("   2. Paystack webhook payment via /api/webhooks/paystack")
print("   3. Withdrawal approval via /api/admin/withdrawals/{id}/approve")
print("   4. Loan repayment via /api/loans/repay")
print("   5. Bulk shares deduction via /api/admin/shares/deduct")
print("   6. Transaction edit via /api/admin/transactions/{id}")

for i, tx in enumerate(all_txs, 1):
    print(f"\n" + "="*100)
    print(f"Transaction #{i} - ID: {tx.id}")
    print("="*100)
    print(f"  Time: {tx.created_at}")
    print(f"  Module: {tx.module.value.upper()}")
    print(f"  Type: {tx.tx_type.value.upper()}")
    print(f"  Amount: ₦{tx.amount:,.2f}")
    print(f"  Balance After: ₦{tx.balance_after:,.2f}")
    print(f"  Description: {tx.description}")
    
    # Analyze description to determine source
    desc = tx.description.lower()
    
    print("\n🔍 SOURCE ANALYSIS:")
    
    if "online payment" in desc or "ref:" in desc:
        print("   ✅ SOURCE: Paystack webhook (Online payment)")
        print("   💡 This was created when a user paid via Paystack")
    
    elif "withdrawal:" in desc:
        print("   ✅ SOURCE: Withdrawal approval")
        print("   💡 Admin approved a withdrawal request")
    
    elif "manual" in desc and "admin" in desc:
        print("   ✅ SOURCE: Admin manual entry")
        print("   💡 Admin manually added this transaction")
    
    elif "monthly shares deduction" in desc or "meeting" in desc and "deducted by admin" in desc:
        print("   ✅ SOURCE: Bulk shares deduction")
        print("   💡 Admin ran bulk shares deduction for meeting")
    
    elif "additional" in desc and "payment" in desc:
        print("   ✅ SOURCE: Transaction edit (additional payment)")
        print("   💡 Admin edited an existing transaction to add more")
    
    elif "meeting transaction" in desc and "(edited)" in desc:
        print("   ⚠️  SOURCE: Manual entry or Edit (UNCLEAR)")
        print("   💡 Description suggests admin entered/edited during meeting")
        print("\n   🔎 CHECKING RELATED TRANSACTIONS:")
        
        # Check if there's a pattern suggesting bulk operation
        same_time_txs = db.query(models.Transaction).filter(
            models.Transaction.created_at >= tx.created_at - timedelta(seconds=10),
            models.Transaction.created_at <= tx.created_at + timedelta(seconds=10),
            models.Transaction.user_id == user.id
        ).count()
        
        if same_time_txs > 1:
            print(f"   📊 Found {same_time_txs} transactions within 10 seconds")
            print("   💡 Suggests manual entry of multiple transactions at once")
    
    elif "loan repayment" in desc:
        print("   ✅ SOURCE: Loan repayment")
        print("   💡 User made a loan payment")
    
    else:
        print("   ❓ SOURCE: UNKNOWN or LEGACY")
        print("   💡 Description doesn't match any known pattern")

print("\n" + "="*100)
print("CHECKING FOR ADMIN ACTIVITY LOGS")
print("="*100)

# Check if there are any other transactions created in the same minute
print("\n🕐 Transactions created in same time window (21:08-21:10):")

time_window_txs = db.query(models.Transaction).filter(
    models.Transaction.created_at >= datetime(2026, 11, 19, 21, 8, 0, tzinfo=tz.utc),
    models.Transaction.created_at <= datetime(2026, 11, 19, 21, 10, 0, tzinfo=tz.utc)
).order_by(models.Transaction.created_at).all()

# Group by user
by_user = {}
for tx in time_window_txs:
    if tx.user_id not in by_user:
        user_obj = db.query(models.User).filter(models.User.id == tx.user_id).first()
        by_user[tx.user_id] = {
            'name': user_obj.full_name if user_obj else 'Unknown',
            'transactions': []
        }
    by_user[tx.user_id]['transactions'].append(tx)

print(f"\n📊 Found {len(time_window_txs)} total transactions in this time window across {len(by_user)} users:\n")

for user_id, data in by_user.items():
    print(f"  👤 {data['name']} (ID: {user_id}):")
    print(f"     {len(data['transactions'])} transactions")
    
    if user_id == user.id:
        print("     ⭐ THIS IS MR TESTER")

print("\n💡 CONCLUSION:")
print("   If multiple users have transactions at the same time with '(edited)' descriptions,")
print("   it suggests a BULK OPERATION or BATCH IMPORT was performed.")

db.close()

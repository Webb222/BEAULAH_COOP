"""
Check all withdrawal requests for Mr tester, especially today
"""
from database import SessionLocal
import models
from datetime import datetime, timezone as tz, timedelta

db = SessionLocal()

# Find Mr tester
user = db.query(models.User).filter(models.User.member_id == 'Mem-104').first()

if not user:
    print("❌ User not found!")
    exit(1)

print(f"✅ User: {user.full_name} (ID: {user.id}, Member ID: {user.member_id})")

print("\n" + "="*100)
print("WITHDRAWAL REQUESTS HISTORY (All Time)")
print("="*100)

# Get ALL withdrawal requests for this user (approved, rejected, pending, deleted)
# Note: After approval/rejection, the request is DELETED from the table
# So we can only see what's currently in the table

all_withdrawals = db.query(models.WithdrawalRequest).filter(
    models.WithdrawalRequest.user_id == user.id
).order_by(models.WithdrawalRequest.requested_at.desc()).all()

if all_withdrawals:
    print(f"\nFound {len(all_withdrawals)} PENDING withdrawal requests:\n")
    for w in all_withdrawals:
        print(f"Request ID: {w.id}")
        print(f"  Module: {w.module.value.upper()}")
        print(f"  Amount: ₦{w.amount:,.2f}")
        print(f"  Bank: {w.bank_name}")
        print(f"  Account: {w.account_number} ({w.account_name})")
        print(f"  Reason: {w.reason}")
        print(f"  Status: {w.status.value.upper()}")
        print(f"  Requested: {w.requested_at}")
        print(f"  Processed: {w.processed_at if w.processed_at else 'Not yet'}")
        print(f"  Processed by: {w.processed_by if w.processed_by else 'N/A'}")
        print("-" * 100)
else:
    print("\n✅ No pending withdrawal requests found.")
    print("\nℹ️  Note: Approved/rejected requests are deleted from the system after processing.")

print("\n" + "="*100)
print("CHECKING TRANSACTION DESCRIPTIONS FOR WITHDRAWAL CLUES")
print("="*100)

# Check transaction descriptions for "withdrawal" keyword
today_start = datetime.now(tz.utc).replace(hour=0, minute=0, second=0, microsecond=0)
today_end = datetime.now(tz.utc)

withdrawal_txs = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.description.ilike('%withdrawal%')
).order_by(models.Transaction.created_at.desc()).limit(10).all()

if withdrawal_txs:
    print(f"\nFound {len(withdrawal_txs)} transactions with 'withdrawal' in description:\n")
    for tx in withdrawal_txs:
        is_today = today_start <= tx.created_at <= today_end
        marker = "🔥 TODAY" if is_today else ""
        
        print(f"{marker} Transaction ID: {tx.id}")
        print(f"  Date: {tx.created_at}")
        print(f"  Module: {tx.module.value.upper()}")
        print(f"  Type: {tx.tx_type.value.upper()}")
        print(f"  Amount: ₦{tx.amount:,.2f}")
        print(f"  Balance After: ₦{tx.balance_after:,.2f}")
        print(f"  Description: {tx.description}")
        print("-" * 100)
else:
    print("\nℹ️  No transactions with 'withdrawal' keyword found.")

print("\n" + "="*100)
print("TODAY'S DEBIT TRANSACTIONS (Potential Withdrawals)")
print("="*100)

today_debits = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.tx_type == models.TxType.debit,
    models.Transaction.created_at >= today_start,
    models.Transaction.created_at <= today_end
).order_by(models.Transaction.created_at).all()

if today_debits:
    print(f"\nFound {len(today_debits)} DEBIT transactions today:\n")
    for tx in today_debits:
        print(f"Transaction ID: {tx.id}")
        print(f"  Time: {tx.created_at}")
        print(f"  Module: {tx.module.value.upper()}")
        print(f"  Amount: ₦{tx.amount:,.2f}")
        print(f"  Balance After: ₦{tx.balance_after:,.2f}")
        print(f"  Description: {tx.description}")
        print("-" * 100)
else:
    print("\nℹ️  No debit transactions found today.")

print("\n" + "="*100)
print("CHECKING ALL TRANSACTIONS FOR TODAY")
print("="*100)

today_all = db.query(models.Transaction).filter(
    models.Transaction.user_id == user.id,
    models.Transaction.created_at >= today_start,
    models.Transaction.created_at <= today_end
).order_by(models.Transaction.created_at).all()

if today_all:
    print(f"\nAll {len(today_all)} transactions today:\n")
    
    by_module = {}
    for tx in today_all:
        module = tx.module.value
        if module not in by_module:
            by_module[module] = {'credits': [], 'debits': []}
        
        if tx.tx_type == models.TxType.credit:
            by_module[module]['credits'].append(tx)
        else:
            by_module[module]['debits'].append(tx)
    
    for module_name, txs in by_module.items():
        print(f"\n{module_name.upper()}:")
        
        if txs['credits']:
            print(f"  Credits ({len(txs['credits'])}):")
            for tx in txs['credits']:
                print(f"    • ₦{tx.amount:,.2f} at {tx.created_at.strftime('%H:%M:%S')} - {tx.description}")
        
        if txs['debits']:
            print(f"  Debits ({len(txs['debits'])}):")
            for tx in txs['debits']:
                print(f"    • ₦{tx.amount:,.2f} at {tx.created_at.strftime('%H:%M:%S')} - {tx.description}")
else:
    print("\nℹ️  No transactions found today.")

db.close()

print("\n" + "="*100)
print("CONCLUSION")
print("="*100)
print("\n✅ If you approved a withdrawal, it would show as a DEBIT transaction")
print("   with 'Withdrawal:' in the description.")
print("\n✅ Pending withdrawal requests are kept in the system until processed.")
print("\n✅ After approval, the request is deleted and only the transaction remains.")

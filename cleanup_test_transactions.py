"""
Cleanup script to remove test/incorrect transactions
"""
import sys
sys.path.insert(0, 'backend')

from database import SessionLocal
import models

db = SessionLocal()

print("\n" + "="*80)
print("CLEANUP OPTIONS")
print("="*80)
print("1. Delete ALL transactions from 2024")
print("2. Delete ALL transactions from 2026")
print("3. Delete both 2024 and 2026 transactions")
print("4. Show what would be deleted (dry run)")
print("5. Cancel")

choice = input("\nEnter your choice (1-5): ").strip()

if choice == '5':
    print("Cancelled.")
    db.close()
    exit()

# Get transactions to delete
to_delete = []

if choice in ['1', '3', '4']:
    txs_2024 = db.query(models.Transaction).filter(
        models.Transaction.created_at >= '2024-01-01',
        models.Transaction.created_at < '2025-01-01'
    ).all()
    to_delete.extend(txs_2024)
    print(f"\n📋 Found {len(txs_2024)} transactions from 2024")

if choice in ['2', '3', '4']:
    txs_2026 = db.query(models.Transaction).filter(
        models.Transaction.created_at >= '2026-01-01',
        models.Transaction.created_at < '2027-01-01'
    ).all()
    to_delete.extend(txs_2026)
    print(f"\n📋 Found {len(txs_2026)} transactions from 2026")

if not to_delete:
    print("\n✅ No transactions to delete.")
    db.close()
    exit()

# Show what will be deleted
print("\n" + "="*80)
print(f"TRANSACTIONS TO BE DELETED ({len(to_delete)} total)")
print("="*80)
for tx in to_delete[:10]:  # Show first 10
    user = db.query(models.User).filter(models.User.id == tx.user_id).first()
    print(f"ID {tx.id}: {user.full_name if user else 'Unknown'} - {tx.module.value} {tx.tx_type.value} ₦{tx.amount} on {tx.created_at}")

if len(to_delete) > 10:
    print(f"... and {len(to_delete) - 10} more")

if choice == '4':
    print("\n🔍 DRY RUN - No changes made.")
    db.close()
    exit()

# Confirm deletion
confirm = input(f"\n⚠️  Delete {len(to_delete)} transactions? This CANNOT be undone! (yes/no): ").strip().lower()

if confirm == 'yes':
    for tx in to_delete:
        db.delete(tx)
    db.commit()
    print(f"\n✅ Deleted {len(to_delete)} transactions successfully!")
else:
    print("\n❌ Deletion cancelled.")

db.close()

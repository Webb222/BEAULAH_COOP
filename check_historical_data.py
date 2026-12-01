"""
Quick script to verify historical data is being saved correctly
"""
import sys
sys.path.insert(0, 'backend')

from database import SessionLocal
import models

db = SessionLocal()

# Get the most recent transactions
recent_txs = db.query(models.Transaction).order_by(
    models.Transaction.created_at.desc()
).limit(20).all()

print("\n" + "="*80)
print("RECENT 20 TRANSACTIONS (Most recent first)")
print("="*80)

for tx in recent_txs:
    user = db.query(models.User).filter(models.User.id == tx.user_id).first()
    print(f"""
ID: {tx.id}
User: {user.full_name if user else 'Unknown'} (ID: {tx.user_id})
Module: {tx.module.value}
Type: {tx.tx_type.value}
Amount: ₦{tx.amount:,.2f}
Balance After: ₦{tx.balance_after:,.2f}
Description: {tx.description}
Created At: {tx.created_at}
---""")

# Get transactions grouped by year
from sqlalchemy import func, extract

year_counts = db.query(
    extract('year', models.Transaction.created_at).label('year'),
    func.count(models.Transaction.id).label('count')
).group_by('year').order_by('year').all()

print("\n" + "="*80)
print("TRANSACTIONS BY YEAR")
print("="*80)
for year, count in year_counts:
    print(f"Year {int(year)}: {count} transactions")

db.close()

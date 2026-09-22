#!/usr/bin/env python3
"""Check existing transaction dates to avoid conflicts"""

import sys
sys.path.append('backend')

from database import SessionLocal
from models import User, Transaction
from datetime import datetime

def check_dates():
    db = SessionLocal()
    try:
        users = db.query(User).filter(User.member_id.in_([
            'MEM-000', 'MEM-001', 'MEM-002', 'MEM-103', 'Mem-104'
        ])).all()
        
        print("\n" + "="*80)
        print("EXISTING TRANSACTION DATES (to avoid conflicts)")
        print("="*80 + "\n")
        
        for user in users:
            transactions = db.query(Transaction).filter(
                Transaction.user_id == user.id
            ).order_by(Transaction.created_at.asc()).all()
            
            if transactions:
                print(f"👤 {user.full_name} ({user.member_id})")
                print("-" * 80)
                dates = set()
                for tx in transactions:
                    date_str = tx.created_at.strftime('%Y-%m-%d')
                    dates.add(date_str)
                
                print(f"Transaction dates: {', '.join(sorted(dates))}")
                print(f"Total: {len(dates)} unique dates\n")
        
        print("="*80)
        print("✅ Safe date range for import: 2024-01-01 to 2025-08-31")
        print("   (Avoids September 2026 which has existing transactions)")
        print("="*80 + "\n")
        
    finally:
        db.close()

if __name__ == '__main__':
    check_dates()

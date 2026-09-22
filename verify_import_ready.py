#!/usr/bin/env python3
"""Verify bulk import is ready to work with current database"""

import sys
sys.path.append('backend')

from database import SessionLocal
from models import User
import csv

def verify_import():
    print("\n" + "="*80)
    print("BULK IMPORT READINESS CHECK")
    print("="*80 + "\n")
    
    # Check 1: Verify users exist
    print("✓ Checking database users...")
    db = SessionLocal()
    try:
        users = db.query(User).all()
        existing_members = {u.member_id: u.full_name for u in users}
        
        print(f"  Found {len(existing_members)} users in database:")
        for mid, name in existing_members.items():
            print(f"    - {mid}: {name}")
        
        # Check 2: Verify CSV file
        print(f"\n✓ Checking TEST_DATA_IMPORT.csv...")
        with open('TEST_DATA_IMPORT.csv', 'r') as f:
            reader = csv.DictReader(f)
            rows = list(reader)
            
        print(f"  Found {len(rows)} transactions in CSV")
        
        # Check 3: Validate member IDs match
        print(f"\n✓ Validating member IDs...")
        csv_members = set(row['member_id'].strip() for row in rows)
        
        missing = []
        matched = []
        for member_id in csv_members:
            if member_id in existing_members:
                matched.append(member_id)
            else:
                missing.append(member_id)
        
        if matched:
            print(f"  ✅ {len(matched)} member(s) found in database:")
            for mid in matched:
                count = sum(1 for r in rows if r['member_id'].strip() == mid)
                print(f"     - {mid} ({existing_members[mid]}): {count} transactions")
        
        if missing:
            print(f"\n  ⚠️  WARNING: {len(missing)} member(s) NOT found in database:")
            for mid in missing:
                count = sum(1 for r in rows if r['member_id'].strip() == mid)
                print(f"     - {mid}: {count} transactions (WILL BE SKIPPED)")
        
        # Check 4: Date range
        print(f"\n✓ Checking date range...")
        from datetime import datetime
        dates = [datetime.strptime(r['date'], '%Y-%m-%d') for r in rows]
        print(f"  Earliest: {min(dates).strftime('%d %b %Y')}")
        print(f"  Latest:   {max(dates).strftime('%d %b %Y')}")
        
        # Check 5: Transaction breakdown
        print(f"\n✓ Transaction breakdown by module:")
        module_stats = {
            'shares': {'credit': 0, 'debit': 0, 'count': 0},
            'loans': {'credit': 0, 'debit': 0, 'count': 0},
            'savings': {'credit': 0, 'debit': 0, 'count': 0},
            'deposits': {'credit': 0, 'debit': 0, 'count': 0}
        }
        
        for row in rows:
            for module in ['shares', 'loans', 'savings', 'deposits']:
                credit = float(row.get(f'{module}_credit', 0) or 0)
                debit = float(row.get(f'{module}_debit', 0) or 0)
                if credit > 0 or debit > 0:
                    module_stats[module]['count'] += 1
                    module_stats[module]['credit'] += credit
                    module_stats[module]['debit'] += debit
        
        for module, stats in module_stats.items():
            if stats['count'] > 0:
                print(f"  {module.capitalize():<10} {stats['count']:>3} txns | "
                      f"Credit: ₦{stats['credit']:>10,.2f} | "
                      f"Debit: ₦{stats['debit']:>10,.2f}")
        
        # Final verdict
        print("\n" + "="*80)
        if not missing:
            print("✅ READY TO IMPORT!")
            print("="*80)
            print("\nNext steps:")
            print("1. Start server: cd backend && uvicorn main:app --reload")
            print("2. Login as admin: http://127.0.0.1:8000/pages/admin-login.html")
            print("3. Go to 'Bulk Import' section")
            print("4. Upload TEST_DATA_IMPORT.csv")
            print("5. Verify balances match expected values\n")
        else:
            print("⚠️  WARNING: Some members not found")
            print("="*80)
            print("\nOptions:")
            print("1. Remove transactions for missing members from CSV")
            print("2. Register missing members first")
            print("3. Proceed anyway (missing transactions will be skipped)\n")
        
    finally:
        db.close()

if __name__ == '__main__':
    verify_import()

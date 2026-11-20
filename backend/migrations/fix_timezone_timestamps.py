"""
Migration: Fix Timezone-Aware Timestamps

This migration converts all TIMESTAMP columns to TIMESTAMP WITH TIME ZONE
to properly store and return timezone information.

This fixes the "1 hour ago" issue where timestamps were stored without timezone info.
"""

import os
import sys
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

sys.path.append(os.path.dirname(os.path.dirname(__file__)))

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    print("❌ DATABASE_URL not found in environment variables!")
    sys.exit(1)

print(f"🔗 Connecting to database...")
engine = create_engine(DATABASE_URL)

# SQL statements to alter timestamp columns
migrations = [
    # Users table
    "ALTER TABLE users ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC';",
    
    # Transactions table
    "ALTER TABLE transactions ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC';",
    
    # Loans table
    "ALTER TABLE loans ALTER COLUMN disbursed_at TYPE TIMESTAMP WITH TIME ZONE USING disbursed_at AT TIME ZONE 'UTC';",
    "ALTER TABLE loans ALTER COLUMN due_date TYPE TIMESTAMP WITH TIME ZONE USING due_date AT TIME ZONE 'UTC';",
    
    # Loan Payments table
    "ALTER TABLE loan_payments ALTER COLUMN paid_at TYPE TIMESTAMP WITH TIME ZONE USING paid_at AT TIME ZONE 'UTC';",
    
    # Withdrawal Requests table
    "ALTER TABLE withdrawal_requests ALTER COLUMN requested_at TYPE TIMESTAMP WITH TIME ZONE USING requested_at AT TIME ZONE 'UTC';",
    "ALTER TABLE withdrawal_requests ALTER COLUMN processed_at TYPE TIMESTAMP WITH TIME ZONE USING processed_at AT TIME ZONE 'UTC';",
    
    # Notifications table
    "ALTER TABLE notifications ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC';",
]

def run_migration():
    """Execute the migration"""
    print("🚀 Converting TIMESTAMP to TIMESTAMP WITH TIME ZONE\n")
    
    with engine.connect() as conn:
        # Start transaction
        trans = conn.begin()
        
        try:
            for i, sql in enumerate(migrations, 1):
                table_column = sql.split("ALTER TABLE ")[1].split(" ALTER COLUMN ")[0]
                column = sql.split("ALTER COLUMN ")[1].split(" TYPE")[0]
                
                print(f"[{i}/{len(migrations)}] Converting {table_column}.{column}...", end=" ")
                
                conn.execute(text(sql))
                print("✅")
            
            # Commit all changes
            trans.commit()
            print(f"\n✅ Migration completed successfully!")
            print(f"   All timestamp columns now store timezone information")
            
        except Exception as e:
            # Rollback on error
            trans.rollback()
            print(f"\n❌ Migration failed: {str(e)}")
            print("   All changes have been rolled back.")
            sys.exit(1)

def verify_migration():
    """Verify the migration was successful"""
    print("\n🔍 Verifying migration...")
    
    verification_query = """
    SELECT 
        table_name,
        column_name,
        data_type
    FROM information_schema.columns
    WHERE table_name IN ('users', 'transactions', 'loans', 'loan_payments', 'withdrawal_requests', 'notifications')
    AND column_name IN ('created_at', 'disbursed_at', 'due_date', 'paid_at', 'requested_at', 'processed_at')
    ORDER BY table_name, column_name;
    """
    
    with engine.connect() as conn:
        result = conn.execute(text(verification_query))
        rows = result.fetchall()
        
        print("\n📊 Timestamp Column Types After Migration:")
        print("-" * 70)
        print(f"{'Table':<25} {'Column':<20} {'Type':<25}")
        print("-" * 70)
        
        all_timestamptz = True
        for row in rows:
            table, column, dtype = row
            print(f"{table:<25} {column:<20} {dtype:<25}")
            
            if 'time zone' not in dtype.lower():
                all_timestamptz = False
        
        print("-" * 70)
        
        if all_timestamptz:
            print("\n✅ All timestamp columns successfully converted to TIMESTAMP WITH TIME ZONE!")
        else:
            print("\n⚠️  Some columns are not TIMESTAMPTZ. Please check manually.")

def test_timestamp():
    """Test that new timestamps are properly timezone-aware"""
    print("\n🧪 Testing new timestamp creation...")
    
    test_query = """
    SELECT 
        created_at,
        extract(timezone from created_at) as tz_offset
    FROM notifications 
    ORDER BY id DESC 
    LIMIT 1;
    """
    
    with engine.connect() as conn:
        result = conn.execute(text(test_query))
        row = result.fetchone()
        
        if row:
            timestamp, tz_offset = row
            print(f"\n📅 Latest notification timestamp: {timestamp}")
            print(f"🌍 Timezone offset: {tz_offset} seconds from UTC")
            
            if tz_offset is not None or '+' in str(timestamp) or 'UTC' in str(timestamp):
                print("✅ Timestamp is timezone-aware!")
            else:
                print("⚠️  Timestamp may not be timezone-aware")
        else:
            print("ℹ️  No notifications found to test")

if __name__ == "__main__":
    print("=" * 80)
    print("  COOP APP - Fix Timezone-Aware Timestamps Migration")
    print("=" * 80)
    
    response = input("\n⚠️  This will modify your database schema. Continue? (yes/no): ")
    
    if response.lower() in ['yes', 'y']:
        run_migration()
        verify_migration()
        test_timestamp()
        print("\n🎉 Migration complete! Timestamps now properly store timezone info.")
        print("   New notifications will show correct 'just now' timestamps!")
    else:
        print("\n❌ Migration cancelled.")

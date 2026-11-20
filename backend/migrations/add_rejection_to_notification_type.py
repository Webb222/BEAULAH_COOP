"""
Migration: Add 'rejection' value to NotificationType enum

This migration adds the missing 'rejection' value to the notificationtype enum in PostgreSQL.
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

def run_migration():
    """Add rejection value to NotificationType enum"""
    print("🚀 Adding 'rejection' to NotificationType enum...\n")
    
    # SQL to add new enum value
    sql = "ALTER TYPE notificationtype ADD VALUE IF NOT EXISTS 'rejection';"
    
    with engine.connect() as conn:
        try:
            # PostgreSQL doesn't support adding enum values in a transaction
            # We need to use autocommit mode
            conn.execute(text("COMMIT"))  # Close any existing transaction
            conn.execute(text(sql))
            
            print("✅ Successfully added 'rejection' to NotificationType enum")
            
        except Exception as e:
            print(f"❌ Migration failed: {str(e)}")
            # Check if it already exists
            if "already exists" in str(e) or "rejection" in str(e):
                print("ℹ️  'rejection' value already exists in enum. No action needed.")
            else:
                sys.exit(1)

def verify_migration():
    """Verify the enum has all expected values"""
    print("\n🔍 Verifying NotificationType enum values...")
    
    query = """
    SELECT enumlabel 
    FROM pg_enum 
    WHERE enumtypid = (
        SELECT oid 
        FROM pg_type 
        WHERE typname = 'notificationtype'
    )
    ORDER BY enumsortorder;
    """
    
    with engine.connect() as conn:
        result = conn.execute(text(query))
        values = [row[0] for row in result.fetchall()]
        
        print("\n📊 NotificationType enum values:")
        print("-" * 40)
        for value in values:
            print(f"  • {value}")
        print("-" * 40)
        
        expected = ['loan_reminder', 'meeting', 'approval', 'rejection', 'general', 'system']
        missing = [v for v in expected if v not in values]
        
        if missing:
            print(f"\n⚠️  Missing values: {', '.join(missing)}")
        else:
            print("\n✅ All expected values present!")

if __name__ == "__main__":
    print("=" * 80)
    print("  COOP APP - Add 'rejection' to NotificationType Enum")
    print("=" * 80)
    
    run_migration()
    verify_migration()
    print("\n🎉 Migration complete!")

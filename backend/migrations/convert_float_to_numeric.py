"""
Migration: Convert Float columns to Numeric(10, 2) for precise money calculations

This migration changes all monetary columns from Float to Numeric to prevent
floating-point precision errors in financial calculations.

Run this script ONCE after deploying the code changes to models.py
"""

import os
import sys
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

# Add parent directory to path to import models
sys.path.append(os.path.dirname(os.path.dirname(__file__)))

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    print("❌ DATABASE_URL not found in environment variables!")
    sys.exit(1)

print(f"🔗 Connecting to database...")
engine = create_engine(DATABASE_URL)

# SQL statements to alter columns
migrations = [
    # Accounts table
    "ALTER TABLE accounts ALTER COLUMN balance TYPE NUMERIC(10, 2) USING balance::NUMERIC(10, 2);",
    
    # Transactions table
    "ALTER TABLE transactions ALTER COLUMN amount TYPE NUMERIC(10, 2) USING amount::NUMERIC(10, 2);",
    "ALTER TABLE transactions ALTER COLUMN balance_after TYPE NUMERIC(10, 2) USING balance_after::NUMERIC(10, 2);",
    
    # Loans table
    "ALTER TABLE loans ALTER COLUMN principal TYPE NUMERIC(10, 2) USING principal::NUMERIC(10, 2);",
    "ALTER TABLE loans ALTER COLUMN interest_rate TYPE NUMERIC(5, 2) USING interest_rate::NUMERIC(5, 2);",
    "ALTER TABLE loans ALTER COLUMN monthly_repayment TYPE NUMERIC(10, 2) USING monthly_repayment::NUMERIC(10, 2);",
    "ALTER TABLE loans ALTER COLUMN total_repayable TYPE NUMERIC(10, 2) USING total_repayable::NUMERIC(10, 2);",
    "ALTER TABLE loans ALTER COLUMN amount_repaid TYPE NUMERIC(10, 2) USING amount_repaid::NUMERIC(10, 2);",
    
    # Loan Payments table
    "ALTER TABLE loan_payments ALTER COLUMN amount TYPE NUMERIC(10, 2) USING amount::NUMERIC(10, 2);",
    
    # Withdrawal Requests table
    "ALTER TABLE withdrawal_requests ALTER COLUMN amount TYPE NUMERIC(10, 2) USING amount::NUMERIC(10, 2);",
]

def run_migration():
    """Execute the migration"""
    print("🚀 Starting migration: Float → Numeric(10, 2)\n")
    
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
            print(f"   All monetary columns converted to NUMERIC(10, 2)")
            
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
        data_type,
        numeric_precision,
        numeric_scale
    FROM information_schema.columns
    WHERE table_name IN ('accounts', 'transactions', 'loans', 'loan_payments', 'withdrawal_requests')
    AND column_name IN ('balance', 'amount', 'balance_after', 'principal', 'interest_rate', 
                        'monthly_repayment', 'total_repayable', 'amount_repaid')
    ORDER BY table_name, column_name;
    """
    
    with engine.connect() as conn:
        result = conn.execute(text(verification_query))
        rows = result.fetchall()
        
        print("\n📊 Column Types After Migration:")
        print("-" * 80)
        print(f"{'Table':<25} {'Column':<20} {'Type':<15} {'Precision':<12} {'Scale':<8}")
        print("-" * 80)
        
        all_numeric = True
        for row in rows:
            table, column, dtype, precision, scale = row
            print(f"{table:<25} {column:<20} {dtype:<15} {precision or 'N/A':<12} {scale or 'N/A':<8}")
            
            if dtype != 'numeric':
                all_numeric = False
        
        print("-" * 80)
        
        if all_numeric:
            print("\n✅ All monetary columns successfully converted to NUMERIC!")
        else:
            print("\n⚠️  Some columns are not NUMERIC. Please check manually.")

if __name__ == "__main__":
    print("=" * 80)
    print("  COOP APP - Database Migration: Float → Numeric(10, 2)")
    print("=" * 80)
    
    response = input("\n⚠️  This will modify your database schema. Continue? (yes/no): ")
    
    if response.lower() in ['yes', 'y']:
        run_migration()
        verify_migration()
        print("\n🎉 Migration complete! You can now use precise decimal calculations.")
    else:
        print("\n❌ Migration cancelled.")

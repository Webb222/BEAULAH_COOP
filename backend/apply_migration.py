"""
Apply database migrations manually
Run this script to add new columns to the database
"""
import os
import sys
from pathlib import Path

# Add backend directory to path
backend_dir = Path(__file__).parent
sys.path.insert(0, str(backend_dir))

from database import engine
from sqlalchemy import text

def apply_migration():
    """Apply the migration to add phone_number and guarantor fields"""
    
    migration_sql = """
    -- Add phone_number column to users table
    ALTER TABLE users 
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR;

    -- Add phone_number, guarantor_name, and guarantor_phone columns to loans table
    ALTER TABLE loans 
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR;

    ALTER TABLE loans 
    ADD COLUMN IF NOT EXISTS guarantor_name VARCHAR;

    ALTER TABLE loans 
    ADD COLUMN IF NOT EXISTS guarantor_phone VARCHAR;
    """
    
    print("🔄 Applying migration: Add phone_number and guarantor fields...")
    
    try:
        with engine.connect() as conn:
            # Execute each ALTER TABLE statement
            statements = [s.strip() for s in migration_sql.split(';') if s.strip()]
            
            for statement in statements:
                if statement:
                    print(f"   Executing: {statement[:50]}...")
                    conn.execute(text(statement))
            
            conn.commit()
            print("✅ Migration applied successfully!")
            
            # Verify columns were added
            print("\n🔍 Verifying columns...")
            
            # Check users table
            result = conn.execute(text("""
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'users' AND column_name = 'phone_number'
            """))
            users_col = result.fetchone()
            if users_col:
                print(f"   ✅ users.phone_number: {users_col[1]}")
            else:
                print("   ❌ users.phone_number: NOT FOUND")
            
            # Check loans table
            result = conn.execute(text("""
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'loans' 
                AND column_name IN ('phone_number', 'guarantor_name', 'guarantor_phone')
                ORDER BY column_name
            """))
            loans_cols = result.fetchall()
            if loans_cols:
                for col in loans_cols:
                    print(f"   ✅ loans.{col[0]}: {col[1]}")
            else:
                print("   ❌ loans columns: NOT FOUND")
                
    except Exception as e:
        print(f"❌ Migration failed: {e}")
        sys.exit(1)

if __name__ == "__main__":
    apply_migration()

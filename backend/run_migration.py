"""
Run database migration to add DVA support
"""
import psycopg2
from dotenv import load_dotenv
import os

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

# SQL migration script
MIGRATION_SQL = """
-- Add DVA fields to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS dva_account_number VARCHAR,
ADD COLUMN IF NOT EXISTS dva_bank_name VARCHAR,
ADD COLUMN IF NOT EXISTS dva_account_name VARCHAR,
ADD COLUMN IF NOT EXISTS dva_customer_id VARCHAR,
ADD COLUMN IF NOT EXISTS dva_created_at TIMESTAMP WITH TIME ZONE;

-- Create pending_payments table
CREATE TABLE IF NOT EXISTS pending_payments (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reference VARCHAR NOT NULL UNIQUE,
    module VARCHAR NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR NOT NULL DEFAULT 'pending',
    payment_method VARCHAR DEFAULT 'dva',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_pending_payments_user_id ON pending_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_pending_payments_reference ON pending_payments(reference);
CREATE INDEX IF NOT EXISTS idx_pending_payments_status ON pending_payments(status);
CREATE INDEX IF NOT EXISTS idx_users_dva_account_number ON users(dva_account_number);
"""

def run_migration():
    print("🔄 Connecting to database...")
    
    try:
        conn = psycopg2.connect(DATABASE_URL)
        cursor = conn.cursor()
        
        print("🔄 Running migration...")
        cursor.execute(MIGRATION_SQL)
        conn.commit()
        
        print("✅ Migration completed successfully!")
        
        # Verify tables
        cursor.execute("""
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'users' AND column_name LIKE 'dva%'
        """)
        
        dva_columns = cursor.fetchall()
        print(f"✅ DVA columns added: {[col[0] for col in dva_columns]}")
        
        cursor.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = 'pending_payments'
            )
        """)
        
        table_exists = cursor.fetchone()[0]
        if table_exists:
            print("✅ pending_payments table created")
        
        cursor.close()
        conn.close()
        
        print("\n🎉 Database migration complete! You can now start the backend.")
        
    except Exception as e:
        print(f"❌ Migration failed: {str(e)}")
        raise

if __name__ == "__main__":
    run_migration()

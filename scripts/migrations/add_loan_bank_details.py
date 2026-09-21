"""
Add bank account fields to loans table.
Run this once to migrate existing database.
"""
import sqlite3

def add_loan_bank_columns():
    conn = sqlite3.connect('backend/coop.db')
    cursor = conn.cursor()
    
    # Check if columns already exist
    cursor.execute("PRAGMA table_info(loans)")
    columns = [column[1] for column in cursor.fetchall()]
    
    if 'bank_name' not in columns:
        print("Adding bank_name column...")
        cursor.execute("ALTER TABLE loans ADD COLUMN bank_name TEXT")
    else:
        print("bank_name column already exists")
    
    if 'account_number' not in columns:
        print("Adding account_number column...")
        cursor.execute("ALTER TABLE loans ADD COLUMN account_number TEXT")
    else:
        print("account_number column already exists")
    
    if 'account_name' not in columns:
        print("Adding account_name column...")
        cursor.execute("ALTER TABLE loans ADD COLUMN account_name TEXT")
    else:
        print("account_name column already exists")
    
    conn.commit()
    conn.close()
    print("✅ Migration completed successfully!")

if __name__ == "__main__":
    add_loan_bank_columns()

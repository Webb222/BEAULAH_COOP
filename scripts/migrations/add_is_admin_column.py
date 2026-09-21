"""
Add is_admin column to existing users table.
This is a one-time migration script.
"""
import sys
import os
import sqlite3

# Change to backend directory
os.chdir('backend')

# Connect to the database
conn = sqlite3.connect('coop.db')
cursor = conn.cursor()

try:
    # Check if column already exists
    cursor.execute("PRAGMA table_info(users)")
    columns = [col[1] for col in cursor.fetchall()]
    
    if 'is_admin' in columns:
        print("✓ Column 'is_admin' already exists in users table")
    else:
        # Add the column with default value False
        cursor.execute("ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT 0 NOT NULL")
        conn.commit()
        print("✓ Column 'is_admin' added successfully to users table")
    
    # Show current users
    cursor.execute("SELECT id, full_name, email, member_id, is_admin FROM users")
    users = cursor.fetchall()
    
    print("\nCurrent users:")
    print("-" * 80)
    for user in users:
        admin_status = "ADMIN" if user[4] else "MEMBER"
        print(f"ID: {user[0]} | {user[1]} ({user[2]}) | Member ID: {user[3]} | {admin_status}")
    print("-" * 80)
    
except Exception as e:
    print(f"Error: {e}")
    conn.rollback()
finally:
    conn.close()

print("\nDone! You can now run 'python create_admin.py' to create an admin user.")

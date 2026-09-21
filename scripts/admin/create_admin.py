"""
Create an admin user for the cooperative system.
Run this script to create the first admin account.
"""
import sys
import os

# Change to backend directory to use correct database
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal
from models import User
import security

def create_admin():
    db = SessionLocal()
    
    try:
        # Check if admin already exists
        admin = db.query(User).filter(User.email == "admin@beulahcoop.com").first()
        
        if admin:
            print("Admin user already exists!")
            print(f"Email: admin@beulahcoop.com")
            print(f"Member ID: {admin.member_id}")
            return
        
        # Create new admin user
        admin_user = User(
            full_name="Admin",
            email="admin@beulahcoop.com",
            member_id="ADMIN-001",
            hashed_pw=security.hash_password("admin123"),
            is_admin=True
        )
        
        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)
        
        print("\n✅ Admin user created successfully!")
        print("=" * 50)
        print(f"Email: admin@beulahcoop.com")
        print(f"Password: admin123")
        print(f"Member ID: ADMIN-001")
        print("=" * 50)
        print("\n⚠️  Please change the password after first login!")
        print(f"\nLogin at: http://localhost:8000/pages/admin-login.html")
        
    except Exception as e:
        print(f"Error creating admin: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    create_admin()

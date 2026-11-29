"""Create admin user directly in database with proper password hash"""
import sys
sys.path.insert(0, '.')

from database import SessionLocal
import models
import security

db = SessionLocal()

try:
    # Check if admin exists
    admin = db.query(models.User).filter(models.User.email == "admin@admin.com").first()
    
    if admin:
        print("Admin user already exists. Resetting password...")
        admin.hashed_pw = security.hash_password("admin123")
        db.commit()
        print("✅ Admin password reset to: admin123")
    else:
        print("Creating new admin user...")
        admin = models.User(
            full_name="Admin Operator",
            email="admin@admin.com",
            member_id=None,  # Admins don't have member IDs
            hashed_pw=security.hash_password("admin123"),
            is_admin=True
        )
        db.add(admin)
        db.commit()
        print("✅ Admin user created!")
    
    print(f"\nAdmin Login Credentials:")
    print(f"  Email: admin@admin.com")
    print(f"  Password: admin123")
    print(f"  URL: http://127.0.0.1:5000/pages/admin-login.html")
    
finally:
    db.close()

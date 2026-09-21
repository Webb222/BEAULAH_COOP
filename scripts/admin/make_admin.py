"""
Make a user an admin
"""
import sys
import os

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

from dotenv import load_dotenv
load_dotenv()

from database import SessionLocal
import models

def make_admin(email):
    """Set a user as admin"""
    db = SessionLocal()
    
    try:
        user = db.query(models.User).filter(models.User.email == email).first()
        
        if not user:
            print(f"❌ User with email '{email}' not found!")
            print("\n📋 Available users:")
            all_users = db.query(models.User).all()
            for u in all_users:
                admin_status = "✅ Admin" if u.is_admin else "👤 Member"
                print(f"   • {u.email:<30} {admin_status}")
            return
        
        if user.is_admin:
            print(f"✅ {user.full_name} ({email}) is already an admin!")
        else:
            user.is_admin = True
            db.commit()
            print(f"✅ SUCCESS! {user.full_name} ({email}) is now an admin!")
            print(f"   Member ID: {user.member_id}")
            print(f"\n🔄 Please logout and login again to get new admin token.")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python make_admin.py <email>")
        print("Example: python make_admin.py user@example.com")
        print("\n📋 Listing all users:")
        
        db = SessionLocal()
        all_users = db.query(models.User).all()
        for u in all_users:
            admin_status = "✅ Admin" if u.is_admin else "👤 Member"
            print(f"   • {u.email:<30} {admin_status}")
        db.close()
    else:
        email = sys.argv[1]
        make_admin(email)

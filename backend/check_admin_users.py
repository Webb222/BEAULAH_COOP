"""
Check all admin users in the system.
This helps identify who has admin access.
"""
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from database import DATABASE_URL
import models

def check_admin_users():
    """Check all users with admin privileges."""
    engine = create_engine(DATABASE_URL)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()
    
    try:
        print("\n" + "="*80)
        print("🔐 ADMIN USERS AUDIT")
        print("="*80)
        
        # Get all admin users
        admins = db.query(models.User).filter(
            models.User.is_admin == True
        ).order_by(models.User.created_at).all()
        
        if not admins:
            print("\n⚠️  No admin users found in the system!")
            return
        
        print(f"\nTotal admin users: {len(admins)}\n")
        
        for idx, admin in enumerate(admins, 1):
            print(f"Admin #{idx}")
            print(f"  ID:         {admin.id}")
            print(f"  Name:       {admin.full_name}")
            print(f"  Email:      {admin.email}")
            print(f"  Member ID:  {admin.member_id}")
            print(f"  Society:    {admin.society or 'Not set'}")
            print(f"  Phone:      {admin.phone_number or 'Not set'}")
            print(f"  Created:    {admin.created_at}")
            print()
        
        # Get total non-admin users for context
        total_members = db.query(models.User).filter(
            models.User.is_admin == False
        ).count()
        
        print("="*80)
        print(f"📊 Summary:")
        print(f"  • Admin users:  {len(admins)}")
        print(f"  • Member users: {total_members}")
        print(f"  • Total users:  {len(admins) + total_members}")
        print("="*80)
        
        if len(admins) > 1:
            print("\n⚠️  SECURITY NOTE:")
            print("   Multiple admin accounts exist. Any of them could have created")
            print("   the Nov 19 transactions. Consider:")
            print("   1. Review if all admins should have access")
            print("   2. Implement admin action logging (who created what)")
            print("   3. Add 'created_by' field to Transaction model")
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    check_admin_users()

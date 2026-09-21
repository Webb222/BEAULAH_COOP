"""
Debug script to test admin authentication flow.
This will simulate the exact flow that happens when you login and access admin endpoints.
"""
import sys
import os

# Change to backend directory
os.chdir('backend')
sys.path.insert(0, '.')

from dotenv import load_dotenv
load_dotenv()

from database import SessionLocal
import models
import security

def test_admin_flow():
    db = SessionLocal()
    
    print("\n" + "="*70)
    print("🔍 ADMIN AUTHENTICATION DEBUG")
    print("="*70)
    
    try:
        # 1. Find admin user
        admin_email = "admin@beulahcoop.com"
        admin = db.query(models.User).filter(models.User.email == admin_email).first()
        
        if not admin:
            print(f"\n❌ Admin user '{admin_email}' not found in database!")
            return
        
        print(f"\n✅ Admin user found:")
        print(f"   • ID: {admin.id}")
        print(f"   • Email: {admin.email}")
        print(f"   • Name: {admin.full_name}")
        print(f"   • Member ID: {admin.member_id}")
        print(f"   • is_admin: {admin.is_admin}")
        
        # 2. Create token (simulate login)
        token = security.create_access_token(admin.id)
        print(f"\n✅ Token created:")
        print(f"   {token[:50]}...")
        
        # 3. Decode token
        user_id = security.decode_token(token)
        print(f"\n✅ Token decoded:")
        print(f"   • User ID from token: {user_id}")
        
        # 4. Get user from database (simulate get_current_user)
        user_from_token = db.get(models.User, user_id)
        if not user_from_token:
            print(f"\n❌ User ID {user_id} not found in database!")
            return
        
        print(f"\n✅ User fetched from database:")
        print(f"   • ID: {user_from_token.id}")
        print(f"   • Email: {user_from_token.email}")
        print(f"   • is_admin: {user_from_token.is_admin}")
        
        # 5. Check admin status (simulate get_current_admin)
        if not user_from_token.is_admin:
            print(f"\n❌ PROBLEM FOUND: User is not an admin!")
            print(f"   This is why you're getting 403 Forbidden")
            return
        
        print(f"\n✅ Admin check passed!")
        print(f"\n" + "="*70)
        print("🎉 AUTHENTICATION FLOW IS WORKING CORRECTLY")
        print("="*70)
        
        print(f"\n💡 If you're still getting 403:")
        print(f"   1. Make sure you're using admin-login endpoint (not regular login)")
        print(f"   2. Clear browser localStorage and login again")
        print(f"   3. Check browser console for the token being sent")
        
        # 6. Test with another user to show difference
        print(f"\n" + "-"*70)
        print("📊 Comparing with regular user:")
        print("-"*70)
        
        regular_user = db.query(models.User).filter(models.User.email != admin_email).first()
        if regular_user:
            print(f"\n   Regular user: {regular_user.email}")
            print(f"   • is_admin: {regular_user.is_admin}")
            print(f"   • Would get 403: {'YES ❌' if not regular_user.is_admin else 'NO ✅'}")
        
    except Exception as e:
        print(f"\n❌ Error during test: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    test_admin_flow()

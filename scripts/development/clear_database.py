"""
Clear all data from the database (CAREFUL - THIS IS DESTRUCTIVE!)
Use this for testing to start with a fresh database.
"""
import sys
import os

# Change to backend directory
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal
from sqlalchemy import text

def clear_database():
    print("\n" + "="*70)
    print("⚠️  WARNING: DATABASE CLEAR OPERATION")
    print("="*70)
    print("\nThis will DELETE ALL DATA from the database:")
    print("  - All users (except admin)")
    print("  - All transactions")
    print("  - All accounts")
    print("  - All loans")
    print("  - All loan payments")
    print("  - All withdrawal requests")
    print("\n" + "="*70)
    
    # Safety confirmation
    confirm = input("\n❓ Are you ABSOLUTELY SURE? Type 'YES DELETE ALL' to confirm: ")
    
    if confirm != "YES DELETE ALL":
        print("\n❌ Operation cancelled. No data was deleted.")
        return
    
    db = SessionLocal()
    
    try:
        print("\n🗑️  Deleting data...")
        
        # Delete in order (respecting foreign keys)
        print("   • Deleting loan payments...")
        db.execute(text("DELETE FROM loan_payments"))
        
        print("   • Deleting loans...")
        db.execute(text("DELETE FROM loans"))
        
        print("   • Deleting withdrawal requests...")
        db.execute(text("DELETE FROM withdrawal_requests"))
        
        print("   • Deleting transactions...")
        db.execute(text("DELETE FROM transactions"))
        
        print("   • Deleting accounts...")
        db.execute(text("DELETE FROM accounts"))
        
        print("   • Deleting users (except admin)...")
        db.execute(text("DELETE FROM users WHERE is_admin = FALSE"))
        
        db.commit()
        
        print("\n✅ Database cleared successfully!")
        
        # Show what remains
        print("\n📊 Remaining data:")
        admin_count = db.execute(text("SELECT COUNT(*) FROM users WHERE is_admin = TRUE")).scalar()
        print(f"   • Admin users: {admin_count}")
        
        print("\n" + "="*70)
        print("✅ OPERATION COMPLETE")
        print("="*70)
        print("\n📝 You can now:")
        print("   1. Register new users at /pages/register.html")
        print("   2. Login with admin account to test features")
        print("   3. Fresh start for testing!")
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        db.rollback()
        print("\n⚠️  Some data may have been deleted. Check the database.")
    
    finally:
        db.close()

if __name__ == "__main__":
    clear_database()

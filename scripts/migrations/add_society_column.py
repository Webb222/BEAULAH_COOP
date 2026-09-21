"""
Add society/group column to users table
"""
import sys
import os

# Change to backend directory first
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal, engine
from sqlalchemy import text

def add_society_column():
    print("\n" + "="*70)
    print("🏛️  ADDING SOCIETY/GROUP COLUMN TO USERS TABLE")
    print("="*70)
    
    db = SessionLocal()
    
    try:
        # Check if column already exists
        result = db.execute(text("""
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name='users' AND column_name='society'
        """))
        
        if result.fetchone():
            print("\n✅ Society column already exists!")
            return
        
        # Add society column
        print("\n📝 Adding 'society' column to users table...")
        db.execute(text("ALTER TABLE users ADD COLUMN society VARCHAR(200)"))
        db.commit()
        
        print("✅ Society column added successfully!")
        
        # Update existing users with a default society
        print("\n📝 Setting default society for existing users...")
        db.execute(text("UPDATE users SET society = 'Unassigned' WHERE society IS NULL"))
        db.commit()
        
        print("✅ Existing users updated with default society!")
        
        print("\n" + "="*70)
        print("🎉 MIGRATION COMPLETE!")
        print("="*70)
        print("\n📋 Next steps:")
        print("   1. Users can now select their society during registration")
        print("   2. Admin can see member's society in transactions")
        print("   3. Existing users have 'Unassigned' society (can be updated)")
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        db.rollback()
        
        # Try SQLite syntax if PostgreSQL fails
        print("\n🔄 Trying SQLite syntax...")
        try:
            db.execute(text("ALTER TABLE users ADD COLUMN society TEXT"))
            db.commit()
            print("✅ Society column added successfully (SQLite)!")
            
            db.execute(text("UPDATE users SET society = 'Unassigned' WHERE society IS NULL OR society = ''"))
            db.commit()
            print("✅ Existing users updated!")
            
        except Exception as e2:
            print(f"❌ Failed with both PostgreSQL and SQLite syntax: {e2}")
            db.rollback()
    
    finally:
        db.close()

if __name__ == "__main__":
    add_society_column()

"""
List all users with their Member IDs and societies from the database
"""
import sys
from pathlib import Path
from dotenv import load_dotenv
import os

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import models

def load_database_url():
    """Load DATABASE_URL from .env file in parent directory."""
    env_path = Path(__file__).parent.parent / '.env'
    print(f"🔍 Loading DATABASE_URL from: {env_path}")
    
    if not env_path.exists():
        print(f"❌ .env file not found at {env_path}")
        sys.exit(1)
    
    load_dotenv(env_path)
    database_url = os.getenv('DATABASE_URL')
    
    if not database_url:
        print("❌ DATABASE_URL not found in .env file")
        sys.exit(1)
    
    return database_url

def main():
    database_url = load_database_url()
    
    print("🗄️  Connecting to database...")
    
    # Create engine
    engine = create_engine(database_url, echo=False)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()
    
    try:
        # Get all users
        users = db.query(models.User).order_by(models.User.society, models.User.member_id).all()
        
        print("\n" + "="*100)
        print("📋 ALL USERS - MEMBER IDs AND SOCIETIES")
        print("="*100)
        print(f"\n{'ID':<5} {'Full Name':<30} {'Member ID':<20} {'Society':<40} {'Admin':<8}")
        print("-"*100)
        
        for user in users:
            is_admin = "✅ Yes" if user.is_admin else "No"
            member_id = user.member_id or "N/A"
            society = user.society or "N/A"
            
            print(f"{user.id:<5} {user.full_name[:29]:<30} {member_id:<20} {society[:39]:<40} {is_admin:<8}")
        
        print("-"*100)
        print(f"\n📊 Total Users: {len(users)}")
        
        # Count by society
        print("\n" + "="*100)
        print("📊 USERS BY SOCIETY")
        print("="*100)
        
        society_counts = {}
        for user in users:
            society = user.society or "No Society"
            society_counts[society] = society_counts.get(society, 0) + 1
        
        for society, count in sorted(society_counts.items(), key=lambda x: x[1], reverse=True):
            print(f"{society:<50} {count:>3} members")
        
        print("="*100)
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    
    finally:
        db.close()
        engine.dispose()

if __name__ == "__main__":
    main()

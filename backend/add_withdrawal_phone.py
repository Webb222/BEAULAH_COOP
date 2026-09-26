"""
Add phone_number column to withdrawal_requests table
"""
import os
import sys
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent))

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
    
    # Mask password in output
    masked_url = database_url
    if '@' in database_url and ':' in database_url:
        parts = database_url.split('@')
        if ':' in parts[0]:
            user_pass = parts[0].split(':')
            if len(user_pass) > 1:
                masked_url = f"{user_pass[0]}:***...@{parts[1]}"
    
    print(f"🔍 DATABASE_URL: {masked_url}")
    return database_url

def main():
    database_url = load_database_url()
    
    print("🗄️  Using PostgreSQL database (Supabase) - OPTIMIZED POOL")
    print(f"🔍 Using DATABASE_URL: {database_url[:50]}...")
    
    # Create engine
    engine = create_engine(
        database_url,
        pool_size=5,
        max_overflow=10,
        pool_pre_ping=True,
        pool_recycle=3600,
        echo=False
    )
    
    try:
        with engine.connect() as conn:
            # Check if column already exists
            check_query = text("""
                SELECT column_name 
                FROM information_schema.columns 
                WHERE table_name = 'withdrawal_requests' 
                AND column_name = 'phone_number'
            """)
            
            result = conn.execute(check_query)
            if result.fetchone():
                print("✅ Column 'phone_number' already exists in withdrawal_requests table")
                return
            
            # Add phone_number column to withdrawal_requests table
            print("\n📝 Adding phone_number column to withdrawal_requests table...")
            
            alter_query = text("""
                ALTER TABLE withdrawal_requests 
                ADD COLUMN phone_number VARCHAR
            """)
            
            conn.execute(alter_query)
            conn.commit()
            
            print("✅ Successfully added phone_number column to withdrawal_requests table")
            
            # Verify the column was added
            verify_query = text("""
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'withdrawal_requests' 
                AND column_name = 'phone_number'
            """)
            
            result = conn.execute(verify_query)
            row = result.fetchone()
            
            if row:
                print(f"✅ Verified: phone_number column added with type {row[1]}")
            else:
                print("⚠️  Warning: Could not verify column was added")
    
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    
    finally:
        engine.dispose()
        print("\n✅ Migration complete!")

if __name__ == "__main__":
    main()

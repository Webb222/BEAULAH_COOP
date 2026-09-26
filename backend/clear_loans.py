"""
Clear all loans from the database
"""
import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Load environment variables
env_path = os.path.join(os.path.dirname(__file__), '..', '.env')
load_dotenv(env_path)

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    print("❌ DATABASE_URL not found in .env file")
    exit(1)

print(f"🔍 Using DATABASE_URL: {DATABASE_URL[:50]}...")

# Create engine
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
db = SessionLocal()

try:
    print("\n🗑️  Clearing all loans and loan payments...")
    
    # Delete all loan payments first (foreign key constraint)
    result = db.execute(text("DELETE FROM loan_payments"))
    payments_deleted = result.rowcount
    print(f"   ✅ Deleted {payments_deleted} loan payment records")
    
    # Delete all loans
    result = db.execute(text("DELETE FROM loans"))
    loans_deleted = result.rowcount
    print(f"   ✅ Deleted {loans_deleted} loan records")
    
    # Commit the changes
    db.commit()
    print("\n✅ All loans cleared successfully!")
    
except Exception as e:
    db.rollback()
    print(f"\n❌ Error clearing loans: {e}")
    
finally:
    db.close()

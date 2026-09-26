"""
Check all pending loan applications in the database
"""
import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import models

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
    # Get all pending loans
    pending_loans = db.query(models.Loan).filter(
        models.Loan.status == models.LoanStatus.pending
    ).all()
    
    print(f"\n📊 Pending Loan Applications: {len(pending_loans)}\n")
    
    if len(pending_loans) == 0:
        print("✅ No pending loan applications in the database!")
    else:
        print(f"{'ID':<6} {'Member':<25} {'Member ID':<12} {'Amount':<15} {'Purpose':<30}")
        print("-" * 95)
        
        for loan in pending_loans:
            user = loan.user
            amount_str = f"₦{loan.principal:,.2f}"
            print(f"{loan.id:<6} {user.full_name:<25} {user.member_id:<12} {amount_str:<15} {loan.purpose[:30]:<30}")
    
    print("\n" + "=" * 95)
    
except Exception as e:
    print(f"\n❌ Error: {e}")
    import traceback
    traceback.print_exc()
    
finally:
    db.close()

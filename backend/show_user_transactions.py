"""
Show all transactions for a specific user in chronological order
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
    # Find user by member_id
    member_id = "MEM-103"
    user = db.query(models.User).filter(models.User.member_id == member_id).first()
    
    if not user:
        print(f"❌ User with member_id {member_id} not found")
        exit(1)
    
    print(f"\n👤 User: {user.full_name} ({user.member_id})")
    print(f"📧 Email: {user.email}")
    print("=" * 120)
    
    # Get ALL transactions for this user, sorted by date (oldest first)
    transactions = db.query(models.Transaction).filter(
        models.Transaction.user_id == user.id
    ).order_by(models.Transaction.created_at.asc()).all()
    
    print(f"\n📊 Total Transactions: {len(transactions)}\n")
    
    # Print header
    print(f"{'ID':<6} {'Date':<20} {'Module':<10} {'Type':<8} {'Amount':<12} {'Balance After':<15} {'Description':<40}")
    print("-" * 120)
    
    # Track running balances for verification
    balances = {'shares': 0, 'loans': 0, 'savings': 0, 'deposits': 0}
    
    for tx in transactions:
        date_str = tx.created_at.strftime('%Y-%m-%d %H:%M')
        amount_str = f"₦{tx.amount:,.2f}"
        balance_str = f"₦{tx.balance_after:,.2f}"
        
        # Calculate expected balance
        if tx.tx_type == models.TxType.credit:
            balances[tx.module.value] += tx.amount
        else:
            balances[tx.module.value] -= tx.amount
        
        expected_balance = balances[tx.module.value]
        
        # Check if balance_after matches expected
        match = "✅" if abs(tx.balance_after - expected_balance) < 0.01 else "❌"
        
        print(f"{tx.id:<6} {date_str:<20} {tx.module.value:<10} {tx.tx_type.value:<8} {amount_str:<12} {balance_str:<15} {tx.description[:40]:<40} {match}")
    
    print("\n" + "=" * 120)
    print("\n📈 Final Calculated Balances:")
    for module, balance in balances.items():
        print(f"   {module.capitalize()}: ₦{balance:,.2f}")
    
    # Get account balances from database
    print("\n💾 Database Account Balances:")
    accounts = db.query(models.Account).filter(models.Account.user_id == user.id).all()
    for acc in accounts:
        match = "✅" if abs(acc.balance - balances[acc.module.value]) < 0.01 else "❌"
        print(f"   {acc.module.value.capitalize()}: ₦{acc.balance:,.2f} {match}")
    
except Exception as e:
    print(f"\n❌ Error: {e}")
    import traceback
    traceback.print_exc()
    
finally:
    db.close()

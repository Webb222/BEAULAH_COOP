"""
Recalculate all balance_after values in transactions table
This ensures all historical balances are correct
"""
import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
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
    print("\n🔄 Recalculating balance_after for all transactions...")
    
    # Get all users
    users = db.query(models.User).all()
    
    total_fixed = 0
    
    for user in users:
        print(f"\n👤 Processing {user.full_name} ({user.member_id})...")
        
        # For each module
        for module in ['shares', 'loans', 'savings', 'deposits']:
            module_enum = models.ModuleType(module)
            
            # Get all transactions for this user and module, sorted by date (oldest first)
            transactions = db.query(models.Transaction).filter(
                models.Transaction.user_id == user.id,
                models.Transaction.module == module_enum
            ).order_by(models.Transaction.created_at.asc()).all()
            
            if not transactions:
                continue
            
            # Recalculate cumulative balance
            running_balance = 0.0
            
            for tx in transactions:
                # Apply transaction
                if tx.tx_type == models.TxType.credit:
                    running_balance += tx.amount
                else:  # debit
                    running_balance -= tx.amount
                
                running_balance = round(running_balance, 2)
                
                # Update if different
                if tx.balance_after != running_balance:
                    print(f"   Fixing {module} tx #{tx.id}: {tx.balance_after} → {running_balance}")
                    tx.balance_after = running_balance
                    total_fixed += 1
            
            # Update Account balance to match last transaction
            account = db.query(models.Account).filter(
                models.Account.user_id == user.id,
                models.Account.module == module_enum
            ).first()
            
            if account and running_balance != account.balance:
                print(f"   Fixing {module} account balance: {account.balance} → {running_balance}")
                account.balance = running_balance
    
    # Commit all changes
    db.commit()
    print(f"\n✅ Fixed {total_fixed} balance_after values!")
    print("✅ All account balances synchronized!")
    
except Exception as e:
    db.rollback()
    print(f"\n❌ Error: {e}")
    
finally:
    db.close()

"""
Fix corrupted account balances by recalculating from transaction history
"""
import sys
sys.path.insert(0, 'backend')

from database import SessionLocal
import models

db = SessionLocal()

print("\n" + "="*80)
print("ACCOUNT BALANCE REPAIR TOOL")
print("="*80)

# Get all users
users = db.query(models.User).all()

print(f"\nFound {len(users)} users. Checking balances...\n")

for user in users:
    print(f"{'='*80}")
    print(f"User: {user.full_name} (ID: {user.id}, Member ID: {user.member_id})")
    print(f"{'='*80}")
    
    # Get all accounts for this user
    accounts = db.query(models.Account).filter(
        models.Account.user_id == user.id
    ).all()
    
    for account in accounts:
        module = account.module.value
        current_balance = float(account.balance)
        
        # Get the most recent transaction for this module
        latest_tx = db.query(models.Transaction).filter(
            models.Transaction.user_id == user.id,
            models.Transaction.module == account.module
        ).order_by(models.Transaction.created_at.desc()).first()
        
        if latest_tx:
            correct_balance = float(latest_tx.balance_after)
            
            if abs(current_balance - correct_balance) > 0.01:
                print(f"  ⚠️  {module.upper()}: Account balance MISMATCH!")
                print(f"      Current: ₦{current_balance:,.2f}")
                print(f"      Should be: ₦{correct_balance:,.2f}")
                print(f"      (from transaction ID {latest_tx.id} on {latest_tx.created_at})")
                
                # Fix it
                account.balance = correct_balance
                print(f"      ✅ FIXED!")
            else:
                print(f"  ✓ {module.upper()}: ₦{current_balance:,.2f} (correct)")
        else:
            print(f"  ℹ️  {module.upper()}: No transactions yet (balance: ₦{current_balance:,.2f})")
    
    print()

# Commit all fixes
db.commit()
print("="*80)
print("✅ All account balances have been verified and corrected!")
print("="*80)

db.close()

"""
Check if any webhook was received recently
"""
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from database import DATABASE_URL
import models

def check_recent_activity():
    """Check for recent webhook-related activity."""
    engine = create_engine(DATABASE_URL)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()
    
    try:
        print("\n" + "="*80)
        print("🔍 CHECKING RECENT PAYMENT ACTIVITY")
        print("="*80)
        
        # Check recent transactions with "Ref:" in description (webhook payments)
        print("\n1. Recent webhook payments (last 10):")
        webhook_txns = db.query(models.Transaction).filter(
            models.Transaction.description.like('%Ref:%')
        ).order_by(models.Transaction.created_at.desc()).limit(10).all()
        
        if webhook_txns:
            for txn in webhook_txns:
                print(f"   ✅ ID {txn.id}: {txn.user.full_name} - ₦{txn.amount} - {txn.description}")
                print(f"      Created: {txn.created_at}")
        else:
            print("   ❌ No webhook payments found")
        
        # Check ALL recent transactions (last 5)
        print("\n2. ALL recent transactions (last 5):")
        all_recent = db.query(models.Transaction).order_by(
            models.Transaction.created_at.desc()
        ).limit(5).all()
        
        if all_recent:
            for txn in all_recent:
                print(f"   • ID {txn.id}: {txn.user.full_name} - ₦{txn.amount}")
                print(f"     Module: {txn.module.value}, Type: {txn.tx_type.value}")
                print(f"     Description: {txn.description}")
                print(f"     Created: {txn.created_at}")
                print()
        else:
            print("   ❌ No transactions found")
        
        # Check if user exists who made the payment
        print("\n3. Check if test user exists:")
        # Get the email from the most recent payment attempt
        # You should replace this with the actual email from Paystack
        test_email = input("Enter the email used for payment (or press Enter to skip): ").strip()
        
        if test_email:
            user = db.query(models.User).filter(models.User.email == test_email).first()
            if user:
                print(f"   ✅ User found: {user.full_name} (ID: {user.id})")
                print(f"      Member ID: {user.member_id}")
                
                # Check their shares balance
                shares_account = db.query(models.Account).filter(
                    models.Account.user_id == user.id,
                    models.Account.module == models.ModuleType.shares
                ).first()
                
                if shares_account:
                    print(f"      Shares Balance: ₦{shares_account.balance}")
                else:
                    print(f"      ⚠️ No shares account found")
            else:
                print(f"   ❌ User not found with email: {test_email}")
        
        print("\n" + "="*80)
        print("💡 DIAGNOSIS:")
        print("="*80)
        
        if not webhook_txns:
            print("\n⚠️  NO WEBHOOK PAYMENTS RECEIVED")
            print("\nPossible causes:")
            print("1. Paystack webhook URL not configured correctly")
            print("2. Backend not accessible from Paystack servers")
            print("3. Webhook signature verification failing")
            print("4. PAYSTACK_SECRET_KEY not set or incorrect")
            print("\nCheck backend logs when making a payment to see if webhook is received.")
        else:
            print("\n✅ Webhooks are working (found historical payments)")
            print("   If recent payment didn't work, check:")
            print("   1. Is backend running?")
            print("   2. Check backend console for webhook logs")
            print("   3. Verify user email matches registered email")
        
        print("\n")
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    check_recent_activity()

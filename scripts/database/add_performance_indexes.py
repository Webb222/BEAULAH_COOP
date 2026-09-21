"""
Add database indexes for performance optimization
This will speed up queries significantly for 600+ members
"""
import sys
import os

# Change to backend directory
os.chdir('backend')
sys.path.insert(0, '.')

from database import SessionLocal
from sqlalchemy import text

def add_indexes():
    print("\n" + "="*70)
    print("⚡ PERFORMANCE OPTIMIZATION - ADDING DATABASE INDEXES")
    print("="*70)
    print("\nThis will add indexes to speed up common queries...")
    
    db = SessionLocal()
    
    try:
        indexes_to_add = [
            # Users table
            ("idx_users_email", "CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);"),
            ("idx_users_member_id", "CREATE INDEX IF NOT EXISTS idx_users_member_id ON users(member_id);"),
            ("idx_users_is_admin", "CREATE INDEX IF NOT EXISTS idx_users_is_admin ON users(is_admin);"),
            ("idx_users_society", "CREATE INDEX IF NOT EXISTS idx_users_society ON users(society);"),
            
            # Accounts table
            ("idx_accounts_user_id", "CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);"),
            ("idx_accounts_module", "CREATE INDEX IF NOT EXISTS idx_accounts_module ON accounts(module);"),
            ("idx_accounts_user_module", "CREATE INDEX IF NOT EXISTS idx_accounts_user_module ON accounts(user_id, module);"),
            
            # Transactions table
            ("idx_transactions_user_id", "CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);"),
            ("idx_transactions_module", "CREATE INDEX IF NOT EXISTS idx_transactions_module ON transactions(module);"),
            ("idx_transactions_created_at", "CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at DESC);"),
            ("idx_transactions_user_created", "CREATE INDEX IF NOT EXISTS idx_transactions_user_created ON transactions(user_id, created_at DESC);"),
            
            # Loans table
            ("idx_loans_user_id", "CREATE INDEX IF NOT EXISTS idx_loans_user_id ON loans(user_id);"),
            ("idx_loans_status", "CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);"),
            ("idx_loans_status_user", "CREATE INDEX IF NOT EXISTS idx_loans_status_user ON loans(status, user_id);"),
            
            # Loan payments table (uses paid_at not created_at)
            ("idx_loan_payments_loan_id", "CREATE INDEX IF NOT EXISTS idx_loan_payments_loan_id ON loan_payments(loan_id);"),
            ("idx_loan_payments_paid_at", "CREATE INDEX IF NOT EXISTS idx_loan_payments_paid_at ON loan_payments(paid_at DESC);"),
            
            # Withdrawal requests table
            ("idx_withdrawals_user_id", "CREATE INDEX IF NOT EXISTS idx_withdrawals_user_id ON withdrawal_requests(user_id);"),
            ("idx_withdrawals_status", "CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawal_requests(status);"),
            ("idx_withdrawals_module", "CREATE INDEX IF NOT EXISTS idx_withdrawals_module ON withdrawal_requests(module);"),
            ("idx_withdrawals_status_module", "CREATE INDEX IF NOT EXISTS idx_withdrawals_status_module ON withdrawal_requests(status, module);"),
        ]
        
        print(f"\n📊 Adding {len(indexes_to_add)} indexes...\n")
        
        for idx_name, sql in indexes_to_add:
            try:
                db.execute(text(sql))
                print(f"   ✅ {idx_name}")
            except Exception as e:
                print(f"   ⚠️  {idx_name} - {str(e)[:50]}")
        
        db.commit()
        
        print("\n" + "="*70)
        print("✅ INDEXES ADDED SUCCESSFULLY!")
        print("="*70)
        print("\n🚀 Expected improvements:")
        print("   • Faster member list loading (admin panel)")
        print("   • Faster transaction history queries")
        print("   • Faster loan and withdrawal lookups")
        print("   • Faster dashboard statistics")
        print("   • Better performance with 600+ members")
        print("\n💡 The database should now be significantly faster!")
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        db.rollback()
    
    finally:
        db.close()

if __name__ == "__main__":
    add_indexes()

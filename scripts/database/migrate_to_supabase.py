"""
Data Migration Script: SQLite → Supabase (PostgreSQL)

Run this ONCE after setting up Supabase to migrate existing data.
"""
import sys
import os

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

import models

def migrate_data():
    """Migrate all data from SQLite to PostgreSQL"""
    
    # Source: SQLite
    sqlite_engine = create_engine("sqlite:///./backend/coop.db", connect_args={"check_same_thread": False})
    SQLiteSession = sessionmaker(bind=sqlite_engine)
    sqlite_db = SQLiteSession()
    
    # Destination: PostgreSQL (Supabase)
    pg_url = os.getenv("DATABASE_URL")
    if not pg_url or pg_url.startswith("sqlite"):
        print("❌ ERROR: DATABASE_URL must be set to PostgreSQL connection string in .env")
        print("   Example: DATABASE_URL=postgresql://postgres:password@host:5432/postgres")
        return
    
    pg_engine = create_engine(pg_url, pool_pre_ping=True)
    PostgresSession = sessionmaker(bind=pg_engine)
    pg_db = PostgresSession()
    
    print("🔄 Starting migration from SQLite to Supabase...")
    print(f"   Source: SQLite (coop.db)")
    print(f"   Destination: {pg_url.split('@')[1] if '@' in pg_url else 'Supabase'}")
    print()
    
    # Create all tables in PostgreSQL
    print("📋 Creating tables in Supabase...")
    models.Base.metadata.create_all(bind=pg_engine)
    print("✅ Tables created\n")
    
    # Migrate Users
    print("👥 Migrating users...")
    users = sqlite_db.query(models.User).all()
    for user in users:
        # Check if user already exists
        existing = pg_db.query(models.User).filter(models.User.id == user.id).first()
        if existing:
            print(f"   ⏭️  Skipping {user.full_name} (already exists)")
            continue
        
        new_user = models.User(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            member_id=user.member_id,
            hashed_pw=user.hashed_pw,
            is_admin=user.is_admin,
            created_at=user.created_at
        )
        pg_db.add(new_user)
        print(f"   ✅ Migrated: {user.full_name} ({user.email})")
    
    pg_db.commit()
    print(f"✅ Migrated {len(users)} users\n")
    
    # Migrate Accounts
    print("💰 Migrating accounts...")
    accounts = sqlite_db.query(models.Account).all()
    for account in accounts:
        existing = pg_db.query(models.Account).filter(models.Account.id == account.id).first()
        if existing:
            continue
        
        new_account = models.Account(
            id=account.id,
            user_id=account.user_id,
            module=account.module,
            balance=account.balance
        )
        pg_db.add(new_account)
    
    pg_db.commit()
    print(f"✅ Migrated {len(accounts)} accounts\n")
    
    # Migrate Transactions
    print("📊 Migrating transactions...")
    transactions = sqlite_db.query(models.Transaction).all()
    for tx in transactions:
        existing = pg_db.query(models.Transaction).filter(models.Transaction.id == tx.id).first()
        if existing:
            continue
        
        new_tx = models.Transaction(
            id=tx.id,
            user_id=tx.user_id,
            module=tx.module,
            tx_type=tx.tx_type,
            amount=tx.amount,
            description=tx.description,
            balance_after=tx.balance_after,
            created_at=tx.created_at
        )
        pg_db.add(new_tx)
    
    pg_db.commit()
    print(f"✅ Migrated {len(transactions)} transactions\n")
    
    # Migrate Loans
    print("🏠 Migrating loans...")
    loans = sqlite_db.query(models.Loan).all()
    for loan in loans:
        existing = pg_db.query(models.Loan).filter(models.Loan.id == loan.id).first()
        if existing:
            continue
        
        new_loan = models.Loan(
            id=loan.id,
            user_id=loan.user_id,
            principal=loan.principal,
            interest_rate=loan.interest_rate,
            tenure_months=loan.tenure_months,
            monthly_repayment=loan.monthly_repayment,
            total_repayable=loan.total_repayable,
            amount_repaid=loan.amount_repaid,
            purpose=loan.purpose,
            bank_name=getattr(loan, 'bank_name', None),
            account_number=getattr(loan, 'account_number', None),
            account_name=getattr(loan, 'account_name', None),
            status=loan.status,
            disbursed_at=loan.disbursed_at,
            due_date=loan.due_date
        )
        pg_db.add(new_loan)
    
    pg_db.commit()
    print(f"✅ Migrated {len(loans)} loans\n")
    
    # Migrate Loan Payments
    print("💵 Migrating loan payments...")
    loan_payments = sqlite_db.query(models.LoanPayment).all()
    for payment in loan_payments:
        existing = pg_db.query(models.LoanPayment).filter(models.LoanPayment.id == payment.id).first()
        if existing:
            continue
        
        new_payment = models.LoanPayment(
            id=payment.id,
            loan_id=payment.loan_id,
            user_id=payment.user_id,
            amount=payment.amount,
            note=payment.note,
            paid_at=payment.paid_at
        )
        pg_db.add(new_payment)
    
    pg_db.commit()
    print(f"✅ Migrated {len(loan_payments)} loan payments\n")
    
    # Migrate Withdrawal Requests
    print("🏦 Migrating withdrawal requests...")
    withdrawals = sqlite_db.query(models.WithdrawalRequest).all()
    for withdrawal in withdrawals:
        existing = pg_db.query(models.WithdrawalRequest).filter(models.WithdrawalRequest.id == withdrawal.id).first()
        if existing:
            continue
        
        new_withdrawal = models.WithdrawalRequest(
            id=withdrawal.id,
            user_id=withdrawal.user_id,
            module=withdrawal.module,
            amount=withdrawal.amount,
            bank_name=withdrawal.bank_name,
            account_number=withdrawal.account_number,
            account_name=withdrawal.account_name,
            reason=withdrawal.reason,
            status=withdrawal.status,
            requested_at=withdrawal.requested_at,
            processed_at=withdrawal.processed_at,
            processed_by=withdrawal.processed_by
        )
        pg_db.add(new_withdrawal)
    
    pg_db.commit()
    print(f"✅ Migrated {len(withdrawals)} withdrawal requests\n")
    
    # Close connections
    sqlite_db.close()
    pg_db.close()
    
    print("🎉 Migration complete!")
    print()
    print("📊 Summary:")
    print(f"   - Users: {len(users)}")
    print(f"   - Accounts: {len(accounts)}")
    print(f"   - Transactions: {len(transactions)}")
    print(f"   - Loans: {len(loans)}")
    print(f"   - Loan Payments: {len(loan_payments)}")
    print(f"   - Withdrawal Requests: {len(withdrawals)}")
    print()
    print("✅ You can now start your server with PostgreSQL!")
    print("   Run: cd backend && python main.py")


if __name__ == "__main__":
    try:
        migrate_data()
    except Exception as e:
        print(f"❌ Migration failed: {e}")
        import traceback
        traceback.print_exc()

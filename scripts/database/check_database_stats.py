"""
Database Statistics Report
Shows comprehensive overview of your Coop Union database
"""
import sys
import os
from datetime import datetime

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

from sqlalchemy import func
from dotenv import load_dotenv

load_dotenv()

from database import SessionLocal
import models

def print_header(title):
    """Print a formatted header"""
    print("\n" + "="*70)
    print(f"  {title}")
    print("="*70)

def print_stat(label, value, indent=0):
    """Print a formatted statistic"""
    spaces = "  " * indent
    print(f"{spaces}{label:<40} {value:>20}")

def format_currency(amount):
    """Format amount as Nigerian Naira"""
    return f"₦{amount:,.2f}"

def get_database_stats():
    """Get comprehensive database statistics"""
    db = SessionLocal()
    
    try:
        # ═══════════════════════════════════════════════════════════════════
        # HEADER
        # ═══════════════════════════════════════════════════════════════════
        print("\n")
        print("╔" + "═"*68 + "╗")
        print("║" + " "*15 + "COOP UNION DATABASE STATISTICS" + " "*23 + "║")
        print("║" + " "*20 + datetime.now().strftime("%B %d, %Y  %I:%M %p") + " "*20 + "║")
        print("╚" + "═"*68 + "╝")
        
        # ═══════════════════════════════════════════════════════════════════
        # MEMBERS OVERVIEW
        # ═══════════════════════════════════════════════════════════════════
        print_header("👥 MEMBERS OVERVIEW")
        
        total_members = db.query(models.User).filter(
            models.User.is_admin == False
        ).count()
        
        total_admins = db.query(models.User).filter(
            models.User.is_admin == True
        ).count()
        
        total_users = total_members + total_admins
        
        print_stat("Total Members (non-admin):", total_members)
        print_stat("Total Admins:", total_admins)
        print_stat("Total Users:", total_users)
        
        # List recent members
        if total_members > 0:
            recent_members = db.query(models.User).filter(
                models.User.is_admin == False
            ).order_by(models.User.created_at.desc()).limit(5).all()
            
            print("\n  Recent Members:")
            for member in recent_members:
                created = member.created_at.strftime("%Y-%m-%d")
                print(f"    • {member.full_name:<30} ({member.member_id}) - {created}")
        
        # ═══════════════════════════════════════════════════════════════════
        # FINANCIAL SUMMARY
        # ═══════════════════════════════════════════════════════════════════
        print_header("💰 FINANCIAL SUMMARY")
        
        # Shares
        shares_total = db.query(func.sum(models.Account.balance)).filter(
            models.Account.module == models.ModuleType.shares
        ).scalar() or 0.0
        
        shares_members = db.query(func.count(models.Account.id)).filter(
            models.Account.module == models.ModuleType.shares,
            models.Account.balance > 0
        ).scalar() or 0
        
        print_stat("📈 SHARES - Total Balance:", format_currency(shares_total))
        print_stat("Members with shares:", shares_members, indent=1)
        
        # Loans
        loans_outstanding = db.query(models.Loan).filter(
            models.Loan.status == models.LoanStatus.active
        ).all()
        
        total_loans_outstanding = sum(
            loan.total_repayable - loan.amount_repaid 
            for loan in loans_outstanding
        )
        
        total_loans_disbursed = db.query(func.sum(models.Loan.principal)).filter(
            models.Loan.status.in_([models.LoanStatus.active, models.LoanStatus.completed])
        ).scalar() or 0.0
        
        total_loans_repaid = db.query(func.sum(models.Loan.amount_repaid)).filter(
            models.Loan.status.in_([models.LoanStatus.active, models.LoanStatus.completed])
        ).scalar() or 0.0
        
        active_loans_count = len(loans_outstanding)
        
        print_stat("🏠 LOANS - Outstanding:", format_currency(total_loans_outstanding))
        print_stat("Active loans:", active_loans_count, indent=1)
        print_stat("Total disbursed (all time):", format_currency(total_loans_disbursed), indent=1)
        print_stat("Total repaid (all time):", format_currency(total_loans_repaid), indent=1)
        
        # Savings
        savings_total = db.query(func.sum(models.Account.balance)).filter(
            models.Account.module == models.ModuleType.savings
        ).scalar() or 0.0
        
        savings_members = db.query(func.count(models.Account.id)).filter(
            models.Account.module == models.ModuleType.savings,
            models.Account.balance > 0
        ).scalar() or 0
        
        print_stat("🏦 SAVINGS - Total Balance:", format_currency(savings_total))
        print_stat("Members with savings:", savings_members, indent=1)
        
        # Deposits
        deposits_total = db.query(func.sum(models.Account.balance)).filter(
            models.Account.module == models.ModuleType.deposits
        ).scalar() or 0.0
        
        deposits_members = db.query(func.count(models.Account.id)).filter(
            models.Account.module == models.ModuleType.deposits,
            models.Account.balance > 0
        ).scalar() or 0
        
        print_stat("💵 DEPOSITS - Total Balance:", format_currency(deposits_total))
        print_stat("Members with deposits:", deposits_members, indent=1)
        
        # Total across all modules
        grand_total = shares_total + savings_total + deposits_total
        
        print()
        print_stat("💎 TOTAL FUNDS (All Modules):", format_currency(grand_total))
        
        # ═══════════════════════════════════════════════════════════════════
        # TRANSACTIONS SUMMARY
        # ═══════════════════════════════════════════════════════════════════
        print_header("📊 TRANSACTIONS SUMMARY")
        
        total_transactions = db.query(models.Transaction).count()
        
        # Transactions by type
        credit_transactions = db.query(func.count(models.Transaction.id)).filter(
            models.Transaction.tx_type == models.TxType.credit
        ).scalar() or 0
        
        debit_transactions = db.query(func.count(models.Transaction.id)).filter(
            models.Transaction.tx_type == models.TxType.debit
        ).scalar() or 0
        
        # Total amounts
        total_credits = db.query(func.sum(models.Transaction.amount)).filter(
            models.Transaction.tx_type == models.TxType.credit
        ).scalar() or 0.0
        
        total_debits = db.query(func.sum(models.Transaction.amount)).filter(
            models.Transaction.tx_type == models.TxType.debit
        ).scalar() or 0.0
        
        print_stat("Total Transactions:", total_transactions)
        print_stat("Credit Transactions:", f"{credit_transactions} ({format_currency(total_credits)})")
        print_stat("Debit Transactions:", f"{debit_transactions} ({format_currency(total_debits)})")
        
        # Recent transactions
        recent_tx = db.query(models.Transaction).order_by(
            models.Transaction.created_at.desc()
        ).limit(5).all()
        
        if recent_tx:
            print("\n  Recent Transactions:")
            for tx in recent_tx:
                user = db.query(models.User).filter(models.User.id == tx.user_id).first()
                username = user.full_name if user else "Unknown"
                date = tx.created_at.strftime("%Y-%m-%d %H:%M")
                type_symbol = "+" if tx.tx_type == models.TxType.credit else "-"
                print(f"    {type_symbol} {format_currency(tx.amount):<15} | {tx.module.value:<10} | {username:<20} | {date}")
        
        # ═══════════════════════════════════════════════════════════════════
        # PENDING REQUESTS
        # ═══════════════════════════════════════════════════════════════════
        print_header("⏳ PENDING REQUESTS")
        
        # Pending loans
        pending_loans = db.query(models.Loan).filter(
            models.Loan.status == models.LoanStatus.pending
        ).all()
        
        pending_loans_count = len(pending_loans)
        pending_loans_amount = sum(loan.principal for loan in pending_loans)
        
        print_stat("Pending Loan Applications:", pending_loans_count)
        if pending_loans_count > 0:
            print_stat("Total amount requested:", format_currency(pending_loans_amount), indent=1)
            print("\n  Pending Loan Applications:")
            for loan in pending_loans:
                user = db.query(models.User).filter(models.User.id == loan.user_id).first()
                username = user.full_name if user else "Unknown"
                print(f"    • {username:<30} - {format_currency(loan.principal):<15} for {loan.tenure_months} months")
        
        # Pending withdrawals
        pending_withdrawals = db.query(models.WithdrawalRequest).filter(
            models.WithdrawalRequest.status == models.WithdrawalStatus.pending
        ).all()
        
        pending_withdrawals_count = len(pending_withdrawals)
        pending_withdrawals_amount = sum(w.amount for w in pending_withdrawals)
        
        print()
        print_stat("Pending Withdrawal Requests:", pending_withdrawals_count)
        if pending_withdrawals_count > 0:
            print_stat("Total amount requested:", format_currency(pending_withdrawals_amount), indent=1)
            print("\n  Pending Withdrawal Requests:")
            for withdrawal in pending_withdrawals:
                user = db.query(models.User).filter(models.User.id == withdrawal.user_id).first()
                username = user.full_name if user else "Unknown"
                print(f"    • {username:<30} - {format_currency(withdrawal.amount):<15} from {withdrawal.module.value}")
        
        # ═══════════════════════════════════════════════════════════════════
        # SYSTEM HEALTH
        # ═══════════════════════════════════════════════════════════════════
        print_header("🔍 SYSTEM HEALTH")
        
        # Check for members with negative balances (shouldn't happen)
        negative_balances = db.query(models.Account).filter(
            models.Account.balance < 0
        ).all()
        
        if negative_balances:
            print_stat("⚠️  ALERT: Negative Balances Found:", len(negative_balances))
            for acc in negative_balances:
                user = db.query(models.User).filter(models.User.id == acc.user_id).first()
                username = user.full_name if user else "Unknown"
                print(f"    • {username:<30} - {acc.module.value}: {format_currency(acc.balance)}")
        else:
            print_stat("✅ No Negative Balances:", "All accounts healthy")
        
        # Database connection info
        db_url = os.getenv("DATABASE_URL", "")
        if "supabase" in db_url:
            print_stat("✅ Database:", "Supabase PostgreSQL (Production)")
        elif "sqlite" in db_url:
            print_stat("⚠️  Database:", "SQLite (Development)")
        else:
            print_stat("Database:", "Connected")
        
        # ═══════════════════════════════════════════════════════════════════
        # FOOTER
        # ═══════════════════════════════════════════════════════════════════
        print("\n" + "="*70)
        print("  Report generated successfully!")
        print("="*70 + "\n")
        
    except Exception as e:
        print(f"\n❌ Error generating report: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()


if __name__ == "__main__":
    get_database_stats()

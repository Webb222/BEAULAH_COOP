#!/usr/bin/env python3
"""Check existing users and their transaction history"""

import sys
sys.path.append('backend')

from database import SessionLocal
from models import User, Account, Transaction, Loan
from sqlalchemy import func
from datetime import datetime

def format_currency(amount):
    """Format number as Nigerian Naira"""
    return f"₦{amount:,.2f}" if amount else "₦0.00"

def check_users():
    db = SessionLocal()
    try:
        users = db.query(User).all()
        
        print("\n" + "="*100)
        print("EXISTING USERS IN DATABASE WITH TRANSACTION SUMMARY")
        print("="*100)
        
        if not users:
            print("❌ No users found in database!")
            return
        
        for user in users:
            print(f"\n{'='*100}")
            print(f"👤 {user.full_name.upper()}")
            print(f"{'='*100}")
            print(f"Email:      {user.email}")
            print(f"Member ID:  {user.member_id}")
            print(f"Society:    {user.society or 'Unassigned'}")
            print(f"Admin:      {'✅ Yes' if user.is_admin else '❌ No'}")
            print(f"Joined:     {user.created_at.strftime('%d %b %Y')}")
            
            # Get all transactions
            transactions = db.query(Transaction).filter(
                Transaction.user_id == user.id
            ).order_by(Transaction.created_at.asc()).all()
            
            # Get loans
            loans = db.query(Loan).filter(Loan.user_id == user.id).all()
            
            # Get current balances
            accounts = db.query(Account).filter(Account.user_id == user.id).all()
            balance_dict = {acc.module.value: acc.balance for acc in accounts}
            
            print(f"\n📊 CURRENT BALANCES")
            print("-" * 100)
            if accounts:
                print(f"{'Module':<15} {'Balance':>20}")
                print("-" * 100)
                for module in ['shares', 'loans', 'savings', 'deposits']:
                    balance = balance_dict.get(module, 0.0)
                    print(f"{module.capitalize():<15} {format_currency(balance):>20}")
            else:
                print("No accounts created yet")
            
            # Transaction summary by module
            if transactions:
                print(f"\n📋 TRANSACTION SUMMARY ({len(transactions)} transactions)")
                print("-" * 100)
                
                # Group by module
                module_summary = {}
                for tx in transactions:
                    module = tx.module.value
                    if module not in module_summary:
                        module_summary[module] = {
                            'credit': 0,
                            'debit': 0,
                            'count': 0,
                            'latest_balance': 0
                        }
                    
                    module_summary[module]['count'] += 1
                    if tx.tx_type.value == 'credit':
                        module_summary[module]['credit'] += tx.amount
                    else:
                        module_summary[module]['debit'] += tx.amount
                    module_summary[module]['latest_balance'] = tx.balance_after
                
                print(f"{'Module':<15} {'Transactions':>12} {'Total Credit':>18} {'Total Debit':>18} {'Final Balance':>20}")
                print("-" * 100)
                for module in ['shares', 'loans', 'savings', 'deposits']:
                    if module in module_summary:
                        data = module_summary[module]
                        print(f"{module.capitalize():<15} {data['count']:>12} {format_currency(data['credit']):>18} "
                              f"{format_currency(data['debit']):>18} {format_currency(data['latest_balance']):>20}")
                
                # Recent transactions (last 5)
                print(f"\n📝 RECENT TRANSACTIONS (Last 5)")
                print("-" * 100)
                recent = transactions[-5:]
                print(f"{'Date':<12} {'Module':<12} {'Type':<8} {'Amount':>15} {'Description':<35} {'Balance':>15}")
                print("-" * 100)
                for tx in recent:
                    date_str = tx.created_at.strftime('%d %b %Y')
                    desc = tx.description[:32] + '...' if len(tx.description) > 35 else tx.description
                    print(f"{date_str:<12} {tx.module.value.capitalize():<12} {tx.tx_type.value.upper():<8} "
                          f"{format_currency(tx.amount):>15} {desc:<35} {format_currency(tx.balance_after):>15}")
            else:
                print("\n📋 TRANSACTIONS")
                print("-" * 100)
                print("No transactions found")
            
            # Loan summary
            if loans:
                print(f"\n💳 LOAN SUMMARY ({len(loans)} loan(s))")
                print("-" * 100)
                print(f"{'Status':<12} {'Principal':>15} {'Interest':>8} {'Tenure':>8} {'Repayable':>18} "
                      f"{'Repaid':>18} {'Outstanding':>18}")
                print("-" * 100)
                for loan in loans:
                    outstanding = loan.total_repayable - loan.amount_repaid
                    print(f"{loan.status.value.capitalize():<12} {format_currency(loan.principal):>15} "
                          f"{loan.interest_rate:>7.1f}% {loan.tenure_months:>7}mo "
                          f"{format_currency(loan.total_repayable):>18} "
                          f"{format_currency(loan.amount_repaid):>18} {format_currency(outstanding):>18}")
                    if loan.purpose:
                        print(f"  Purpose: {loan.purpose}")
                    if loan.bank_name:
                        print(f"  Bank: {loan.bank_name} | {loan.account_number} ({loan.account_name})")
            
            print()  # Blank line between users
        
        print("\n" + "="*100)
        print(f"SUMMARY: {len(users)} total users in database")
        print("="*100 + "\n")
        
    finally:
        db.close()

if __name__ == '__main__':
    check_users()

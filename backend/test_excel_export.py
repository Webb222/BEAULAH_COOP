"""
Quick test script to verify Excel export functionality.
"""
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from database import DATABASE_URL
import models

def test_export():
    """Test that we can query data for Excel export."""
    engine = create_engine(DATABASE_URL)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()
    
    try:
        print("\n" + "="*80)
        print("🧪 TESTING EXCEL EXPORT DATA QUERIES")
        print("="*80)
        
        # Test 1: Get all transactions
        print("\n1. Testing All Transactions query...")
        transactions = db.query(models.Transaction).join(models.User).limit(5).all()
        print(f"   ✅ Found {len(transactions)} transactions (showing first 5)")
        if transactions:
            txn = transactions[0]
            print(f"   Sample: ID={txn.id}, User={txn.user.full_name}, Amount=₦{txn.amount}")
        
        # Test 2: Get member balances
        print("\n2. Testing Member Balances query...")
        from sqlalchemy.orm import joinedload
        members = db.query(models.User).filter(
            models.User.is_admin == False
        ).options(joinedload(models.User.accounts)).limit(5).all()
        print(f"   ✅ Found {len(members)} members (showing first 5)")
        if members:
            member = members[0]
            balances = {acc.module.value: float(acc.balance) for acc in member.accounts}
            print(f"   Sample: {member.full_name} - {balances}")
        
        # Test 3: Get module-specific transactions
        print("\n3. Testing Module-specific queries...")
        for module in [models.ModuleType.deposits, models.ModuleType.savings, 
                       models.ModuleType.shares, models.ModuleType.loans]:
            count = db.query(models.Transaction).filter(
                models.Transaction.module == module
            ).count()
            print(f"   ✅ {module.value.upper()}: {count} transactions")
        
        # Test 4: Test aggregation query
        print("\n4. Testing Transaction Summary aggregation...")
        from sqlalchemy import func, case
        summary_query = db.query(
            models.User.member_id,
            models.User.full_name,
            models.Transaction.module,
            func.sum(
                case((models.Transaction.tx_type == models.TxType.credit, models.Transaction.amount), else_=0)
            ).label('total_credits'),
            func.sum(
                case((models.Transaction.tx_type == models.TxType.debit, models.Transaction.amount), else_=0)
            ).label('total_debits'),
            func.count(models.Transaction.id).label('tx_count')
        ).join(
            models.Transaction
        ).group_by(
            models.User.member_id,
            models.User.full_name,
            models.Transaction.module
        ).limit(5).all()
        
        print(f"   ✅ Found {len(summary_query)} summary rows (showing first 5)")
        if summary_query:
            row = summary_query[0]
            print(f"   Sample: {row.full_name} - {row.module.value} - Credits: ₦{row.total_credits}, Debits: ₦{row.total_debits}")
        
        # Test 5: Test openpyxl import
        print("\n5. Testing openpyxl library...")
        try:
            from openpyxl import Workbook
            wb = Workbook()
            ws = wb.active
            ws.append(["Test", "Data"])
            print("   ✅ openpyxl is working correctly")
        except ImportError as e:
            print(f"   ❌ openpyxl import failed: {e}")
            return False
        
        print("\n" + "="*80)
        print("✅ ALL TESTS PASSED - Export functionality should work!")
        print("="*80)
        print("\n💡 Next step: Access the admin reports page in your browser:")
        print("   http://localhost:3000/pages/admin-reports.html")
        print()
        
        return True
        
    except Exception as e:
        print(f"\n❌ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False
    finally:
        db.close()

if __name__ == "__main__":
    success = test_export()
    sys.exit(0 if success else 1)

import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))
os.chdir(os.path.join(os.path.dirname(__file__), 'backend'))

from database import SessionLocal
from models import User, Account, ModuleType

db = SessionLocal()

try:
    demo_user = db.query(User).filter(User.email == "demo@demo.com").first()
    
    if not demo_user:
        print("Demo user not found!")
        sys.exit(1)
    
    print(f"Demo User ID: {demo_user.id}")
    print("\nAccounts:")
    
    accounts = db.query(Account).filter(Account.user_id == demo_user.id).all()
    print(f"Found {len(accounts)} accounts")
    
    for acc in accounts:
        print(f"  {acc.module.value}: ₦{acc.balance:.2f}")
    
    # Check if all 4 modules exist
    modules = [ModuleType.deposits, ModuleType.savings, ModuleType.loans, ModuleType.shares]
    for module in modules:
        exists = any(acc.module == module for acc in accounts)
        if not exists:
            print(f"\n⚠️ Missing account for {module.value}")
            # Create it
            new_acc = Account(user_id=demo_user.id, module=module, balance=0.0)
            db.add(new_acc)
            print(f"✅ Created account for {module.value}")
    
    db.commit()
    print("\n✅ All accounts verified!")
    
finally:
    db.close()

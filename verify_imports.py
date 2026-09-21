"""
Verify all backend imports are correct and dependencies are installed
Run this before deploying to catch import errors early
"""

import sys
from pathlib import Path

print("=" * 80)
print("BACKEND IMPORT VERIFICATION")
print("=" * 80)

errors = []
warnings = []

# Test 1: Core dependencies
print("\n[TEST 1] Checking core dependencies...")
try:
    import fastapi
    print(f"✅ fastapi {fastapi.__version__}")
except ImportError as e:
    errors.append(f"❌ fastapi not installed: {e}")

try:
    import uvicorn
    print(f"✅ uvicorn {uvicorn.__version__}")
except ImportError as e:
    errors.append(f"❌ uvicorn not installed: {e}")

try:
    import sqlalchemy
    print(f"✅ sqlalchemy {sqlalchemy.__version__}")
except ImportError as e:
    errors.append(f"❌ sqlalchemy not installed: {e}")

try:
    import psycopg2
    print(f"✅ psycopg2 {psycopg2.__version__}")
except ImportError as e:
    errors.append(f"❌ psycopg2-binary not installed: {e}")

try:
    import jose
    print(f"✅ python-jose installed")
except ImportError as e:
    errors.append(f"❌ python-jose not installed: {e}")

try:
    import passlib
    print(f"✅ passlib {passlib.__version__}")
except ImportError as e:
    errors.append(f"❌ passlib not installed: {e}")

try:
    import slowapi
    print(f"✅ slowapi installed")
except ImportError as e:
    errors.append(f"❌ slowapi not installed: {e}")

try:
    import pydantic
    print(f"✅ pydantic {pydantic.__version__}")
except ImportError as e:
    errors.append(f"❌ pydantic not installed: {e}")

try:
    import dotenv
    print(f"✅ python-dotenv installed")
except ImportError as e:
    errors.append(f"❌ python-dotenv not installed: {e}")

# Test 2: Backend module imports
print("\n[TEST 2] Checking backend modules...")
sys.path.insert(0, str(Path(__file__).parent / "backend"))

try:
    import database
    print("✅ backend/database.py")
except Exception as e:
    errors.append(f"❌ backend/database.py: {e}")

try:
    import models
    print("✅ backend/models.py")
except Exception as e:
    errors.append(f"❌ backend/models.py: {e}")

try:
    import schemas
    print("✅ backend/schemas.py")
except Exception as e:
    errors.append(f"❌ backend/schemas.py: {e}")

try:
    import security
    print("✅ backend/security.py")
except Exception as e:
    errors.append(f"❌ backend/security.py: {e}")

try:
    import config
    print("✅ backend/config.py")
except Exception as e:
    errors.append(f"❌ backend/config.py: {e}")

# Test 3: Router imports
print("\n[TEST 3] Checking routers...")
try:
    from routers import auth
    print("✅ backend/routers/auth.py")
except Exception as e:
    errors.append(f"❌ backend/routers/auth.py: {e}")

try:
    from routers import dashboard
    print("✅ backend/routers/dashboard.py")
except Exception as e:
    errors.append(f"❌ backend/routers/dashboard.py: {e}")

try:
    from routers import transactions
    print("✅ backend/routers/transactions.py")
except Exception as e:
    errors.append(f"❌ backend/routers/transactions.py: {e}")

try:
    from routers import loans
    print("✅ backend/routers/loans.py")
except Exception as e:
    errors.append(f"❌ backend/routers/loans.py: {e}")

try:
    from routers import withdrawals
    print("✅ backend/routers/withdrawals.py")
except Exception as e:
    errors.append(f"❌ backend/routers/withdrawals.py: {e}")

try:
    from routers import admin
    print("✅ backend/routers/admin.py")
except Exception as e:
    errors.append(f"❌ backend/routers/admin.py: {e}")

try:
    from routers import webhooks
    print("✅ backend/routers/webhooks.py")
except Exception as e:
    errors.append(f"❌ backend/routers/webhooks.py: {e}")

# Test 4: Check main.py can start
print("\n[TEST 4] Checking main.py...")
try:
    import main
    print("✅ backend/main.py imports successfully")
except Exception as e:
    errors.append(f"❌ backend/main.py: {e}")

# Summary
print("\n" + "=" * 80)
print("VERIFICATION SUMMARY")
print("=" * 80)

if errors:
    print(f"\n❌ {len(errors)} ERROR(S) FOUND:\n")
    for error in errors:
        print(f"  {error}")
    print("\nFix these errors before deploying!")
    sys.exit(1)
else:
    print("\n✅ ALL CHECKS PASSED!")
    print("\nYour backend is ready to deploy to Railway/Render.")
    print("All imports are correct and dependencies are installed.")

if warnings:
    print(f"\n⚠️  {len(warnings)} WARNING(S):\n")
    for warning in warnings:
        print(f"  {warning}")

print("\n" + "=" * 80)

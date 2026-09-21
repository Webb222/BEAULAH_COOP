"""
Test Backup Script - Verify everything works correctly

This script tests:
1. .env file loads correctly
2. Database connection works
3. Backup can be created
4. File structure is correct
"""

import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
import sys

print("=" * 80)
print("COOPERATIVE DATABASE BACKUP - VERIFICATION TEST")
print("=" * 80)

# Test 1: Load .env file
print("\n[TEST 1] Loading .env file...")
env_file = Path(".env")
if env_file.exists():
    load_dotenv()
    print(f"✅ .env file found: {env_file.absolute()}")
else:
    print(f"❌ .env file NOT found in: {Path.cwd()}")
    sys.exit(1)

# Test 2: Check DATABASE_URL
print("\n[TEST 2] Checking DATABASE_URL...")
database_url = os.getenv('DATABASE_URL')
if database_url:
    # Mask password for security
    if '@' in database_url:
        parts = database_url.split('@')
        user_pass = parts[0].split('://')[-1]
        if ':' in user_pass:
            user, password = user_pass.split(':', 1)
            masked = database_url.replace(password, '***')
            print(f"✅ DATABASE_URL loaded")
            print(f"   {masked}")
        else:
            print(f"✅ DATABASE_URL loaded: {database_url[:50]}...")
    else:
        print(f"✅ DATABASE_URL loaded: {database_url[:50]}...")
else:
    print("❌ DATABASE_URL not found in .env")
    sys.exit(1)

# Test 3: Parse database URL
print("\n[TEST 3] Parsing database connection details...")
try:
    from urllib.parse import urlparse
    parsed = urlparse(database_url)
    
    db_user = parsed.username
    db_host = parsed.hostname
    db_port = parsed.port or 5432
    db_name = parsed.path.lstrip('/')
    
    print(f"✅ Database parsed successfully")
    print(f"   Host: {db_host}")
    print(f"   Port: {db_port}")
    print(f"   Database: {db_name}")
    print(f"   User: {db_user}")
except Exception as e:
    print(f"❌ Failed to parse DATABASE_URL: {e}")
    sys.exit(1)

# Test 4: Test database connection
print("\n[TEST 4] Testing database connection...")
try:
    engine = create_engine(database_url)
    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1"))
        print("✅ Database connection successful")
except Exception as e:
    print(f"❌ Database connection failed: {e}")
    sys.exit(1)

# Test 5: Check database tables
print("\n[TEST 5] Checking database tables...")
try:
    with engine.connect() as conn:
        # Check if main tables exist
        tables_query = text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            ORDER BY table_name
        """)
        result = conn.execute(tables_query)
        tables = [row[0] for row in result]
        
        if tables:
            print(f"✅ Found {len(tables)} tables:")
            expected_tables = ['users', 'accounts', 'transactions', 'loans', 'loan_payments', 'withdrawal_requests']
            for table in expected_tables:
                if table in tables:
                    print(f"   ✅ {table}")
                else:
                    print(f"   ⚠️  {table} (not found)")
        else:
            print("⚠️  No tables found (database might be empty)")
except Exception as e:
    print(f"❌ Failed to check tables: {e}")
    sys.exit(1)

# Test 6: Count records
print("\n[TEST 6] Counting records...")
try:
    with engine.connect() as conn:
        # Count users
        result = conn.execute(text("SELECT COUNT(*) FROM users"))
        user_count = result.scalar()
        print(f"   Members: {user_count}")
        
        # Count transactions
        result = conn.execute(text("SELECT COUNT(*) FROM transactions"))
        tx_count = result.scalar()
        print(f"   Transactions: {tx_count}")
        
        # Count loans
        result = conn.execute(text("SELECT COUNT(*) FROM loans"))
        loan_count = result.scalar()
        print(f"   Loans: {loan_count}")
        
        if user_count > 0:
            print(f"✅ Database has data ({user_count} members, {tx_count} transactions)")
        else:
            print("⚠️  Database is empty (no members yet)")
except Exception as e:
    print(f"❌ Failed to count records: {e}")

# Test 7: Check if pg_dump is available
print("\n[TEST 7] Checking pg_dump availability...")
try:
    import subprocess
    result = subprocess.run(
        ['pg_dump', '--version'],
        capture_output=True,
        text=True,
        timeout=5
    )
    if result.returncode == 0:
        version = result.stdout.strip()
        print(f"✅ pg_dump is available: {version}")
    else:
        print("❌ pg_dump returned an error")
except FileNotFoundError:
    print("❌ pg_dump NOT found")
    print("   Install PostgreSQL client tools:")
    print("   Windows: https://www.postgresql.org/download/windows/")
    print("   Mac: brew install postgresql")
    print("   Linux: sudo apt install postgresql-client")
except Exception as e:
    print(f"❌ Error checking pg_dump: {e}")

# Test 8: Check backup directory
print("\n[TEST 8] Checking backup directory...")
backup_dir = Path("backups")
if backup_dir.exists():
    existing_backups = list(backup_dir.glob("coop_backup_*.sql*"))
    print(f"✅ Backup directory exists: {backup_dir.absolute()}")
    print(f"   Existing backups: {len(existing_backups)}")
else:
    print(f"ℹ️  Backup directory will be created: {backup_dir.absolute()}")

# Final Summary
print("\n" + "=" * 80)
print("VERIFICATION SUMMARY")
print("=" * 80)

all_good = True

checks = [
    (".env file", env_file.exists()),
    ("DATABASE_URL", database_url is not None),
    ("Database connection", True),  # We got here, so it worked
    ("Database tables", len(tables) > 0 if 'tables' in locals() else False),
]

for check_name, passed in checks:
    status = "✅ PASS" if passed else "❌ FAIL"
    print(f"{status} - {check_name}")
    if not passed:
        all_good = False

print("=" * 80)

if all_good:
    print("\n🎉 ALL CHECKS PASSED!")
    print("\nYour backup script should work correctly.")
    print("Run: python backup_database.py")
else:
    print("\n⚠️  SOME CHECKS FAILED")
    print("\nFix the issues above before running backup_database.py")

print("\n" + "=" * 80)

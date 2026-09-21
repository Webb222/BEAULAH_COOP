"""Initialize the database by creating all tables."""
import sys
import os

# Change to backend directory to use correct database
os.chdir('backend')
sys.path.insert(0, '.')

from database import engine, Base
from models import User, Account, Transaction, Loan, LoanPayment

# Create all tables
Base.metadata.create_all(bind=engine)

print("✓ Database initialized successfully!")
print("Tables created:")
for table in Base.metadata.sorted_tables:
    print(f"  - {table.name}")

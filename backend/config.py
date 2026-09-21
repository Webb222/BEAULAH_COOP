"""
Application configuration loaded from environment variables.
"""
import os
from dotenv import load_dotenv

# Load .env file
load_dotenv()

# Database
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./backend/coop.db")

# Security
SECRET_KEY = os.getenv("SECRET_KEY", "coop-super-secret-key-change-in-production")
TOKEN_EXPIRE_DAYS = int(os.getenv("TOKEN_EXPIRE_DAYS", "7"))

# Paystack
PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")
PAYSTACK_PUBLIC_KEY = os.getenv("PAYSTACK_PUBLIC_KEY", "pk_test_f37e3630454917f07f93f6210db852e26de1e484")

# App
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
IS_PRODUCTION = ENVIRONMENT == "production"

# Validation
if IS_PRODUCTION:
    if SECRET_KEY == "coop-super-secret-key-change-in-production":
        raise ValueError("❌ SECRET_KEY must be changed in production!")
    if not PAYSTACK_SECRET_KEY or PAYSTACK_SECRET_KEY.startswith("sk_test"):
        raise ValueError("❌ PAYSTACK_SECRET_KEY must be set to LIVE key in production!")
    if PAYSTACK_PUBLIC_KEY.startswith("pk_test"):
        raise ValueError("❌ PAYSTACK_PUBLIC_KEY must be LIVE key in production!")

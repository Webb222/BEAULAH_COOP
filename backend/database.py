from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root (parent directory of backend/)
env_path = Path(__file__).parent.parent / '.env'
load_dotenv(dotenv_path=env_path)

# ══════════════════════════════════════════════════════════════════════════════
# Database Configuration - Supports Both SQLite and PostgreSQL
# ══════════════════════════════════════════════════════════════════════════════

# Get database URL from environment variable
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./coop.db")

print(f"🔍 Loading DATABASE_URL from: {env_path}")
print(f"🔍 DATABASE_URL: {DATABASE_URL[:50]}...")  # Print first 50 chars

# Configure engine based on database type
if DATABASE_URL.startswith("sqlite"):
    # SQLite configuration (for development/testing)
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False}  # SQLite specific
    )
    print("📁 Using SQLite database")
else:
    # PostgreSQL configuration (Supabase - for production)
    # Optimized connection pool settings for better performance
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,      # Verify connections before using
        pool_size=20,            # Increased from 10 for 600+ members
        max_overflow=40,         # Increased from 20 for high concurrency
        pool_recycle=3600,       # Recycle connections every hour
        pool_timeout=30,         # Wait 30s for connection from pool
        echo=False,              # Disable SQL logging for speed
        connect_args={
            "connect_timeout": 10,
            "keepalives": 1,
            "keepalives_idle": 30,
            "keepalives_interval": 10,
            "keepalives_count": 5
        }
    )
    print("🗄️  Using PostgreSQL database (Supabase) - OPTIMIZED POOL")

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """
    Dependency to get database session.
    Automatically handles connection lifecycle.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

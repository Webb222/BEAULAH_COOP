from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Enum, Boolean, Text, JSON, Numeric
from sqlalchemy.orm import relationship
from sqlalchemy.dialects.postgresql import TIMESTAMP
from decimal import Decimal
import enum

from database import Base


class WithdrawalStatus(str, enum.Enum):
    pending  = "pending"
    approved = "approved"
    rejected = "rejected"


class ModuleType(str, enum.Enum):
    deposits = "deposits"
    savings  = "savings"
    loans    = "loans"
    shares   = "shares"


class TxType(str, enum.Enum):
    credit = "credit"
    debit  = "debit"


class NotificationType(str, enum.Enum):
    loan_reminder = "loan_reminder"
    meeting = "meeting"
    approval = "approval"
    rejection = "rejection"
    general = "general"
    system = "system"


class NotificationPriority(str, enum.Enum):
    low = "low"
    normal = "normal"
    high = "high"
    urgent = "urgent"


class User(Base):
    __tablename__ = "users"

    id         = Column(Integer, primary_key=True, index=True)
    full_name  = Column(String,  nullable=False)
    email      = Column(String,  unique=True, index=True, nullable=False)
    member_id  = Column(String,  unique=True, index=True, nullable=True)  # Nullable for admins
    hashed_pw  = Column(String,  nullable=False)
    is_admin   = Column(Boolean, default=False, nullable=False)
    society    = Column(String,  nullable=True)  # Society/Group name
    phone_number = Column(String, nullable=True)  # User phone number
    created_at = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))
    
    # DVA (Dedicated Virtual Account) fields
    dva_account_number = Column(String, nullable=True)  # Virtual account number
    dva_bank_name = Column(String, nullable=True)  # Bank name (e.g., "Wema Bank")
    dva_account_name = Column(String, nullable=True)  # Account name shown to user
    dva_customer_id = Column(String, nullable=True)  # Paystack customer ID
    dva_created_at = Column(TIMESTAMP(timezone=True), nullable=True)

    accounts     = relationship("Account",     back_populates="user", cascade="all, delete-orphan")
    transactions = relationship("Transaction", back_populates="user", cascade="all, delete-orphan")
    loans        = relationship("Loan",        back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    pending_payments = relationship("PendingPayment", back_populates="user", cascade="all, delete-orphan")


class Account(Base):
    """Stores the running balance for each module per user."""
    __tablename__ = "accounts"

    id      = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    module  = Column(Enum(ModuleType), nullable=False)
    balance = Column(Numeric(10, 2), default=0.0, nullable=False)  # Changed from Float to Numeric for precision

    user = relationship("User", back_populates="accounts")


class Transaction(Base):
    __tablename__ = "transactions"

    id            = Column(Integer, primary_key=True, index=True)
    user_id       = Column(Integer, ForeignKey("users.id"), nullable=False)
    module        = Column(Enum(ModuleType), nullable=False)
    tx_type       = Column(Enum(TxType),    nullable=False)
    amount        = Column(Numeric(10, 2), nullable=False)  # Changed from Float to Numeric for precision
    description   = Column(String, nullable=False)
    balance_after = Column(Numeric(10, 2), nullable=False)  # Changed from Float to Numeric for precision
    created_at    = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="transactions")


class LoanStatus(str, enum.Enum):
    pending   = "pending"
    active    = "active"
    completed = "completed"
    defaulted = "defaulted"


class Loan(Base):
    """A single loan disbursement for a user."""
    __tablename__ = "loans"

    id                = Column(Integer, primary_key=True, index=True)
    user_id           = Column(Integer, ForeignKey("users.id"), nullable=False)
    principal         = Column(Numeric(10, 2), nullable=False)           # amount disbursed
    interest_rate     = Column(Numeric(5, 2), nullable=False)            # % per month e.g. 5.0
    tenure_months     = Column(Integer, nullable=False)                  # repayment period
    monthly_repayment = Column(Numeric(10, 2), nullable=False)           # computed installment
    total_repayable   = Column(Numeric(10, 2), nullable=False)           # principal + interest
    amount_repaid     = Column(Numeric(10, 2), default=0.0)              # running total paid
    purpose           = Column(String, nullable=False)
    bank_name         = Column(String, nullable=True)                    # disbursement bank
    account_number    = Column(String, nullable=True)                    # disbursement account
    account_name      = Column(String, nullable=True)                    # account holder name
    phone_number      = Column(String, nullable=True)                    # applicant phone number
    guarantor_name    = Column(String, nullable=True)                    # guarantor full name
    guarantor_phone   = Column(String, nullable=True)                    # guarantor phone number
    status            = Column(Enum(LoanStatus), default=LoanStatus.active)
    disbursed_at      = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))
    due_date          = Column(TIMESTAMP(timezone=True), nullable=True)

    user     = relationship("User",      back_populates="loans")
    payments = relationship("LoanPayment", back_populates="loan", cascade="all, delete-orphan")


class LoanPayment(Base):
    """Each repayment instalment against a loan."""
    __tablename__ = "loan_payments"

    id         = Column(Integer, primary_key=True, index=True)
    loan_id    = Column(Integer, ForeignKey("loans.id"), nullable=False)
    user_id    = Column(Integer, ForeignKey("users.id"), nullable=False)
    amount     = Column(Numeric(10, 2), nullable=False)  # Changed from Float to Numeric for precision
    note       = Column(String, default="")
    paid_at    = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))

    loan = relationship("Loan", back_populates="payments")
 



class WithdrawalRequest(Base):
    """Withdrawal requests that require admin approval."""
    __tablename__ = "withdrawal_requests"

    id             = Column(Integer, primary_key=True, index=True)
    user_id        = Column(Integer, ForeignKey("users.id"), nullable=False)
    module         = Column(Enum(ModuleType), nullable=False)
    amount         = Column(Numeric(10, 2), nullable=False)  # Changed from Float to Numeric for precision
    bank_name      = Column(String, nullable=False)
    account_number = Column(String, nullable=False)
    account_name   = Column(String, nullable=False)
    phone_number   = Column(String, nullable=True)  # applicant phone number
    reason         = Column(String, default="")
    status         = Column(Enum(WithdrawalStatus), default=WithdrawalStatus.pending)
    requested_at   = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))
    processed_at   = Column(TIMESTAMP(timezone=True), nullable=True)
    processed_by   = Column(String, nullable=True)  # admin email who processed it

    user = relationship("User", backref="withdrawal_requests")


class Notification(Base):
    """User notifications for various events."""
    __tablename__ = "notifications"

    id        = Column(Integer, primary_key=True, index=True)
    user_id   = Column(Integer, ForeignKey("users.id"), nullable=False)
    title     = Column(String, nullable=False)
    message   = Column(Text, nullable=False)
    type      = Column(Enum(NotificationType), nullable=False)
    priority  = Column(Enum(NotificationPriority), default=NotificationPriority.normal)
    is_read   = Column(Boolean, default=False)
    data      = Column(JSON, nullable=True)  # Additional data as JSON
    created_at = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="notifications")


class PaymentStatus(str, enum.Enum):
    pending = "pending"
    completed = "completed"
    failed = "failed"
    expired = "expired"


class PendingPayment(Base):
    """Track pending DVA payments before they're confirmed by Paystack webhook."""
    __tablename__ = "pending_payments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reference = Column(String, unique=True, index=True, nullable=False)  # e.g., SHARES_164496480
    module = Column(Enum(ModuleType), nullable=False)
    amount = Column(Numeric(10, 2), nullable=False)
    status = Column(Enum(PaymentStatus), default=PaymentStatus.pending)
    payment_method = Column(String, default="dva")  # 'dva' or 'paystack'
    created_at = Column(TIMESTAMP(timezone=True), default=lambda: datetime.now(timezone.utc))
    completed_at = Column(TIMESTAMP(timezone=True), nullable=True)
    
    user = relationship("User", back_populates="pending_payments")


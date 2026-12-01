from datetime import datetime
from typing import Literal, Optional, List
from pydantic import BaseModel, EmailStr, field_validator


# ── Auth ──────────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    full_name: str
    email:     EmailStr
    member_id: str  # Required - user types their existing cooperative ID
    password:  str
    society:   str  # Society/Group name

    @field_validator("password")
    @classmethod
    def pw_min_length(cls, v: str) -> str:
        if len(v) < 4:
            raise ValueError("Password must be at least 4 characters.")
        return v


class LoginRequest(BaseModel):
    email:    EmailStr
    password: str


class UserOut(BaseModel):
    id:         int
    full_name:  str
    email:      str
    member_id:  Optional[str] = None  # Optional - admins don't have member IDs
    society:    Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenOut(BaseModel):
    access_token: str
    token_type:   str = "bearer"
    user:         UserOut


# ── Transactions ──────────────────────────────────────────────────────────────

class TransactionRequest(BaseModel):
    amount:      float
    description: str = ""

    @field_validator("amount")
    @classmethod
    def positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)


class TransactionOut(BaseModel):
    id:            int
    module:        str
    tx_type:       str
    amount:        float
    description:   str
    balance_after: float
    created_at:    datetime

    model_config = {"from_attributes": True}


class BalanceOut(BaseModel):
    module:  str
    balance: float


class AccountSummaryOut(BaseModel):
    deposits: float
    savings:  float
    loans:    float
    shares:   float


# ── Loans ─────────────────────────────────────────────────────────────────────

class LoanApplicationRequest(BaseModel):
    principal:      float
    tenure_months:  int
    purpose:        str
    bank_name:      str
    account_number: str
    account_name:   str
    phone_number:   Optional[str] = None
    guarantor_name: Optional[str] = None
    guarantor_phone: Optional[str] = None

    @field_validator("principal")
    @classmethod
    def min_principal(cls, v: float) -> float:
        if v < 1000:
            raise ValueError("Minimum loan amount is ₦1,000.")
        return round(v, 2)

    @field_validator("tenure_months")
    @classmethod
    def valid_tenure(cls, v: int) -> int:
        if v < 1 or v > 60:
            raise ValueError("Tenure must be between 1 and 60 months.")
        return v
    
    @field_validator("bank_name", "account_number", "account_name")
    @classmethod
    def not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("This field is required.")
        return v.strip()


class LoanPaymentRequest(BaseModel):
    amount: float
    note:   str = ""

    @field_validator("amount")
    @classmethod
    def positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Payment amount must be greater than zero.")
        return round(v, 2)


class LoanPaymentOut(BaseModel):
    id:      int
    loan_id: int
    amount:  float
    note:    str
    paid_at: datetime

    model_config = {"from_attributes": True}


class LoanOut(BaseModel):
    id:                int
    principal:         float
    interest_rate:     float
    tenure_months:     int
    monthly_repayment: float
    total_repayable:   float
    amount_repaid:     float
    outstanding:       float   # computed in router
    purpose:           str
    status:            str
    disbursed_at:      datetime
    due_date:          datetime | None
    payments:          list[LoanPaymentOut] = []

    model_config = {"from_attributes": True}


class LoanSummaryOut(BaseModel):
    total_borrowed:   float
    total_repaid:     float
    total_outstanding: float
    active_loans:     int
    completed_loans:  int


# ── Profile ───────────────────────────────────────────────────────────────────

class UpdateProfileRequest(BaseModel):
    full_name: str
    email:     EmailStr

    @field_validator("full_name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Full name cannot be empty.")
        return v.strip()


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password:     str

    @field_validator("new_password")
    @classmethod
    def pw_min_length(cls, v: str) -> str:
        if len(v) < 4:
            raise ValueError("New password must be at least 4 characters.")
        return v


# ── Withdrawal Requests ──────────────────────────────────────────────────────

class WithdrawalRequestCreate(BaseModel):
    module:        str  # deposits, savings, shares
    amount:        float
    bank_name:     str
    account_number: str
    account_name:   str
    phone_number:  Optional[str] = None  # applicant phone number
    reason:        str = ""

    @field_validator("amount")
    @classmethod
    def positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)

    @field_validator("module")
    @classmethod
    def valid_module(cls, v: str) -> str:
        valid = ["deposits", "savings"]  # Shares use bulk deduction, not withdrawal requests
        if v not in valid:
            raise ValueError(f"Module must be one of: {', '.join(valid)}")
        return v


class WithdrawalRequestOut(BaseModel):
    id:             int
    user_id:        int
    module:         str
    amount:         float
    bank_name:      str
    account_number: str
    account_name:   str
    reason:         str
    status:         str  # pending, approved, rejected
    requested_at:   datetime
    processed_at:   datetime | None
    processed_by:   str | None

    model_config = {"from_attributes": True}


# ── Admin Schemas ─────────────────────────────────────────────────────────────

class UserBasicOut(BaseModel):
    id: int
    full_name: str
    email: str
    member_id: str
    society: Optional[str] = None
    balances: Optional[dict] = None  # For pending requests page

class LoanOutWithUser(BaseModel):
    id: int
    principal: float
    interest_rate: float
    tenure_months: int
    monthly_repayment: float
    total_repayable: float
    amount_repaid: float
    outstanding: float
    purpose: str
    status: str
    disbursed_at: Optional[datetime]
    due_date: Optional[datetime]
    created_at: Optional[datetime] = None  # Application date
    phone_number: Optional[str] = None  # Applicant phone
    guarantor_name: Optional[str] = None
    guarantor_phone: Optional[str] = None
    bank_name: Optional[str] = None  # Disbursement bank details
    account_number: Optional[str] = None
    account_name: Optional[str] = None
    user: UserBasicOut
    payments: List[LoanPaymentOut]

class WithdrawalRequestOutWithUser(BaseModel):
    id: int
    module: str
    amount: float
    bank_name: str
    account_number: str
    account_name: str
    phone_number: Optional[str] = None
    reason: str
    status: str
    requested_at: datetime
    created_at: Optional[datetime] = None  # For consistency
    processed_at: Optional[datetime]
    user: UserBasicOut

class UserWithBalances(BaseModel):
    id: int
    full_name: str
    email: str
    member_id: str
    society: Optional[str] = None
    balances: dict  # {module: balance}


# ── Admin Manual Transaction ──────────────────────────────────────────────────

class AdminManualTransactionRequest(BaseModel):
    user_id: int
    module: str
    tx_type: str  # credit or debit
    amount: float
    description: str = ""
    created_at: Optional[str] = None  # Allow specifying transaction date when editing
    balance_after: Optional[float] = None  # Allow manually setting balance for historical data

    @field_validator("amount")
    @classmethod
    def positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)

    @field_validator("module")
    @classmethod
    def valid_module(cls, v: str) -> str:
        valid = ["deposits", "savings", "loans", "shares"]
        if v not in valid:
            raise ValueError(f"Module must be one of: {', '.join(valid)}")
        return v

    @field_validator("tx_type")
    @classmethod
    def valid_tx_type(cls, v: str) -> str:
        if v not in ["credit", "debit"]:
            raise ValueError("tx_type must be 'credit' or 'debit'")
        return v
    
    @field_validator("balance_after")
    @classmethod
    def balance_non_negative(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v < 0:
            raise ValueError("Balance cannot be negative.")
        return round(v, 2) if v is not None else None


class MemberDetailOut(BaseModel):
    user: UserBasicOut
    balances: dict  # {module: balance}
    transactions: List[TransactionOut]  # Recent transactions across all modules


# ── Batch Update Schema (Performance Optimization) ────────────────────────────

class NewTransactionData(BaseModel):
    """Schema for a single transaction in batch update"""
    module: str
    tx_type: str  # 'credit' or 'debit'
    amount: float
    description: Optional[str] = None

class MeetingDayBatchUpdate(BaseModel):
    """Schema for batch updating meeting day transactions (DELETE old + CREATE new in one operation)"""
    user_id: int
    old_transaction_ids: list[int]  # Transaction IDs to delete
    new_transactions: list[NewTransactionData]  # New transactions to create
    meeting_date: Optional[str] = None  # ISO format date for the meeting day


class DashboardStatsOut(BaseModel):
    total_members: int
    total_deposits: float
    total_savings: float
    total_loans: float
    total_shares: float
    pending_loans: int
    pending_withdrawals: int


class PendingRequestsOut(BaseModel):
    loans: List[LoanOutWithUser]
    withdrawals: List[WithdrawalRequestOutWithUser]


class TransactionWithUser(BaseModel):
    id: int
    module: str
    tx_type: str
    amount: float
    description: str
    balance_after: float
    created_at: datetime
    user: UserBasicOut


class BulkSharesDeductionRequest(BaseModel):
    amount: float
    description: str = "Monthly shares deduction"
    meeting_date: str  # Format: "YYYY-MM-DD" - checks if members already paid on this date
    user_ids: List[int] = []  # Empty list = all members

    @field_validator("amount")
    @classmethod
    def positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)


# ── Historical Data Batch Import ──────────────────────────────────────────────

class HistoricalMonthTransaction(BaseModel):
    """Single month's transaction data"""
    meeting_date: str  # YYYY-MM-DD
    module: str  # shares, loans, savings, deposits
    credit: Optional[float] = 0
    debit: Optional[float] = 0
    balance: Optional[float] = None  # Manually set balance
    
    @field_validator("module")
    @classmethod
    def valid_module(cls, v: str) -> str:
        valid = ["deposits", "savings", "loans", "shares"]
        if v not in valid:
            raise ValueError(f"Module must be one of: {', '.join(valid)}")
        return v

class HistoricalDataBatchRequest(BaseModel):
    """Batch import historical data for a member"""
    user_id: int
    transactions: List[HistoricalMonthTransaction]  # All month/module combinations
    
    @field_validator("transactions")
    @classmethod
    def has_transactions(cls, v: List[HistoricalMonthTransaction]) -> List[HistoricalMonthTransaction]:
        if not v or len(v) == 0:
            raise ValueError("At least one transaction is required")
        return v

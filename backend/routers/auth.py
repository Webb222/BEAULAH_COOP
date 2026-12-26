from fastapi import APIRouter, Depends, HTTPException, status, Request, BackgroundTasks
from sqlalchemy.orm import Session
from slowapi import Limiter
from slowapi.util import get_remote_address

from database import get_db
import models
import schemas
import security
from utils.email import send_welcome_email

router = APIRouter(prefix="/api/auth", tags=["auth"])
limiter = Limiter(key_func=get_remote_address)

# Society abbreviation mapping - complete list
SOCIETY_PREFIXES = {
    "God's Glory": 'GOD',
    'Irenimofe No 2': 'IRN2',
    'Ipinle Ibukun': 'IPI',
    'Ipinlerere (Ado-Ekiti)': 'IPA',
    'Ipinlerere (Ikere-Ekiti)': 'IPK',
    'Irenimofe No 1': 'IRN1',
    'Oluwanimotele': 'OLN',
    'Inioluwa': 'INI',
    'Oluwaseyi': 'OLS',
    'Aduralere (No 1, Onala)': 'ADU1',
    'Onaayomisi': 'ONA',
    'Iretiayo': 'IRT',
    'Oluwafemi': 'OLF',
    'Oluwadurotimi': 'OLD',
    'Oluwatimilehin (Erio-Ekiti)': 'OTE',
    'Oluwatimilehin (Igede-Ekiti)': 'OTI',
    'Aduralere (No 2 Ijadu)': 'ADU2',
    'Eni Ibukunoluwa': 'ENI',
    'Aanuoluwapo No.1 (Ilawe-Ekiti)': 'AAN1',
    'Ireoluwa': 'IRE',
    'Hope Of Glory': 'HOP',
    'Aanuoluwapo No. 2 (Kajola)': 'AAN2'
}


def _seed_accounts(user: models.User, db: Session) -> None:
    """Create zero-balance accounts for all 4 modules on registration."""
    for module in models.ModuleType:
        acc = models.Account(user_id=user.id, module=module, balance=0.0)
        db.add(acc)
    db.commit()


@router.get("/next-member-id")
def get_next_member_id(society: str, db: Session = Depends(get_db)):
    """
    Generate the next available Member ID for a given society.
    Returns format like: MEM-IRN-001, MEM-OKE-023, etc.
    """
    # Get society prefix (e.g., Irenimofe 1 → IRN)
    society_code = SOCIETY_PREFIXES.get(society, 'GEN')
    
    # Format: MEM-{SOCIETY_CODE}-{NUMBER}
    prefix_pattern = f"MEM-{society_code}-%"
    
    # Find the last member ID with this pattern in this society
    last_member = db.query(models.User).filter(
        models.User.society == society,
        models.User.member_id.like(prefix_pattern)
    ).order_by(models.User.member_id.desc()).first()
    
    if last_member:
        # Extract the number from the last ID (e.g., MEM-IRN-005 → 5)
        try:
            last_number = int(last_member.member_id.split('-')[2])
            next_number = last_number + 1
        except (IndexError, ValueError):
            # Fallback if format is unexpected
            next_number = 1
    else:
        # First member of this society
        next_number = 1
    
    # Format as MEM-PREFIX-XXX (e.g., MEM-IRN-001)
    member_id = f"MEM-{society_code}-{next_number:03d}"
    
    return {"member_id": member_id, "society": society, "society_code": society_code}


@router.post("/register", response_model=schemas.TokenOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("3/hour")  # Limit registration to 3 per hour per IP
def register(
    request: Request, 
    payload: schemas.RegisterRequest, 
    db: Session = Depends(get_db),
    background_tasks: BackgroundTasks = None
):
    # Duplicate checks
    if db.query(models.User).filter(models.User.email == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already registered.")
    if db.query(models.User).filter(models.User.member_id == payload.member_id).first():
        raise HTTPException(status_code=400, detail="Member ID already taken.")

    user = models.User(
        full_name  = payload.full_name,
        email      = payload.email.lower(),
        member_id  = payload.member_id,
        hashed_pw  = security.hash_password(payload.password),
        society    = payload.society,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    _seed_accounts(user, db)

    # Create token and return response IMMEDIATELY
    token = security.create_access_token(user.id)
    
    # Send welcome email in background AFTER response is sent
    if background_tasks:
        background_tasks.add_task(
            send_welcome_email,
            member_email=user.email,
            member_name=user.full_name,
            member_id=user.member_id,
            society=user.society
        )
    
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.post("/login", response_model=schemas.TokenOut)
@limiter.limit("5/minute")  # Limit login attempts to 5 per minute per IP
def login(request: Request, payload: schemas.LoginRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if not user or not security.verify_password(payload.password, user.hashed_pw):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")

    token = security.create_access_token(user.id)
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.post("/admin-login", response_model=schemas.TokenOut)
@limiter.limit("5/minute")  # Limit admin login attempts to 5 per minute per IP
def admin_login(request: Request, payload: schemas.LoginRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if not user or not security.verify_password(payload.password, user.hashed_pw):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    
    # Check if user is admin
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Access denied. Admin privileges required.")

    token = security.create_access_token(user.id)
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.get("/me", response_model=schemas.UserOut)
def me(current_user: models.User = Depends(security.get_current_user)):
    return schemas.UserOut.model_validate(current_user)


@router.get("/config/paystack-key")
def get_paystack_public_key():
    """
    Get Paystack public key for frontend.
    This allows us to keep the key in environment variables instead of hardcoding in JavaScript.
    """
    import os
    from dotenv import load_dotenv
    
    load_dotenv()
    
    return {
        "public_key": os.getenv("PAYSTACK_PUBLIC_KEY", "pk_test_f37e3630454917f07f93f6210db852e26de1e484")
    }


@router.put("/profile", response_model=schemas.UserOut)
def update_profile(
    payload: schemas.UpdateProfileRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    # Check email not taken by someone else
    existing = db.query(models.User).filter(
        models.User.email == payload.email.lower(),
        models.User.id    != current_user.id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already in use by another account.")

    current_user.full_name = payload.full_name
    current_user.email     = payload.email.lower()
    db.commit()
    db.refresh(current_user)
    return schemas.UserOut.model_validate(current_user)


@router.put("/change-password", response_model=schemas.UserOut)
def change_password(
    payload: schemas.ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(security.get_current_user),
):
    if not security.verify_password(payload.current_password, current_user.hashed_pw):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=400, detail="New password must be different from current password.")

    current_user.hashed_pw = security.hash_password(payload.new_password)
    db.commit()
    db.refresh(current_user)
    return schemas.UserOut.model_validate(current_user)

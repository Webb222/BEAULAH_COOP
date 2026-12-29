from fastapi import APIRouter, Depends, HTTPException, status, Request, BackgroundTasks
from sqlalchemy.orm import Session
from slowapi import Limiter
from slowapi.util import get_remote_address
import os
import requests
from datetime import datetime, timezone
from dotenv import load_dotenv

from database import get_db, SessionLocal
import models
import schemas
import security
from utils.email import send_welcome_email

load_dotenv()

router = APIRouter(prefix="/api/auth", tags=["auth"])
limiter = Limiter(key_func=get_remote_address)

PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")
PAYSTACK_API_URL = "https://api.paystack.co"


def _create_dva_for_user(user_id: int, user_email: str, user_name: str, user_phone: str = None):
    """
    Background task: Create Dedicated Virtual Account for new user.
    Runs after registration completes to avoid blocking the response.
    """
    db = SessionLocal()
    
    try:
        # Get user from database
        user = db.query(models.User).filter(models.User.id == user_id).first()
        
        if not user or user.dva_account_number:
            # User doesn't exist or already has DVA
            return
        
        # Prepare Paystack API request
        headers = {
            "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
            "Content-Type": "application/json"
        }
        
        # Split name for Paystack
        name_parts = user_name.split()
        first_name = name_parts[0] if name_parts else "Member"
        last_name = " ".join(name_parts[1:]) if len(name_parts) > 1 else "User"
        
        payload = {
            "email": user_email,
            "first_name": first_name,
            "last_name": last_name,
            "phone": user_phone or "+2348000000000",
            "preferred_bank": "wema-bank"
        }
        
        # Step 1: Create customer
        customer_response = requests.post(
            f"{PAYSTACK_API_URL}/customer",
            json=payload,
            headers=headers,
            timeout=15
        )
        
        if customer_response.status_code == 200:
            customer_data = customer_response.json()
            
            if customer_data.get("status"):
                customer_code = customer_data["data"]["customer_code"]
                
                # Step 2: Create DVA
                dva_response = requests.post(
                    f"{PAYSTACK_API_URL}/dedicated_account",
                    json={
                        "customer": customer_code,
                        "preferred_bank": "wema-bank"
                    },
                    headers=headers,
                    timeout=15
                )
                
                if dva_response.status_code == 200:
                    dva_data = dva_response.json()
                    
                    if dva_data.get("status"):
                        dva_info = dva_data["data"]
                        
                        # Save DVA to database
                        user.dva_account_number = dva_info["account_number"]
                        user.dva_bank_name = dva_info["bank"]["name"]
                        user.dva_account_name = dva_info["account_name"]
                        user.dva_customer_id = customer_code
                        user.dva_created_at = datetime.now(timezone.utc)
                        
                        db.commit()
                        
                        print(f"✅ DVA created for {user_email}: {dva_info['account_number']}")
                    else:
                        error_msg = dva_data.get("message", "Unknown error")
                        print(f"⚠️ DVA creation failed for {user_email}: {error_msg}")
                        print(f"   Full response: {dva_data}")
                        if "not been identified" in error_msg or dva_data.get("code") == "invalid_customer_code":
                            print(f"   → DVA feature not enabled on Paystack account")
                        else:
                            print(f"   → Error code: {dva_data.get('code')}")
                else:
                    print(f"⚠️ DVA API error for {user_email}: {dva_response.status_code}")
                    print(f"   Response text: {dva_response.text}")
                    if dva_response.status_code == 400:
                        try:
                            error_data = dva_response.json()
                            print(f"   Error details: {error_data}")
                            if error_data.get("code") == "invalid_customer_code":
                                print(f"   → DVA feature not enabled on Paystack account")
                        except:
                            pass
            else:
                print(f"⚠️ Customer creation failed for {user_email}: {customer_data.get('message')}")
        else:
            print(f"⚠️ Customer API error for {user_email}: {customer_response.status_code}")
            
    except Exception as e:
        print(f"❌ DVA creation error for {user_email}: {str(e)}")
    finally:
        db.close()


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
    
    # Background tasks after response
    if background_tasks:
        # Send welcome email in background AFTER response is sent
        background_tasks.add_task(
            send_welcome_email,
            member_email=user.email,
            member_name=user.full_name,
            member_id=user.member_id,
            society=user.society
        )
        
        # Create DVA (Dedicated Virtual Account) in background
        background_tasks.add_task(
            _create_dva_for_user,
            user_id=user.id,
            user_email=user.email,
            user_name=user.full_name,
            user_phone=user.phone_number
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


@router.get("/profile/dva")
def get_user_dva(
    current_user: models.User = Depends(security.get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get user's DVA account details.
    Returns null if DVA doesn't exist yet.
    """
    if not current_user.dva_account_number:
        return {
            "status": "not_activated",
            "account": None,
            "message": "Bank transfer account not activated yet"
        }
    
    return {
        "status": "active",
        "account": {
            "account_number": current_user.dva_account_number,
            "bank_name": current_user.dva_bank_name,
            "account_name": current_user.dva_account_name,
            "created_at": current_user.dva_created_at.isoformat() if current_user.dva_created_at else None
        },
        "message": "Transfer to this account for instant credit"
    }


@router.post("/profile/dva/activate")
def activate_dva(
    current_user: models.User = Depends(security.get_current_user),
    db: Session = Depends(get_db)
):
    """
    Activate DVA for existing users who don't have one yet.
    For new users, DVA is created automatically during registration.
    """
    # Check if already has DVA
    if current_user.dva_account_number:
        return {
            "status": "already_active",
            "account": {
                "account_number": current_user.dva_account_number,
                "bank_name": current_user.dva_bank_name,
                "account_name": current_user.dva_account_name,
            },
            "message": "Bank transfer account already activated"
        }
    
    # Create DVA immediately (not in background since user is waiting)
    headers = {
        "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json"
    }
    
    # Split name for Paystack
    name_parts = current_user.full_name.split()
    first_name = name_parts[0] if name_parts else "Member"
    last_name = " ".join(name_parts[1:]) if len(name_parts) > 1 else "User"
    
    try:
        # Step 1: Create customer (don't check if exists - always create fresh)
        # This ensures customer is created in correct environment (test vs live)
        payload = {
            "email": current_user.email,
            "first_name": first_name,
            "last_name": last_name,
            "phone": current_user.phone_number or "+2348000000000"
        }
        
        customer_response = requests.post(
            f"{PAYSTACK_API_URL}/customer",
            json=payload,
            headers=headers,
            timeout=15
        )
        
        customer_code = None
        
        if customer_response.status_code == 200:
            customer_data = customer_response.json()
            
            if customer_data.get("status"):
                customer_code = customer_data["data"]["customer_code"]
                print(f"✅ Created new customer: {customer_code}")
            else:
                raise HTTPException(
                    status_code=400,
                    detail=customer_data.get("message", "Failed to create customer")
                )
        elif customer_response.status_code == 400:
            # Customer might already exist in LIVE mode
            # Try to fetch it
            customer_data = customer_response.json()
            
            if "already exists" in customer_data.get("message", "").lower():
                # Fetch existing customer
                fetch_response = requests.get(
                    f"{PAYSTACK_API_URL}/customer/{current_user.email}",
                    headers=headers,
                    timeout=15
                )
                
                if fetch_response.status_code == 200:
                    fetch_data = fetch_response.json()
                    if fetch_data.get("status") and fetch_data.get("data"):
                        customer_code = fetch_data["data"]["customer_code"]
                        print(f"✅ Found existing customer: {customer_code}")
            
            if not customer_code:
                raise HTTPException(
                    status_code=400,
                    detail=customer_data.get("message", "Failed to create or fetch customer")
                )
        else:
            raise HTTPException(
                status_code=customer_response.status_code,
                detail=f"Customer API error: {customer_response.text}"
            )
        
        # Step 2: Create DVA for customer
        print(f"🔄 Attempting to create DVA for customer: {customer_code}")
        
        dva_response = requests.post(
            f"{PAYSTACK_API_URL}/dedicated_account",
            json={
                "customer": customer_code,
                "preferred_bank": "wema-bank"
            },
            headers=headers,
            timeout=15
        )
        
        print(f"📡 DVA API Response Status: {dva_response.status_code}")
        print(f"📡 DVA API Response Body: {dva_response.text}")
        
        if dva_response.status_code == 200:
            dva_data = dva_response.json()
            
            if dva_data.get("status"):
                dva_info = dva_data["data"]
                
                # Save DVA details
                current_user.dva_account_number = dva_info["account_number"]
                current_user.dva_bank_name = dva_info["bank"]["name"]
                current_user.dva_account_name = dva_info["account_name"]
                current_user.dva_customer_id = customer_code
                current_user.dva_created_at = datetime.now(timezone.utc)
                
                db.commit()
                db.refresh(current_user)
                
                return {
                    "status": "activated",
                    "account": {
                        "account_number": current_user.dva_account_number,
                        "bank_name": current_user.dva_bank_name,
                        "account_name": current_user.dva_account_name,
                        "created_at": current_user.dva_created_at.isoformat()
                    },
                    "message": "Bank transfer account activated successfully!"
                }
            else:
                # Check for specific error messages
                error_msg = dva_data.get("message", "Failed to create dedicated account")
                error_code = dva_data.get("code", "")
                
                if "not been identified" in error_msg or error_code == "invalid_customer_code":
                    raise HTTPException(
                        status_code=400,
                        detail="Dedicated Virtual Accounts (DVA) feature is not enabled on your Paystack account. Please contact Paystack support or enable DVA in your dashboard settings."
                    )
                
                raise HTTPException(
                    status_code=400,
                    detail=error_msg
                )
        else:
            # Parse error response
            try:
                error_data = dva_response.json()
                error_msg = error_data.get("message", "Unknown error")
                error_code = error_data.get("code", "")
                
                if "not been identified" in error_msg or error_code == "invalid_customer_code":
                    raise HTTPException(
                        status_code=503,
                        detail="⚠️ Dedicated Virtual Accounts (DVA) not enabled. Please enable DVA feature in your Paystack dashboard (Settings → Preferences) or contact Paystack support."
                    )
                
                raise HTTPException(
                    status_code=dva_response.status_code,
                    detail=f"DVA creation failed: {error_msg}"
                )
            except ValueError:
                raise HTTPException(
                    status_code=dva_response.status_code,
                    detail=f"DVA API error: {dva_response.text}"
                )
        
    except requests.exceptions.RequestException as e:
        print(f"❌ Request exception during DVA activation: {str(e)}")
        print(f"   Exception type: {type(e).__name__}")
        if hasattr(e, 'response') and e.response is not None:
            print(f"   Response status: {e.response.status_code}")
            print(f"   Response body: {e.response.text}")
        raise HTTPException(
            status_code=503,
            detail=f"Failed to activate account: {str(e)}"
        )
    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ Unexpected exception during DVA activation: {str(e)}")
        print(f"   Exception type: {type(e).__name__}")
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=500,
            detail=f"Unexpected error: {str(e)}"
        )


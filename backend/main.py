from fastapi import FastAPI
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
# from slowapi import Limiter, _rate_limit_exceeded_handler  # Temporarily disabled
# from slowapi.util import get_remote_address
# from slowapi.errors import RateLimitExceeded
import os

from database import engine, SessionLocal
import models
import security

# Create all tables
models.Base.metadata.create_all(bind=engine)

from routers import auth, transactions, dashboard, loans, withdrawals, admin, webhooks, notifications, payment_verification, dva, dva_webhook

app = FastAPI(
    title="Coop Union API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc"
)

app.add_middleware(ProxyHeadersMiddleware, trusted_hosts=["*"])
# ── Rate Limiting ─────────────────────────────────────────────────────────────
# Protect against brute force and DOS attacks
# Temporarily disabled - slowapi module not installed
# limiter = Limiter(key_func=get_remote_address)
# app.state.limiter = limiter
# app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ── Performance Middleware ────────────────────────────────────────────────────
# Compress responses to reduce transfer size
app.add_middleware(GZipMiddleware, minimum_size=1000)

# ── CORS ──────────────────────────────────────────────────────────────────────
# Production-ready CORS configuration
import os
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:8000,http://127.0.0.1:8000,https://localhost,capacitor://localhost,http://localhost"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # ✅ Allow all origins for mobile app compatibility
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"]
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(transactions.router)
app.include_router(dashboard.router)
app.include_router(loans.router)
app.include_router(withdrawals.router)
app.include_router(admin.router)
app.include_router(webhooks.router)  # ✅ Paystack webhooks
app.include_router(notifications.router)  # ✅ Notification system
app.include_router(payment_verification.router)  # ✅ Payment verification/revalidation
app.include_router(dva.router)  # ✅ DVA (Dedicated Virtual Account) management
app.include_router(dva_webhook.router)  # ✅ DVA webhook handler

# ── Serve frontend static files ───────────────────────────────────────────────
# Updated for new folder structure (frontend/ directory)
FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))

# Mount static directories
app.mount("/css",   StaticFiles(directory=os.path.join(FRONTEND_DIR, "css")),   name="css")
app.mount("/js",    StaticFiles(directory=os.path.join(FRONTEND_DIR, "js")),    name="js")
app.mount("/pages", StaticFiles(directory=os.path.join(FRONTEND_DIR, "pages")), name="pages")

# Mount root frontend files (images, etc.)
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")

# Serve specific files from frontend root
@app.get("/app_logo.jpg", include_in_schema=False)
def serve_logo():
    return FileResponse(os.path.join(FRONTEND_DIR, "app_logo.jpg"))

@app.get("/dashboard.html", include_in_schema=False)  
def serve_dashboard_html():
    return FileResponse(os.path.join(FRONTEND_DIR, "dashboard.html"))

# Serve landing page at root
@app.get("/", include_in_schema=False)
def serve_landing():
    landing_path = os.path.join(FRONTEND_DIR, "landing.html")
    return FileResponse(landing_path)

# Serve dashboard at /dashboard
@app.get("/dashboard", include_in_schema=False)
def serve_dashboard():
    dashboard_path = os.path.join(FRONTEND_DIR, "dashboard.html")
    return FileResponse(dashboard_path)

# Serve login page
@app.get("/login", include_in_schema=False)
def serve_login():
    login_path = os.path.join(FRONTEND_DIR, "pages", "login.html")
    return FileResponse(login_path)

# Serve admin login page  
@app.get("/admin-login", include_in_schema=False)
def serve_admin_login():
    admin_login_path = os.path.join(FRONTEND_DIR, "pages", "admin-login.html")
    return FileResponse(admin_login_path)

# Serve admin dashboard
@app.get("/admin", include_in_schema=False)
def serve_admin_dashboard():
    admin_path = os.path.join(FRONTEND_DIR, "pages", "admin.html")
    return FileResponse(admin_path)

# Serve user registration page
@app.get("/register", include_in_schema=False)
def serve_register():
    register_path = os.path.join(FRONTEND_DIR, "pages", "register.html")
    return FileResponse(register_path)

@app.get("/test")
def test_endpoint():
    return {"status": "working", "message": "ngrok is connected!", "frontend_dir": FRONTEND_DIR}

@app.get("/simple", include_in_schema=False)
def serve_simple():
    """Ultra-simple test page"""
    return FileResponse(path=os.path.join(FRONTEND_DIR, "test.html"), media_type="text/html")

@app.get("/mobile-test", include_in_schema=False)
def serve_mobile_test():
    """Mobile brand test page"""
    return FileResponse(path=os.path.join(FRONTEND_DIR, "mobile-test.html"), media_type="text/html")


# ── Demo account seed ─────────────────────────────────────────────────────────
def seed_demo():
    db = SessionLocal()
    try:
        exists = db.query(models.User).filter(models.User.email == "demo@demo.com").first()
        if not exists:
            user = models.User(
                full_name  = "Demo User",
                email      = "demo@demo.com",
                member_id  = "MEM-000",
                hashed_pw  = security.hash_password("demo"),
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            # Only create accounts for members (not admins)
            for module in models.ModuleType:
                db.add(models.Account(user_id=user.id, module=module, balance=0.0))
            db.commit()
    finally:
        db.close()

seed_demo()

# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    # Use PORT from environment (Railway) or default to 8000 for local
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)

"""
Bridge Tender — Python FastAPI Backend
Supports SQLite (local) / PostgreSQL (production via DATABASE_URL),
optional Firebase Firestore mirroring, Email OTP (HTTPS API via Brevo/Resend or SMTP),
strict Pydantic validation, 2.5% USD fee ledger, whitelisting, sealed bids, and feedback.
"""

import json
import os
import random
import re
import smtplib
import socket
import ssl
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from email.message import EmailMessage
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, validator
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
)
from sqlalchemy.orm import Session, declarative_base, relationship, sessionmaker

# Load environment variables from .env
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./bridgetender.db")
FOUNDER_PASSCODE = os.getenv("FOUNDER_PASSCODE", "founder2026")

# Email Delivery Config (HTTPS API preferred to avoid blocked SMTP ports 465/587)
EMAIL_API_PROVIDER = os.getenv("EMAIL_API_PROVIDER", "").strip().lower()
EMAIL_API_URL = os.getenv("EMAIL_API_URL", "").strip()
EMAIL_API_KEY = os.getenv("EMAIL_API_KEY", "").strip()

SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", SMTP_USER).strip()

# ============================================================================
# DATABASE SETUP (SQLAlchemy)
# ============================================================================
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# Optional Firebase Firestore sync
firestore_client = None
cred_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
if cred_path and os.path.exists(cred_path):
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        if not firebase_admin._apps:
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred)
        firestore_client = firestore.client()
    except Exception:
        firestore_client = None


def sync_to_firestore(collection: str, doc_id: str, payload: Dict[str, Any]) -> None:
    """Optional cloud mirror to Firebase Firestore if credentials are configured."""
    if not firestore_client:
        return
    try:
        firestore_client.collection(collection).document(doc_id).set(payload, merge=True)
    except Exception:
        pass


# ============================================================================
# SQL MODELS (TABLES)
# ============================================================================
class UserAccountModel(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    full_name = Column(String(200), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(50), nullable=True)
    password = Column(String(255), nullable=False)
    account_type = Column(String(64), default="Visitor", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class EmailOtpModel(Base):
    __tablename__ = "email_otps"

    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String(255), index=True, nullable=False)
    purpose = Column(String(32), nullable=False)  # REGISTER | FORGOT_PASSWORD
    otp_code = Column(String(6), nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class CompanyModel(Base):
    __tablename__ = "companies"

    id = Column(String(64), primary_key=True, index=True)
    company_name = Column(String(200), nullable=False)
    domain_category = Column(String(32), nullable=False)
    sub_domain = Column(String(160), nullable=False)
    company_email = Column(String(255), unique=True, index=True, nullable=False)
    hr_email = Column(String(255), nullable=False)
    contact_number = Column(String(50), nullable=False)
    password = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class ProjectModel(Base):
    __tablename__ = "projects"

    id = Column(String(64), primary_key=True, index=True)
    client_name = Column(String(200), nullable=False)
    domain_category = Column(String(32), nullable=False)
    sub_domain = Column(String(160), nullable=False)
    client_email = Column(String(255), index=True, nullable=False)
    client_contact = Column(String(50), nullable=False)
    password = Column(String(255), nullable=False)
    project_title = Column(String(255), nullable=False)
    project_summary = Column(Text, nullable=False)
    budget_usd = Column(Float, nullable=False)
    duration = Column(String(80), nullable=False)
    deadline = Column(String(32), nullable=False)
    is_paid = Column(Boolean, default=False, nullable=False)
    payment_details_json = Column(Text, nullable=True)
    awarded_company_id = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    bids = relationship("BidModel", back_populates="project", cascade="all, delete-orphan")


class ProjectCompanyAccessModel(Base):
    __tablename__ = "project_company_access"
    __table_args__ = (UniqueConstraint("project_id", "company_id", name="uq_proj_comp"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    project_id = Column(String(64), ForeignKey("projects.id"), index=True, nullable=False)
    company_id = Column(String(64), ForeignKey("companies.id"), index=True, nullable=False)
    is_allowed = Column(Boolean, default=False, nullable=False)
    has_paid_fee = Column(Boolean, default=False, nullable=False)
    txn_id = Column(String(64), nullable=True)
    fee_usd = Column(Float, nullable=True)


class BidModel(Base):
    __tablename__ = "bids"

    id = Column(String(64), primary_key=True, index=True)
    project_id = Column(String(64), ForeignKey("projects.id"), index=True, nullable=False)
    company_id = Column(String(64), ForeignKey("companies.id"), index=True, nullable=False)
    company_name = Column(String(200), nullable=False)
    amount_usd = Column(Float, nullable=False)
    timeline = Column(String(120), nullable=False)
    proposal_note = Column(Text, nullable=True)
    submitted_at = Column(DateTime, default=datetime.utcnow)

    project = relationship("ProjectModel", back_populates="bids")


class RevenueLedgerModel(Base):
    __tablename__ = "revenue_ledger"

    id = Column(String(64), primary_key=True, index=True)
    transaction_id = Column(String(64), unique=True, index=True, nullable=False)
    payer_name = Column(String(200), nullable=False)
    payer_role = Column(String(64), nullable=False)
    project_id = Column(String(64), nullable=False)
    description = Column(String(255), nullable=False)
    amount_usd = Column(Float, nullable=False)
    payment_method = Column(String(160), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class FeedbackModel(Base):
    __tablename__ = "feedbacks"

    id = Column(String(64), primary_key=True, index=True)
    sender_name = Column(String(200), nullable=False)
    sender_email = Column(String(255), nullable=False)
    user_role = Column(String(64), nullable=False)
    category = Column(String(120), nullable=False)
    rating = Column(Integer, default=5, nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ============================================================================
# CREDENTIAL & INPUT VALIDATION HELPERS
# ============================================================================
ALLOWED_DOMAINS = {"IT", "Pharma", "Civil"}

BLOCKED_EMAIL_DOMAINS = {
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "icloud.com",
    "rediffmail.com",
    "protonmail.com",
    "email.com",
    "test.com",
    "example.com",
    "mailinator.com",
    "tempmail.com",
    "yopmail.com",
}

FAKE_ONLY_EMAIL_DOMAINS = {
    "email.com",
    "test.com",
    "example.com",
    "mailinator.com",
    "tempmail.com",
    "yopmail.com",
    "fake.com",
}


def validate_text_name(value: str, label: str = "name") -> str:
    clean = (value or "").strip()
    if len(clean) < 2 or not re.search(r"[a-zA-Z]", clean):
        raise ValueError(f"Please enter a valid {label} (at least 2 characters).")
    if clean.lower() in {"test", "abc", "asdf", "qwerty", "demo", "null", "none"}:
        raise ValueError(f"Please enter a real {label}, not a placeholder.")
    return clean


def validate_general_email(email: str) -> str:
    clean = (email or "").strip().lower()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$", clean):
        raise ValueError("Incorrect email. Please enter a valid email address.")
    domain = clean.split("@")[1]
    if domain in FAKE_ONLY_EMAIL_DOMAINS:
        raise ValueError("Disposable or fake email domains are not allowed.")
    return clean


def validate_registered_email(email: str, check_dns: bool = True) -> str:
    clean = validate_general_email(email)
    domain = clean.split("@")[1]
    if domain in BLOCKED_EMAIL_DOMAINS:
        raise ValueError(
            "Incorrect email. Please enter a valid official business mail ID (no free webmail)."
        )
    if check_dns:
        try:
            socket.getaddrinfo(domain, None)
        except Exception:
            raise ValueError(f"Email domain '{domain}' could not be verified on DNS.")
    return clean


def validate_phone_number(phone: str) -> str:
    clean = (phone or "").strip()
    digits = re.sub(r"\D", "", clean)
    if clean.startswith("+91") and len(digits) == 12:
        local = digits[2:]
        if not re.match(r"^[6-9]\d{9}$", local):
            raise ValueError("For India (+91), enter a valid 10-digit mobile number starting with 6–9.")
    elif len(digits) < 7 or len(digits) > 15:
        raise ValueError("Please enter a valid phone number (7–15 digits).")
    return clean


def validate_strong_password(password: str) -> str:
    pwd = password or ""
    if (
        len(pwd) < 8
        or not re.search(r"[A-Z]", pwd)
        or not re.search(r"[a-z]", pwd)
        or not re.search(r"\d", pwd)
        or not re.search(r"[^A-Za-z0-9]", pwd)
    ):
        raise ValueError(
            "Password must be 8+ characters with uppercase, lowercase, a number, and a special character."
        )
    return pwd


def validate_deadline_date(date_str: str) -> str:
    clean = (date_str or "").strip()
    try:
        dt = datetime.strptime(clean, "%Y-%m-%d").date()
    except ValueError:
        raise ValueError("Deadline must be in YYYY-MM-DD format.")
    if dt < datetime.utcnow().date():
        raise ValueError("Deadline must be today or a future date.")
    return clean


def calc_fee_usd(budget: float) -> float:
    return round(float(budget) * 0.025, 2)


# ============================================================================
# EMAIL OTP DELIVERY (HTTPS API OR SMTP)
# ============================================================================
def _send_via_https_api(recipient_email: str, subject: str, body_text: str) -> None:
    """Send OTP email over HTTPS (port 443) using Brevo or Resend when SMTP ports are blocked."""
    provider = EMAIL_API_PROVIDER or ("brevo" if "brevo.com" in EMAIL_API_URL else "resend")
    if provider == "brevo":
        endpoint = EMAIL_API_URL or "https://api.brevo.com/v3/smtp/email"
        payload = {
            "sender": {"email": SMTP_FROM_EMAIL, "name": "Bridge Tender"},
            "to": [{"email": recipient_email}],
            "subject": subject,
            "textContent": body_text,
        }
        headers = {
            "Content-Type": "application/json",
            "api-key": EMAIL_API_KEY,
        }
    else:
        endpoint = EMAIL_API_URL or "https://api.resend.com/emails"
        payload = {
            "from": f"Bridge Tender <{SMTP_FROM_EMAIL}>",
            "to": [recipient_email],
            "subject": subject,
            "text": body_text,
        }
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {EMAIL_API_KEY}",
        }

    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=502,
                    detail=f"Email API returned HTTP {resp.status} while sending OTP.",
                )
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="ignore")
        raise HTTPException(
            status_code=502,
            detail=f"Email API failed ({exc.code}): {err_body or exc.reason}",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to send OTP via HTTPS Email API: {str(exc)}",
        )


def send_otp_email(recipient_email: str, otp_code: str, purpose: str) -> bool:
    """
    Send a 6-digit OTP email strictly to the user's inbox via HTTPS Email API or SMTP (.env).
    Raises an HTTPException if not configured or if delivery fails.
    """
    subject = (
        "Bridge Tender — Email Verification OTP"
        if purpose == "REGISTER"
        else "Bridge Tender — Password Reset OTP"
    )
    body_text = (
        f"Hello,\n\nYour Bridge Tender 6-digit OTP code is: {otp_code}\n\n"
        f"This code expires in 10 minutes. Do not share it with anyone.\n\n"
        f"— Bridge Tender Security Team"
    )

    if EMAIL_API_KEY and SMTP_FROM_EMAIL:
        _send_via_https_api(recipient_email, subject, body_text)
        return True

    if not SMTP_USER or not SMTP_PASSWORD:
        raise HTTPException(
            status_code=500,
            detail="Email OTP service is not configured. Add EMAIL_API_KEY or SMTP credentials to .env.",
        )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Bridge Tender <{SMTP_FROM_EMAIL}>"
    msg["To"] = recipient_email
    msg.set_content(body_text)

    try:
        if SMTP_PORT == 465:
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, context=context, timeout=15) as server:
                server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
                server.ehlo()
                server.starttls(context=ssl.create_default_context())
                server.ehlo()
                server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(msg)
        return True
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=(
                f"Failed to deliver OTP email to {recipient_email}: {str(exc)}. "
                "Check your .env SMTP settings or network/firewall ports 465/587."
            ),
        )


# ============================================================================
# PYDANTIC SCHEMAS
# ============================================================================
class OtpSendRequest(BaseModel):
    email: str
    purpose: str = "REGISTER"  # REGISTER | FORGOT_PASSWORD
    requireBusinessEmail: bool = False


class OtpVerifyRequest(BaseModel):
    email: str
    purpose: str = "REGISTER"
    otpCode: str


class AuthRegisterRequest(BaseModel):
    firstName: str
    lastName: str
    email: str
    phone: Optional[str] = ""
    password: str
    accountType: str = "Visitor"

    @validator("firstName")
    def _v_first(cls, v):
        return validate_text_name(v, "first name")

    @validator("lastName")
    def _v_last(cls, v):
        return validate_text_name(v, "last name")

    @validator("email")
    def _v_email(cls, v):
        return validate_general_email(v)

    @validator("password")
    def _v_pass(cls, v):
        return validate_strong_password(v)


class AuthLoginRequest(BaseModel):
    email: str
    password: str


class ResetPasswordRequest(BaseModel):
    email: str
    newPassword: str

    @validator("email")
    def _v_email(cls, v):
        return validate_general_email(v)

    @validator("newPassword")
    def _v_pass(cls, v):
        return validate_strong_password(v)


class CompanyCreate(BaseModel):
    companyName: str
    domainCategory: str
    subDomain: str
    companyEmail: str
    hrEmail: str
    contactNumber: str
    password: str

    @validator("companyName")
    def _v_name(cls, v):
        return validate_text_name(v, "company name")

    @validator("domainCategory")
    def _v_dom(cls, v):
        if v not in ALLOWED_DOMAINS:
            raise ValueError("domainCategory must be IT, Pharma, or Civil.")
        return v

    @validator("companyEmail")
    def _v_cemail(cls, v):
        return validate_registered_email(v, check_dns=True)

    @validator("hrEmail")
    def _v_hremail(cls, v):
        return validate_registered_email(v, check_dns=True)

    @validator("contactNumber")
    def _v_phone(cls, v):
        return validate_phone_number(v)

    @validator("password")
    def _v_pass(cls, v):
        return validate_strong_password(v)


class ProjectCreate(BaseModel):
    clientName: str
    domainCategory: str
    subDomain: str
    clientEmail: str
    clientContact: str
    projectTitle: str
    projectSummary: str
    budget: float = Field(..., gt=0)
    duration: str
    deadline: str
    password: str

    @validator("clientName")
    def _v_cname(cls, v):
        return validate_text_name(v, "client name")

    @validator("domainCategory")
    def _v_dom(cls, v):
        if v not in ALLOWED_DOMAINS:
            raise ValueError("domainCategory must be IT, Pharma, or Civil.")
        return v

    @validator("clientEmail")
    def _v_email(cls, v):
        return validate_registered_email(v, check_dns=True)

    @validator("clientContact")
    def _v_phone(cls, v):
        return validate_phone_number(v)

    @validator("projectTitle")
    def _v_title(cls, v):
        clean = (v or "").strip()
        if len(clean) < 5:
            raise ValueError("Project title must be at least 5 characters.")
        return clean

    @validator("projectSummary")
    def _v_summary(cls, v):
        clean = (v or "").strip()
        if len(clean) < 15:
            raise ValueError("Project summary must be at least 15 characters.")
        return clean

    @validator("deadline")
    def _v_deadline(cls, v):
        return validate_deadline_date(v)

    @validator("password")
    def _v_pass(cls, v):
        return validate_strong_password(v)


class PaymentRequest(BaseModel):
    type: str  # CLIENT_TENDER | COMPANY_WINNER_FEE | COMPANY_BID_ENTRY
    projectId: str
    companyId: Optional[str] = None
    method: str = "PayPal App (USD)"


class WhitelistRequest(BaseModel):
    companyId: str
    isAllowed: bool


class BidRequest(BaseModel):
    companyId: str
    amount: float = Field(..., gt=0)
    timeline: str
    proposalNote: Optional[str] = ""


class AwardRequest(BaseModel):
    companyId: str


class FeedbackCreate(BaseModel):
    senderName: str
    senderEmail: str
    userRole: str = "Visitor"
    category: str = "Platform Experience"
    rating: int = Field(5, ge=1, le=5)
    message: str

    @validator("senderName")
    def _v_sname(cls, v):
        return validate_text_name(v, "sender name")

    @validator("senderEmail")
    def _v_semail(cls, v):
        return validate_general_email(v)

    @validator("message")
    def _v_msg(cls, v):
        clean = (v or "").strip()
        if len(clean) < 5:
            raise ValueError("Feedback message must be at least 5 characters.")
        return clean


# ============================================================================
# FASTAPI APPLICATION & CORS
# ============================================================================
app = FastAPI(title="Bridge Tender Python API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def health_check():
    db_mode = (
        "postgresql_sql"
        if DATABASE_URL.startswith("postgres")
        else ("sqlite_local" if DATABASE_URL.startswith("sqlite") else "custom_sql")
    )
    return {
        "service": "Bridge Tender Python FastAPI Backend",
        "status": "running",
        "databaseMode": db_mode,
        "firestoreSync": firestore_client is not None,
        "timestamp": datetime.utcnow().isoformat(),
    }


def _serialize_company(c: CompanyModel, paid_project_ids: List[str]) -> Dict[str, Any]:
    return {
        "id": c.id,
        "companyName": c.company_name,
        "domainCategory": c.domain_category,
        "subDomain": c.sub_domain,
        "companyEmail": c.company_email,
        "hrEmail": c.hr_email,
        "contactNumber": c.contact_number,
        "paidProjectIds": paid_project_ids,
        "createdAt": c.created_at.isoformat() if c.created_at else None,
    }


def _serialize_project(
    p: ProjectModel, allowed_ids: List[str], bids: List[BidModel]
) -> Dict[str, Any]:
    return {
        "id": p.id,
        "clientName": p.client_name,
        "domainCategory": p.domain_category,
        "subDomain": p.sub_domain,
        "clientEmail": p.client_email,
        "clientContact": p.client_contact,
        "projectTitle": p.project_title,
        "projectSummary": p.project_summary,
        "budget": p.budget_usd,
        "duration": p.duration,
        "deadline": p.deadline,
        "isPaid": p.is_paid,
        "paymentDetails": json.loads(p.payment_details_json) if p.payment_details_json else None,
        "allowedCompanyIds": allowed_ids,
        "awardedCompanyId": p.awarded_company_id,
        "bids": [
            {
                "id": b.id,
                "companyId": b.company_id,
                "companyName": b.company_name,
                "amount": b.amount_usd,
                "timeline": b.timeline,
                "proposalNote": b.proposal_note or "",
                "submittedAt": b.submitted_at.isoformat() if b.submitted_at else None,
            }
            for b in bids
        ],
        "createdAt": p.created_at.isoformat() if p.created_at else None,
    }


@app.get("/api/portal-state")
def get_portal_state(db: Session = Depends(get_db)):
    companies = db.query(CompanyModel).order_by(CompanyModel.created_at.desc()).all()
    projects = db.query(ProjectModel).order_by(ProjectModel.created_at.desc()).all()
    access_rows = db.query(ProjectCompanyAccessModel).all()
    feedbacks = db.query(FeedbackModel).order_by(FeedbackModel.created_at.desc()).all()

    paid_by_company: Dict[str, List[str]] = {}
    allowed_by_project: Dict[str, List[str]] = {}
    for row in access_rows:
        if row.is_allowed:
            allowed_by_project.setdefault(row.project_id, []).append(row.company_id)
        if row.has_paid_fee:
            paid_by_company.setdefault(row.company_id, []).append(row.project_id)

    return {
        "companies": [_serialize_company(c, paid_by_company.get(c.id, [])) for c in companies],
        "projects": [
            _serialize_project(p, allowed_by_project.get(p.id, []), p.bids) for p in projects
        ],
        "feedbacks": [
            {
                "id": f.id,
                "senderName": f.sender_name,
                "senderEmail": f.sender_email,
                "userRole": f.user_role,
                "category": f.category,
                "rating": f.rating,
                "message": f.message,
                "createdAt": f.created_at.isoformat() if f.created_at else None,
            }
            for f in feedbacks
        ],
    }


# ============================================================================
# AUTH & EMAIL OTP ENDPOINTS
# ============================================================================
@app.post("/api/auth/send-otp")
def send_otp(payload: OtpSendRequest, db: Session = Depends(get_db)):
    clean_email = (
        validate_registered_email(payload.email, check_dns=True)
        if payload.requireBusinessEmail
        else validate_general_email(payload.email)
    )
    purpose = payload.purpose.upper()

    if purpose == "FORGOT_PASSWORD":
        exists = (
            db.query(UserAccountModel).filter(UserAccountModel.email == clean_email).first()
            or db.query(CompanyModel).filter(CompanyModel.company_email == clean_email).first()
            or db.query(ProjectModel).filter(ProjectModel.client_email == clean_email).first()
        )
        if not exists:
            raise HTTPException(
                status_code=404, detail="No registered account found with this email ID."
            )

    otp_code = f"{random.randint(100000, 999999)}"
    expires_at = datetime.utcnow() + timedelta(minutes=10)

    record = EmailOtpModel(
        email=clean_email,
        purpose=purpose,
        otp_code=otp_code,
        is_verified=False,
        expires_at=expires_at,
    )
    db.add(record)
    db.commit()

    send_otp_email(clean_email, otp_code, purpose)

    return {"sent": True, "email": clean_email, "purpose": purpose}


@app.post("/api/auth/verify-otp")
def verify_otp(payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    purpose = payload.purpose.upper()
    code = payload.otpCode.strip()

    row = (
        db.query(EmailOtpModel)
        .filter(
            EmailOtpModel.email == clean_email,
            EmailOtpModel.purpose == purpose,
        )
        .order_by(EmailOtpModel.created_at.desc())
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="No OTP requested for this email.")
    if datetime.utcnow() > row.expires_at:
        raise HTTPException(status_code=400, detail="OTP has expired. Please request a new one.")
    if row.otp_code != code:
        raise HTTPException(status_code=400, detail="Invalid OTP code.")

    row.is_verified = True
    db.commit()
    return {"verified": True, "email": clean_email}


@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register_account(payload: AuthRegisterRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.lower()
    existing = db.query(UserAccountModel).filter(UserAccountModel.email == clean_email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    verified_otp = (
        db.query(EmailOtpModel)
        .filter(
            EmailOtpModel.email == clean_email,
            EmailOtpModel.purpose == "REGISTER",
            EmailOtpModel.is_verified.is_(True),
        )
        .order_by(EmailOtpModel.created_at.desc())
        .first()
    )
    if not verified_otp:
        raise HTTPException(status_code=400, detail="Please verify your email with OTP first.")

    user = UserAccountModel(
        id=f"USER-{int(datetime.utcnow().timestamp() * 1000)}",
        first_name=payload.firstName,
        last_name=payload.lastName,
        full_name=f"{payload.firstName} {payload.lastName}".strip(),
        email=clean_email,
        phone=payload.phone or "",
        password=payload.password,
        account_type=payload.accountType,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    result = {
        "id": user.id,
        "fullName": user.full_name,
        "email": user.email,
        "accountType": user.account_type,
    }
    sync_to_firestore("users", user.id, result)
    return result


@app.post("/api/auth/login")
def login(payload: AuthLoginRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()

    user = db.query(UserAccountModel).filter(UserAccountModel.email == clean_email).first()
    if user:
        if user.password != payload.password:
            raise HTTPException(status_code=401, detail="Incorrect password.")
        return {
            "user": {
                "id": user.id,
                "fullName": user.full_name,
                "email": user.email,
                "accountType": user.account_type,
            }
        }

    comp = db.query(CompanyModel).filter(CompanyModel.company_email == clean_email).first()
    if comp:
        if comp.password != payload.password:
            raise HTTPException(status_code=401, detail="Incorrect password.")
        return {
            "user": {
                "id": comp.id,
                "fullName": comp.company_name,
                "email": comp.company_email,
                "accountType": "Registered Company",
            }
        }

    proj = db.query(ProjectModel).filter(ProjectModel.client_email == clean_email).first()
    if proj:
        if proj.password != payload.password:
            raise HTTPException(status_code=401, detail="Incorrect password.")
        return {
            "user": {
                "id": proj.id,
                "fullName": proj.client_name,
                "email": proj.client_email,
                "accountType": "Project Client",
            }
        }

    raise HTTPException(status_code=404, detail="No registered account found with this mail ID.")


@app.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.lower()
    verified_otp = (
        db.query(EmailOtpModel)
        .filter(
            EmailOtpModel.email == clean_email,
            EmailOtpModel.purpose == "FORGOT_PASSWORD",
            EmailOtpModel.is_verified.is_(True),
            EmailOtpModel.expires_at > datetime.utcnow(),
        )
        .order_by(EmailOtpModel.created_at.desc())
        .first()
    )
    if not verified_otp:
        raise HTTPException(status_code=400, detail="Please verify your password reset OTP first.")

    updated = False
    user = db.query(UserAccountModel).filter(UserAccountModel.email == clean_email).first()
    if user:
        if user.password == payload.newPassword:
            raise HTTPException(
                status_code=400,
                detail="New password cannot be the same as your previous password.",
            )
        user.password = payload.newPassword
        updated = True

    comp = db.query(CompanyModel).filter(CompanyModel.company_email == clean_email).first()
    if comp:
        if comp.password == payload.newPassword:
            raise HTTPException(
                status_code=400,
                detail="New password cannot be the same as your previous password.",
            )
        comp.password = payload.newPassword
        updated = True

    projects = db.query(ProjectModel).filter(ProjectModel.client_email == clean_email).all()
    for p in projects:
        if p.password == payload.newPassword:
            raise HTTPException(
                status_code=400,
                detail="New password cannot be the same as your previous password.",
            )
        p.password = payload.newPassword
        updated = True

    if not updated:
        raise HTTPException(status_code=404, detail="No registered account found.")

    db.query(EmailOtpModel).filter(
        EmailOtpModel.email == clean_email,
        EmailOtpModel.purpose == "FORGOT_PASSWORD",
    ).delete()

    db.commit()
    return {"updated": True, "email": clean_email}

# ============================================================================
# COMPANIES, PROJECTS, PAYMENTS, WHITELIST, BIDS & AWARD
# ============================================================================
@app.post("/api/companies", status_code=status.HTTP_201_CREATED)
def create_company(payload: CompanyCreate, db: Session = Depends(get_db)):
    exists = (
        db.query(CompanyModel)
        .filter(CompanyModel.company_email == payload.companyEmail)
        .first()
    )
    if exists:
        raise HTTPException(
            status_code=409, detail="A company with this official email is already registered."
        )

    comp = CompanyModel(
        id=f"COMP-{int(datetime.utcnow().timestamp() * 1000)}",
        company_name=payload.companyName,
        domain_category=payload.domainCategory,
        sub_domain=payload.subDomain,
        company_email=payload.companyEmail,
        hr_email=payload.hrEmail,
        contact_number=payload.contactNumber,
        password=payload.password,
    )
    db.add(comp)
    db.commit()
    db.refresh(comp)

    data = _serialize_company(comp, [])
    sync_to_firestore("companies", comp.id, data)
    return data


@app.post("/api/projects", status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    proj = ProjectModel(
        id=f"PROJ-{int(datetime.utcnow().timestamp() * 1000)}",
        client_name=payload.clientName,
        domain_category=payload.domainCategory,
        sub_domain=payload.subDomain,
        client_email=payload.clientEmail,
        client_contact=payload.clientContact,
        password=payload.password,
        project_title=payload.projectTitle,
        project_summary=payload.projectSummary,
        budget_usd=float(payload.budget),
        duration=payload.duration,
        deadline=payload.deadline,
        is_paid=False,
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)

    data = _serialize_project(proj, [], [])
    sync_to_firestore("projects", proj.id, data)
    return data


@app.post("/api/payments/five-percent")
def process_fee_payment(payload: PaymentRequest, db: Session = Depends(get_db)):
    proj = db.query(ProjectModel).filter(ProjectModel.id == payload.projectId).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found.")

    fee_usd = calc_fee_usd(proj.budget_usd)
    txn_id = f"TXN-{random.randint(100000, 999999)}"

    if payload.type == "CLIENT_TENDER":
        proj.is_paid = True
        proj.payment_details_json = json.dumps(
            {"transactionId": txn_id, "amountPaid": fee_usd, "method": payload.method}
        )
        ledger = RevenueLedgerModel(
            id=f"REV-{int(datetime.utcnow().timestamp() * 1000)}",
            transaction_id=txn_id,
            payer_name=proj.client_name,
            payer_role="Client",
            project_id=proj.id,
            description=f"2.5% Client Tender Hosting Fee ({proj.project_title})",
            amount_usd=fee_usd,
            payment_method=payload.method,
        )
        db.add(ledger)
        db.commit()
        return {"transactionId": txn_id, "amountUSD": fee_usd, "status": "PAID"}

    if payload.type in {"COMPANY_WINNER_FEE", "COMPANY_BID_ENTRY"}:
        if not payload.companyId:
            raise HTTPException(status_code=400, detail="companyId is required.")
        comp = db.query(CompanyModel).filter(CompanyModel.id == payload.companyId).first()
        if not comp:
            raise HTTPException(status_code=404, detail="Company not found.")
        if proj.awarded_company_id != comp.id:
            raise HTTPException(
                status_code=403,
                detail="Only the awarded winning company pays the 2.5% USD winner fee.",
            )

        access = (
            db.query(ProjectCompanyAccessModel)
            .filter(
                ProjectCompanyAccessModel.project_id == proj.id,
                ProjectCompanyAccessModel.company_id == comp.id,
            )
            .first()
        )
        if not access:
            access = ProjectCompanyAccessModel(
                project_id=proj.id, company_id=comp.id, is_allowed=True
            )
            db.add(access)
        access.has_paid_fee = True
        access.txn_id = txn_id
        access.fee_usd = fee_usd

        ledger = RevenueLedgerModel(
            id=f"REV-{int(datetime.utcnow().timestamp() * 1000)}",
            transaction_id=txn_id,
            payer_name=comp.company_name,
            payer_role="Winning Company",
            project_id=proj.id,
            description=f"2.5% Winning Company Project Fee ({proj.project_title})",
            amount_usd=fee_usd,
            payment_method=payload.method,
        )
        db.add(ledger)
        db.commit()
        return {"transactionId": txn_id, "amountUSD": fee_usd, "status": "PAID"}

    raise HTTPException(status_code=400, detail="Invalid payment type.")


@app.post("/api/projects/{project_id}/whitelist")
def whitelist_company(project_id: str, payload: WhitelistRequest, db: Session = Depends(get_db)):
    proj = db.query(ProjectModel).filter(ProjectModel.id == project_id).first()
    comp = db.query(CompanyModel).filter(CompanyModel.id == payload.companyId).first()
    if not proj or not comp:
        raise HTTPException(status_code=404, detail="Project or company not found.")

    access = (
        db.query(ProjectCompanyAccessModel)
        .filter(
            ProjectCompanyAccessModel.project_id == project_id,
            ProjectCompanyAccessModel.company_id == payload.companyId,
        )
        .first()
    )
    if not access:
        access = ProjectCompanyAccessModel(
            project_id=project_id,
            company_id=payload.companyId,
            is_allowed=payload.isAllowed,
        )
        db.add(access)
    else:
        access.is_allowed = payload.isAllowed
    db.commit()
    return {"projectId": project_id, "companyId": payload.companyId, "isAllowed": payload.isAllowed}


@app.post("/api/projects/{project_id}/bids")
def submit_bid(project_id: str, payload: BidRequest, db: Session = Depends(get_db)):
    proj = db.query(ProjectModel).filter(ProjectModel.id == project_id).first()
    comp = db.query(CompanyModel).filter(CompanyModel.id == payload.companyId).first()
    if not proj or not comp:
        raise HTTPException(status_code=404, detail="Project or company not found.")
    if proj.awarded_company_id:
        raise HTTPException(status_code=409, detail="This tender is already closed.")

    access = (
        db.query(ProjectCompanyAccessModel)
        .filter(
            ProjectCompanyAccessModel.project_id == project_id,
            ProjectCompanyAccessModel.company_id == payload.companyId,
            ProjectCompanyAccessModel.is_allowed.is_(True),
        )
        .first()
    )
    if not access:
        raise HTTPException(
            status_code=403, detail="Company is not whitelisted to bid on this tender."
        )

    existing_bid = (
        db.query(BidModel)
        .filter(BidModel.project_id == project_id, BidModel.company_id == payload.companyId)
        .first()
    )
    if existing_bid:
        existing_bid.amount_usd = float(payload.amount)
        existing_bid.timeline = payload.timeline
        existing_bid.proposal_note = payload.proposalNote or ""
        existing_bid.submitted_at = datetime.utcnow()
        bid = existing_bid
    else:
        bid = BidModel(
            id=f"BID-{int(datetime.utcnow().timestamp() * 1000)}",
            project_id=project_id,
            company_id=comp.id,
            company_name=comp.company_name,
            amount_usd=float(payload.amount),
            timeline=payload.timeline,
            proposal_note=payload.proposalNote or "",
        )
        db.add(bid)

    db.commit()
    db.refresh(bid)
    return {
        "id": bid.id,
        "projectId": bid.project_id,
        "companyId": bid.company_id,
        "amount": bid.amount_usd,
        "timeline": bid.timeline,
    }


@app.post("/api/projects/{project_id}/award")
def award_tender(project_id: str, payload: AwardRequest, db: Session = Depends(get_db)):
    proj = db.query(ProjectModel).filter(ProjectModel.id == project_id).first()
    comp = db.query(CompanyModel).filter(CompanyModel.id == payload.companyId).first()
    if not proj or not comp:
        raise HTTPException(status_code=404, detail="Project or company not found.")

    proj.awarded_company_id = comp.id
    db.commit()
    return {"projectId": proj.id, "awardedCompanyId": comp.id, "awardedCompanyName": comp.company_name}


# ============================================================================
# FEEDBACK & PRIVATE FOUNDER REVENUE ENDPOINTS
# ============================================================================
@app.get("/api/feedback")
def list_feedback(db: Session = Depends(get_db)):
    rows = db.query(FeedbackModel).order_by(FeedbackModel.created_at.desc()).all()
    return [
        {
            "id": f.id,
            "senderName": f.sender_name,
            "senderEmail": f.sender_email,
            "userRole": f.user_role,
            "category": f.category,
            "rating": f.rating,
            "message": f.message,
            "createdAt": f.created_at.isoformat() if f.created_at else None,
        }
        for f in rows
    ]


@app.post("/api/feedback", status_code=status.HTTP_201_CREATED)
def submit_feedback(payload: FeedbackCreate, db: Session = Depends(get_db)):
    fb = FeedbackModel(
        id=f"FB-{int(datetime.utcnow().timestamp() * 1000)}",
        sender_name=payload.senderName,
        sender_email=payload.senderEmail,
        user_role=payload.userRole,
        category=payload.category,
        rating=payload.rating,
        message=payload.message,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return {
        "id": fb.id,
        "senderName": fb.sender_name,
        "senderEmail": fb.sender_email,
        "userRole": fb.user_role,
        "category": fb.category,
        "rating": fb.rating,
        "message": fb.message,
        "createdAt": fb.created_at.isoformat() if fb.created_at else None,
    }


@app.get("/api/founder/revenue")
def get_founder_revenue(
    x_founder_passcode: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if x_founder_passcode != FOUNDER_PASSCODE:
        raise HTTPException(status_code=401, detail="Invalid founder passcode.")

    txs = db.query(RevenueLedgerModel).order_by(RevenueLedgerModel.created_at.desc()).all()
    total_usd = round(sum(float(t.amount_usd) for t in txs), 2)
    return {
        "totalRevenueUSD": total_usd,
        "transactions": [
            {
                "id": t.id,
                "transactionId": t.transaction_id,
                "payerName": t.payer_name,
                "payerRole": t.payer_role,
                "projectId": t.project_id,
                "description": t.description,
                "amountUSD": t.amount_usd,
                "paymentMethod": t.payment_method,
                "createdAt": t.created_at.isoformat() if t.created_at else None,
            }
            for t in txs
        ],
    }

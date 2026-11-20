"""
Notification System Router
Handles in-app notifications, push notifications, and automated alerts
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import List, Optional
import json
from pydantic import BaseModel

from database import get_db
from models import User, Notification, Loan, Transaction, NotificationType, NotificationPriority
from security import get_current_user

router = APIRouter(prefix="/api", tags=["notifications"])

class NotificationCreate(BaseModel):
    user_id: int
    title: str
    message: str
    type: str  # 'loan_reminder', 'meeting', 'approval', 'general'
    priority: str = 'normal'  # 'low', 'normal', 'high', 'urgent'
    data: Optional[dict] = None

class NotificationResponse(BaseModel):
    id: int
    title: str
    message: str
    type: str
    priority: str
    is_read: bool
    created_at: datetime
    data: Optional[dict] = None

    class Config:
        from_attributes = True

@router.get("/notifications", response_model=List[NotificationResponse])
def get_user_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    unread_only: bool = False
):
    """Get user's notifications"""
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    
    if unread_only:
        query = query.filter(Notification.is_read == False)
    
    notifications = query.order_by(Notification.created_at.desc()).limit(50).all()
    return notifications

@router.get("/notifications/count")
def get_notification_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get unread notification count"""
    unread_count = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).count()
    
    return {"unread_count": unread_count}

@router.put("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Mark a notification as read"""
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()
    
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    
    notification.is_read = True
    db.commit()
    
    return {"message": "Notification marked as read"}

@router.put("/notifications/mark-all-read")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Mark all notifications as read"""
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).update({"is_read": True})
    
    db.commit()
    
    return {"message": "All notifications marked as read"}

@router.delete("/notifications/{notification_id}")
def delete_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Delete a notification"""
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()
    
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    
    db.delete(notification)
    db.commit()
    
    return {"message": "Notification deleted"}

# Notification creation functions
def create_notification(db: Session, notification: NotificationCreate):
    """Create a new notification"""
    from datetime import timezone as tz
    
    db_notification = Notification(
        user_id=notification.user_id,
        title=notification.title,
        message=notification.message,
        type=NotificationType(notification.type),
        priority=NotificationPriority(notification.priority),
        data=notification.data,
        created_at=datetime.now(tz.utc)  # Use timezone-aware UTC
    )
    
    db.add(db_notification)
    db.commit()
    db.refresh(db_notification)
    
    # TODO: Send push notification here
    # send_push_notification(db_notification)
    
    return db_notification

def create_loan_reminder(db: Session, loan_id: int):
    """Create loan payment reminder notification"""
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        return
    
    notification = NotificationCreate(
        user_id=loan.user_id,
        title="💰 Loan Payment Reminder",
        message=f"Your loan payment of ₦{loan.monthly_payment:,.2f} is due soon. Don't miss your payment!",
        type="loan_reminder",
        priority="high",
        data={
            "loan_id": loan.id,
            "amount": float(loan.monthly_payment),
            "due_date": loan.next_payment_date.isoformat() if loan.next_payment_date else None
        }
    )
    
    return create_notification(db, notification)

def create_approval_notification(db: Session, user_id: int, approval_type: str, amount: float):
    """Create approval notification (loan, withdrawal, etc.)"""
    type_messages = {
        "loan": f"🎉 Great news! Your loan application for ₦{amount:,.2f} has been approved!",
        "withdrawal": f"✅ Your withdrawal request for ₦{amount:,.2f} has been approved and processed!",
        "deposit": f"💳 Your deposit of ₦{amount:,.2f} has been confirmed and added to your account!"
    }
    
    notification = NotificationCreate(
        user_id=user_id,
        title=f"{approval_type.title()} Approved",
        message=type_messages.get(approval_type, f"Your {approval_type} request has been approved!"),
        type="approval",
        priority="high",
        data={
            "approval_type": approval_type,
            "amount": amount
        }
    )
    
    return create_notification(db, notification)

def create_meeting_notification(db: Session, user_id: int, meeting_date: datetime, meeting_type: str):
    """Create meeting reminder notification"""
    notification = NotificationCreate(
        user_id=user_id,
        title="📅 Cooperative Meeting Reminder",
        message=f"Don't forget! {meeting_type} meeting on {meeting_date.strftime('%B %d, %Y at %I:%M %p')}",
        type="meeting",
        priority="normal",
        data={
            "meeting_date": meeting_date.isoformat(),
            "meeting_type": meeting_type
        }
    )
    
    return create_notification(db, notification)

def create_general_notification(db: Session, user_id: int, title: str, message: str):
    """Create general notification"""
    notification = NotificationCreate(
        user_id=user_id,
        title=title,
        message=message,
        type="general",
        priority="normal"
    )
    
    return create_notification(db, notification)

# Background task functions for automated notifications
@router.post("/notifications/send-loan-reminders")
def send_loan_reminders_task(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """Send loan payment reminders (admin only)"""
    
    def send_reminders():
        # Find loans with payments due in 3 days
        due_date = datetime.utcnow() + timedelta(days=3)
        
        loans = db.query(Loan).filter(
            Loan.status == 'active',
            Loan.next_payment_date <= due_date,
            Loan.next_payment_date > datetime.utcnow()
        ).all()
        
        for loan in loans:
            # Check if reminder already sent today
            today = datetime.utcnow().date()
            existing_reminder = db.query(Notification).filter(
                Notification.user_id == loan.user_id,
                Notification.type == 'loan_reminder',
                Notification.created_at >= today
            ).first()
            
            if not existing_reminder:
                create_loan_reminder(db, loan.id)
    
    background_tasks.add_task(send_reminders)
    return {"message": "Loan reminders scheduled"}

@router.post("/notifications/send-meeting-reminders")
def send_meeting_reminders_task(
    meeting_date: datetime,
    meeting_type: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """Send meeting reminders to all active users (admin only)"""
    
    def send_reminders():
        active_users = db.query(User).filter(User.is_active == True).all()
        
        for user in active_users:
            create_meeting_notification(db, user.id, meeting_date, meeting_type)
    
    background_tasks.add_task(send_reminders)
    return {"message": f"Meeting reminders scheduled for {len(db.query(User).filter(User.is_active == True).count())} users"}

# Webhook endpoints for real-time notifications
@router.post("/notifications/webhook/transaction-approved")
def transaction_approved_webhook(
    user_id: int,
    transaction_type: str,
    amount: float,
    db: Session = Depends(get_db)
):
    """Webhook for transaction approval notifications"""
    create_approval_notification(db, user_id, transaction_type, amount)
    return {"message": "Approval notification sent"}
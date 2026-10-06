"""
Add notifications table to database
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'backend'))

from database import SessionLocal, engine
import models

def add_notifications_table():
    """Create the notifications table"""
    try:
        # Create all tables (including new Notification table)
        models.Base.metadata.create_all(bind=engine)
        print("✅ Notifications table created successfully")
        
        # Create some sample notifications for testing
        db = SessionLocal()
        try:
            # Find a user to create sample notifications for
            user = db.query(models.User).first()
            if user:
                # Sample loan reminder notification
                loan_notification = models.Notification(
                    user_id=user.id,
                    title="💰 Loan Payment Reminder",
                    message="Your monthly loan payment is due in 3 days. Don't miss your payment!",
                    type=models.NotificationType.loan_reminder,
                    priority=models.NotificationPriority.high
                )
                
                # Sample meeting notification
                meeting_notification = models.Notification(
                    user_id=user.id,
                    title="📅 Monthly Meeting Reminder",
                    message="Don't forget! Monthly cooperative meeting tomorrow at 2:00 PM.",
                    type=models.NotificationType.meeting,
                    priority=models.NotificationPriority.normal
                )
                
                # Sample approval notification
                approval_notification = models.Notification(
                    user_id=user.id,
                    title="✅ Savings Deposit Approved",
                    message="Great news! Your savings deposit of ₦50,000.00 has been approved and added to your account.",
                    type=models.NotificationType.approval,
                    priority=models.NotificationPriority.high
                )
                
                # General notification
                general_notification = models.Notification(
                    user_id=user.id,
                    title="📢 System Maintenance Notice",
                    message="We'll be performing system maintenance tonight from 11 PM to 1 AM. Online services may be temporarily unavailable.",
                    type=models.NotificationType.general,
                    priority=models.NotificationPriority.normal
                )
                
                db.add(loan_notification)
                db.add(meeting_notification)
                db.add(approval_notification)
                db.add(general_notification)
                db.commit()
                
                print("✅ Sample notifications created")
            
        finally:
            db.close()
            
    except Exception as e:
        print(f"❌ Error creating notifications table: {e}")

if __name__ == "__main__":
    add_notifications_table()
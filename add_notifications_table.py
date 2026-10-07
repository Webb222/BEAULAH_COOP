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
        
        print("✅ Ready for real notifications")
            
    except Exception as e:
        print(f"❌ Error creating notifications table: {e}")

if __name__ == "__main__":
    add_notifications_table()
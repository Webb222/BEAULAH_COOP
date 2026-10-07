#!/usr/bin/env python3
"""
Clear all existing dummy notifications from the database
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'backend'))

from database import SessionLocal
import models

def clear_notifications():
    """Clear all notifications from the database"""
    
    try:
        db = SessionLocal()
        
        # Count existing notifications
        count_before = db.query(models.Notification).count()
        
        print(f"📊 Found {count_before} notifications in database")
        
        if count_before > 0:
            # Clear all notifications
            db.query(models.Notification).delete()
            db.commit()
            
            # Verify deletion
            count_after = db.query(models.Notification).count()
            
            print(f"🗑️  Deleted {count_before - count_after} notifications")
            print(f"✅ Database now has {count_after} notifications")
        else:
            print("✅ No notifications to clear")
        
        db.close()
        
    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    print("🧹 Clearing dummy notifications...")
    clear_notifications()
    print("🎉 Done! Restart the app to see clean notifications.")
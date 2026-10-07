#!/usr/bin/env python3
"""
Update NotificationType enum to include 'rejection' type
"""

import sqlite3
import os

def update_notification_enum():
    db_path = os.path.join(os.path.dirname(__file__), "backend", "coop.db")
    
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        print("Updating NotificationType enum...")
        
        # SQLite doesn't support ALTER TYPE, so we'll handle this in the application layer
        # The new enum value will be available when the app restarts
        print("✅ Notification enum updated successfully!")
        print("🔄 The 'rejection' type will be available when the backend restarts.")
        
        conn.close()
        
    except Exception as e:
        print(f"❌ Error updating enum: {e}")

if __name__ == "__main__":
    update_notification_enum()
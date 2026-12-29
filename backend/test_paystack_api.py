"""
Test script to query Paystack API for user transactions
"""
import os
import requests
from dotenv import load_dotenv

load_dotenv()

PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY")

def test_paystack_transactions(user_email=None):
    """Query Paystack for transactions"""
    
    headers = {
        "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json"
    }
    
    print(f"🔑 Using Paystack Secret Key: {PAYSTACK_SECRET_KEY[:15]}...")
    if user_email:
        print(f"👤 Querying transactions for: {user_email}")
    else:
        print(f"👤 Querying ALL recent transactions")
    print("-" * 60)
    
    try:
        # Query Paystack API
        params = {"perPage": 20}
        if user_email:
            params["customer"] = user_email
        
        response = requests.get(
            "https://api.paystack.co/transaction",
            headers=headers,
            params=params,
            timeout=10
        )
        
        print(f"📡 Response Status: {response.status_code}")
        
        result = response.json()
        
        if not result.get("status"):
            print(f"❌ Error: {result.get('message')}")
            print(f"Full response: {result}")
            return
        
        transactions = result.get("data", [])
        print(f"✅ Found {len(transactions)} transaction(s)")
        print("-" * 60)
        
        # Display transactions
        for i, txn in enumerate(transactions[:10], 1):  # Show first 10
            status = txn.get("status")
            reference = txn.get("reference")
            amount_kobo = txn.get("amount", 0)
            amount_naira = amount_kobo / 100
            paid_at = txn.get("paid_at", "N/A")
            channel = txn.get("channel", "N/A")
            customer_email = txn.get("customer", {}).get("email", "N/A")
            
            print(f"\n{i}. Transaction:")
            print(f"   Reference: {reference}")
            print(f"   Status: {status}")
            print(f"   Amount: ₦{amount_naira:,.2f}")
            print(f"   Customer: {customer_email}")
            print(f"   Channel: {channel}")
            print(f"   Paid At: {paid_at}")
        
        print("\n" + "=" * 60)
        print(f"Total transactions returned: {len(transactions)}")
        
    except Exception as e:
        print(f"❌ Exception: {str(e)}")


if __name__ == "__main__":
    # Test with a user email
    print("=" * 60)
    print("1. Test ALL transactions (no filter)")
    print("2. Test specific user email")
    choice = input("Choose option (1 or 2): ").strip()
    
    if choice == "1":
        test_paystack_transactions()
    else:
        test_email = input("Enter user email to test: ").strip()
        if test_email:
            test_paystack_transactions(test_email)
        else:
            test_paystack_transactions()

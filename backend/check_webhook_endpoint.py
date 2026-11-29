"""
Test if the webhook endpoint is accessible
"""
import requests
import json

def test_webhook_endpoint():
    """Test if webhook endpoint is reachable."""
    print("\n" + "="*80)
    print("🧪 TESTING WEBHOOK ENDPOINT")
    print("="*80)
    
    # Test local endpoint
    url = "http://127.0.0.1:8000/api/webhooks/paystack"
    
    print(f"\n1. Testing endpoint: {url}")
    
    # Create a fake Paystack payload
    fake_payload = {
        "event": "charge.success",
        "data": {
            "reference": "TEST_123456789",
            "amount": 20000,  # ₦200 in kobo
            "status": "success",
            "customer": {
                "email": "demo@demo.com"
            }
        }
    }
    
    try:
        # Try to reach the endpoint (will fail signature check but that's ok)
        response = requests.post(
            url,
            json=fake_payload,
            headers={
                "Content-Type": "application/json",
                "X-Paystack-Signature": "fake_signature_for_testing"
            },
            timeout=5
        )
        
        print(f"   Status Code: {response.status_code}")
        print(f"   Response: {response.text}")
        
        if response.status_code == 401:
            print("\n   ✅ Endpoint is reachable (401 = signature check failed, which is expected)")
            print("   This means the backend is running and webhooks CAN reach it locally.")
        elif response.status_code == 200:
            print("\n   ⚠️  Endpoint accepted the fake signature (security issue!)")
        else:
            print(f"\n   ⚠️  Unexpected response: {response.status_code}")
    
    except requests.exceptions.ConnectionError:
        print("\n   ❌ CONNECTION FAILED - Backend is not running or not accessible")
        print("   Make sure uvicorn is running on port 8000")
    except Exception as e:
        print(f"\n   ❌ Error: {e}")
    
    print("\n" + "="*80)
    print("💡 NEXT STEPS:")
    print("="*80)
    print("\nIf endpoint is reachable locally but Paystack webhooks aren't working:")
    print("1. Check if you're using localhost/127.0.0.1 as webhook URL")
    print("2. Paystack CANNOT reach localhost - you need a public URL")
    print("3. Use ngrok, localtunnel, or deploy to a public server")
    print("\nTo use ngrok:")
    print("   1. Download: https://ngrok.com/download")
    print("   2. Run: ngrok http 8000")
    print("   3. Copy the HTTPS URL (e.g., https://abc123.ngrok.io)")
    print("   4. Set in Paystack: https://abc123.ngrok.io/api/webhooks/paystack")
    print()

if __name__ == "__main__":
    test_webhook_endpoint()

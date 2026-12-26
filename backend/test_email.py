"""
Quick test script to verify Resend API email sending works
Run this to test: python test_email.py
"""
import os
from dotenv import load_dotenv
from utils.email import send_welcome_email, send_loan_approval_email

# Load environment variables
load_dotenv()

def test_welcome_email():
    """Test welcome email"""
    print("Testing welcome email...")
    success = send_welcome_email(
        member_email="arielyehuda85@gmail.com",  # Send to yourself for testing
        member_name="Test Member",
        member_id="MEM-TEST-001",
        society="Test Society"
    )
    if success:
        print("✅ Welcome email sent successfully!")
    else:
        print("❌ Failed to send welcome email")
    return success


def test_loan_approval_email():
    """Test loan approval email"""
    print("\nTesting loan approval email...")
    success = send_loan_approval_email(
        member_email="arielyehuda85@gmail.com",
        member_name="Test Member",
        loan_amount=50000.00,
        loan_type="Emergency Loan"
    )
    if success:
        print("✅ Loan approval email sent successfully!")
    else:
        print("❌ Failed to send loan approval email")
    return success


if __name__ == "__main__":
    print("=" * 50)
    print("Email System Test (Resend API)")
    print("=" * 50)
    
    # Check if Resend API key is configured
    resend_api_key = os.getenv("RESEND_API_KEY")
    
    if not resend_api_key:
        print("❌ RESEND_API_KEY not configured in .env file")
        print("Make sure RESEND_API_KEY is set")
        exit(1)
    
    print(f"Using Resend API key: {resend_api_key[:10]}...")
    print()
    
    # Run tests
    test1 = test_welcome_email()
    test2 = test_loan_approval_email()
    
    print("\n" + "=" * 50)
    if test1 and test2:
        print("✅ All email tests passed!")
        print("Check your inbox: arielyehuda85@gmail.com")
    else:
        print("❌ Some email tests failed")
        print("Check the error messages above")
    print("=" * 50)

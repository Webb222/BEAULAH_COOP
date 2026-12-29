"""
Email utility for sending notifications via Resend API
More reliable than SMTP and works on cloud platforms like Railway
"""
import resend
import os
from typing import Optional
import logging

logger = logging.getLogger(__name__)


def send_email(
    to_email: str,
    subject: str,
    body_html: str,
    body_text: Optional[str] = None
) -> bool:
    """
    Send email via Resend API
    
    Args:
        to_email: Recipient email address
        subject: Email subject
        body_html: HTML content of the email
        body_text: Plain text fallback (optional)
    
    Returns:
        bool: True if email sent successfully, False otherwise
    """
    try:
        # Get API key from environment (fetch each time, not at module load)
        api_key = os.getenv("RESEND_API_KEY")
        sender_email = os.getenv("SENDER_EMAIL", "onboarding@resend.dev")
        
        if not api_key:
            logger.error("RESEND_API_KEY not configured in environment variables")
            return False
        
        # Set API key for this request
        resend.api_key = api_key
        
        # TEMPORARY: In testing mode, send all emails to verified address
        # TODO: Verify domain at resend.com/domains to send to any email
        actual_recipient = to_email
        testing_mode = os.getenv("ENVIRONMENT") == "production"  # Resend free tier restriction
        
        if testing_mode:
            # Send to verified email but add note in subject
            to_email = "arielyehuda85@gmail.com"
            subject = f"[FOR: {actual_recipient}] {subject}"
            # Add note to email body
            body_html = f"""
            <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin-bottom: 20px;">
                <strong>⚠️ Testing Mode:</strong> This email was intended for <strong>{actual_recipient}</strong>
                <br><small>Verify a domain at resend.com/domains to send to real users</small>
            </div>
            {body_html}
            """
        
        # Send email via Resend API
        params = {
            "from": f"Beulah Cooperative <{sender_email}>",
            "to": [to_email],
            "subject": subject,
            "html": body_html,
        }
        
        # Add plain text version if provided
        if body_text:
            if testing_mode:
                body_text = f"[FOR: {actual_recipient}]\n\n{body_text}"
            params["text"] = body_text
        
        response = resend.Emails.send(params)
        
        logger.info(f"Email sent successfully to {to_email} (intended for {actual_recipient}, ID: {response.get('id', 'unknown')})")
        return True
        
    except Exception as e:
        logger.error(f"Failed to send email to {to_email}: {str(e)}")
        return False


def send_welcome_email(member_email: str, member_name: str, member_id: str, society: str) -> bool:
    """Send welcome email to new member"""
    subject = "Welcome to Beulah Cooperative Society! 🎉"
    
    html_body = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #2563eb, #1e40af); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }}
            .info-box {{ background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2563eb; }}
            .button {{ display: inline-block; padding: 12px 30px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }}
            .footer {{ text-align: center; margin-top: 30px; color: #6b7280; font-size: 14px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🏦 Welcome to Beulah Cooperative!</h1>
            </div>
            <div class="content">
                <h2>Hello {member_name}!</h2>
                <p>Congratulations! Your membership has been successfully created.</p>
                
                <div class="info-box">
                    <h3>Your Membership Details:</h3>
                    <p><strong>Member ID:</strong> {member_id}</p>
                    <p><strong>Society:</strong> {society}</p>
                    <p><strong>Email:</strong> {member_email}</p>
                </div>
                
                <p>You can now:</p>
                <ul>
                    <li>✅ Make share contributions</li>
                    <li>✅ Apply for loans</li>
                    <li>✅ Manage savings and deposits</li>
                    <li>✅ View transaction history</li>
                </ul>
                
                <a href="https://web-production-963eceac.up.railway.app/pages/login.html" class="button">
                    Login to Dashboard
                </a>
                
                <div class="footer">
                    <p>Building Financial Freedom Together</p>
                    <p>Need help? Contact your society administrator</p>
                </div>
            </div>
        </div>
    </body>
    </html>
    """
    
    text_body = f"""
    Welcome to Beulah Cooperative Society!
    
    Hello {member_name}!
    
    Congratulations! Your membership has been successfully created.
    
    Your Membership Details:
    - Member ID: {member_id}
    - Society: {society}
    - Email: {member_email}
    
    You can now make share contributions, apply for loans, manage savings and deposits, and view transaction history.
    
    Login at: https://web-production-963eceac.up.railway.app/pages/login.html
    
    Building Financial Freedom Together
    """
    
    return send_email(member_email, subject, html_body, text_body)


def send_loan_approval_email(member_email: str, member_name: str, loan_amount: float, loan_type: str) -> bool:
    """Send loan approval notification"""
    subject = "✅ Your Loan Application Has Been Approved!"
    
    html_body = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }}
            .success-box {{ background: #d1fae5; border-left: 4px solid #10b981; padding: 20px; border-radius: 8px; margin: 20px 0; }}
            .amount {{ font-size: 32px; font-weight: bold; color: #10b981; margin: 20px 0; }}
            .button {{ display: inline-block; padding: 12px 30px; background: #10b981; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }}
            .footer {{ text-align: center; margin-top: 30px; color: #6b7280; font-size: 14px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎉 Loan Approved!</h1>
            </div>
            <div class="content">
                <h2>Great News, {member_name}!</h2>
                <p>Your loan application has been approved by the administrator.</p>
                
                <div class="success-box">
                    <h3>Loan Details:</h3>
                    <p><strong>Loan Type:</strong> {loan_type}</p>
                    <div class="amount">₦{loan_amount:,.2f}</div>
                    <p><strong>Status:</strong> <span style="color: #10b981;">✅ Approved</span></p>
                </div>
                
                <p>The loan amount will be processed and disbursed according to your society's guidelines.</p>
                
                <a href="https://web-production-963eceac.up.railway.app/pages/loans.html" class="button">
                    View Loan Details
                </a>
                
                <div class="footer">
                    <p>Beulah Cooperative Society</p>
                    <p>Building Financial Freedom Together</p>
                </div>
            </div>
        </div>
    </body>
    </html>
    """
    
    text_body = f"""
    Loan Approved!
    
    Great News, {member_name}!
    
    Your loan application has been approved by the administrator.
    
    Loan Details:
    - Loan Type: {loan_type}
    - Amount: ₦{loan_amount:,.2f}
    - Status: Approved
    
    The loan amount will be processed and disbursed according to your society's guidelines.
    
    View details at: https://web-production-963eceac.up.railway.app/pages/loans.html
    
    Beulah Cooperative Society
    """
    
    return send_email(member_email, subject, html_body, text_body)


def send_loan_rejection_email(member_email: str, member_name: str, loan_amount: float, loan_type: str, reason: Optional[str] = None) -> bool:
    """Send loan rejection notification"""
    subject = "Update on Your Loan Application"
    
    rejection_reason = reason if reason else "Please contact your society administrator for more information."
    
    html_body = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #ef4444, #dc2626); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }}
            .info-box {{ background: #fee2e2; border-left: 4px solid #ef4444; padding: 20px; border-radius: 8px; margin: 20px 0; }}
            .button {{ display: inline-block; padding: 12px 30px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }}
            .footer {{ text-align: center; margin-top: 30px; color: #6b7280; font-size: 14px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>Loan Application Update</h1>
            </div>
            <div class="content">
                <h2>Hello {member_name},</h2>
                <p>We regret to inform you that your loan application has not been approved at this time.</p>
                
                <div class="info-box">
                    <h3>Application Details:</h3>
                    <p><strong>Loan Type:</strong> {loan_type}</p>
                    <p><strong>Requested Amount:</strong> ₦{loan_amount:,.2f}</p>
                    <p><strong>Status:</strong> <span style="color: #ef4444;">❌ Not Approved</span></p>
                    <p><strong>Reason:</strong> {rejection_reason}</p>
                </div>
                
                <p>You may reapply after addressing the concerns or contact your society administrator for guidance.</p>
                
                <a href="https://web-production-963eceac.up.railway.app/pages/loans.html" class="button">
                    View Loan History
                </a>
                
                <div class="footer">
                    <p>Beulah Cooperative Society</p>
                    <p>Building Financial Freedom Together</p>
                </div>
            </div>
        </div>
    </body>
    </html>
    """
    
    text_body = f"""
    Loan Application Update
    
    Hello {member_name},
    
    We regret to inform you that your loan application has not been approved at this time.
    
    Application Details:
    - Loan Type: {loan_type}
    - Requested Amount: ₦{loan_amount:,.2f}
    - Status: Not Approved
    - Reason: {rejection_reason}
    
    You may reapply after addressing the concerns or contact your society administrator for guidance.
    
    Beulah Cooperative Society
    """
    
    return send_email(member_email, subject, html_body, text_body)


def send_withdrawal_status_email(member_email: str, member_name: str, amount: float, account_type: str, status: str, reason: Optional[str] = None) -> bool:
    """Send withdrawal request status notification"""
    is_approved = status.lower() == "approved"
    subject = f"{'✅ Withdrawal Approved' if is_approved else 'Withdrawal Request Update'}"
    
    header_color = "#10b981" if is_approved else "#ef4444"
    bg_color = "#d1fae5" if is_approved else "#fee2e2"
    status_icon = "✅" if is_approved else "❌"
    
    # Pre-calculate strings to avoid backslashes in f-strings
    approval_message = "The funds will be processed according to your society's disbursement schedule."
    rejection_message = "Please contact your society administrator for more information."
    disbursement_text = approval_message if is_approved else rejection_message
    
    reason_html = f'<p><strong>Note:</strong> {reason}</p>' if reason else ''
    reason_text = f'- Note: {reason}' if reason else ''
    
    html_body = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: {header_color}; color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }}
            .info-box {{ background: {bg_color}; border-left: 4px solid {header_color}; padding: 20px; border-radius: 8px; margin: 20px 0; }}
            .amount {{ font-size: 32px; font-weight: bold; color: {header_color}; margin: 20px 0; }}
            .button {{ display: inline-block; padding: 12px 30px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }}
            .footer {{ text-align: center; margin-top: 30px; color: #6b7280; font-size: 14px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>{status_icon} Withdrawal {status}</h1>
            </div>
            <div class="content">
                <h2>Hello {member_name},</h2>
                <p>Your withdrawal request has been {status.lower()}.</p>
                
                <div class="info-box">
                    <h3>Withdrawal Details:</h3>
                    <p><strong>Account:</strong> {account_type}</p>
                    <div class="amount">₦{amount:,.2f}</div>
                    <p><strong>Status:</strong> <span style="color: {header_color};">{status_icon} {status}</span></p>
                    {reason_html}
                </div>
                
                <p>{disbursement_text}</p>
                
                <a href="https://web-production-963eceac.up.railway.app/pages/{account_type.lower()}.html" class="button">
                    View Account
                </a>
                
                <div class="footer">
                    <p>Beulah Cooperative Society</p>
                    <p>Building Financial Freedom Together</p>
                </div>
            </div>
        </div>
    </body>
    </html>
    """
    
    text_body = f"""
    Withdrawal {status}
    
    Hello {member_name},
    
    Your withdrawal request has been {status.lower()}.
    
    Withdrawal Details:
    - Account: {account_type}
    - Amount: ₦{amount:,.2f}
    - Status: {status}
    {reason_text}
    
    {disbursement_text}
    
    Beulah Cooperative Society
    """
    
    return send_email(member_email, subject, html_body, text_body)

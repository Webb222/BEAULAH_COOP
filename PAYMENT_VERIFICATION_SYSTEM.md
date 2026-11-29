# Payment Verification & Revalidation System

## Problem Solved
Users initiate payments via Paystack but sometimes:
1. Close the app before clicking "I've sent the money"
2. Lose internet connection during payment
3. Payment succeeds on Paystack but webhook fails/delays
4. Browser crashes or they navigate away

Result: **Money sent but not credited to their account!**

## Solution: Dual-Track Payment Recording

### Track 1: Paystack Webhook (Primary)
- Paystack server calls `/api/webhooks/paystack` when payment succeeds
- Backend automatically credits user account
- Creates transaction record
- **This is the main flow and works 95% of the time**

### Track 2: Manual Verification (Backup)
- Frontend stores payment reference in `localStorage` when initiated
- User clicks **"Verify Pending Payments"** button
- System checks Paystack API directly for payment status
- If successful and not yet recorded, credits account immediately
- **This catches the 5% edge cases**

## How It Works

### 1. Payment Initiation (Frontend)
```javascript
// When user initiates payment
const reference = 'SAVINGS_123456789';
storePendingPayment(reference, 'savings', 5000);

// Open Paystack popup
PaystackPop.setup({
    reference: reference,
    // ...
});
```

### 2. Automatic Webhook (Backend)
```python
# Paystack calls this automatically
@router.post("/webhooks/paystack")
async def paystack_webhook():
    # Verify signature
    # Credit user account
    # Create transaction
    return {"status": "success"}
```

### 3. Manual Verification (User-Triggered)
```javascript
// User clicks "Verify Payments" button
showVerificationModal(); // Shows pending payments

// User clicks verify on specific payment
verifyPayment(reference); // Calls backend

// Backend queries Paystack API
POST /api/payments/verify
{
  "reference": "SAVINGS_123456789"
}
```

### 4. Backend Verification Endpoint
```python
@router.post("/payments/verify")
async def verify_payment():
    # 1. Check if already processed (idempotency)
    # 2. Query Paystack API for payment status
    # 3. If successful and not recorded, credit account
    # 4. Create transaction
    # 5. Return result
```

## Ledger Design

### Transaction Recording
Every payment creates TWO records:

1. **Account Balance Update**
   - `accounts` table updated
   - User's balance increases
   - Row-level locking prevents race conditions

2. **Transaction History**
   - `transactions` table gets new row
   - Stores: amount, type (credit/debit), description, timestamp
   - Includes payment reference for traceability

### Idempotency Protection
- Payment reference stored in transaction description
- Before crediting, system checks if reference already exists
- **Prevents double-crediting if webhook AND manual verification both fire**

```python
# Idempotency check
existing_tx = db.query(Transaction).filter(
    Transaction.description.like(f"%{reference}%")
).first()

if existing_tx:
    return {"status": "already_processed"}
```

## User Flow

### Happy Path (95%)
1. User clicks "Make Savings"
2. Enters amount
3. Paystack popup opens
4. User pays successfully
5. Webhook fires immediately
6. Account credited
7. User sees success message
8. ✅ **Done!**

### Edge Case Flow (5%)
1. User clicks "Make Savings"
2. Enters amount
3. Paystack popup opens
4. User pays successfully
5. User closes app immediately
6. Returns hours/days later
7. Balance unchanged (webhook missed or delayed)
8. User clicks "Verify Pending Payments"
9. Sees pending payment
10. Clicks "Verify"
11. System queries Paystack
12. Payment confirmed
13. Account credited immediately
14. ✅ **Done!**

## API Endpoints

### POST /api/webhooks/paystack
**Called by**: Paystack server (automatic)
**Purpose**: Primary payment recording
**Security**: Requires valid HMAC signature
**Response**: 200 OK

### POST /api/payments/verify
**Called by**: Frontend (user-initiated)
**Purpose**: Manual payment verification
**Auth**: Requires user JWT token
**Body**:
```json
{
  "reference": "SAVINGS_123456789"
}
```
**Response**:
```json
{
  "status": "success",
  "message": "Payment verified! ₦5,000.00 credited",
  "transaction": {
    "id": 123,
    "amount": 5000,
    "module": "savings",
    "new_balance": 25000
  }
}
```

## Frontend Components

### payment-verification.js
- `storePendingPayment()` - Save reference to localStorage
- `getPendingPayments()` - Retrieve pending list
- `showVerificationModal()` - Display pending payments UI
- `verifyPayment()` - API call to backend
- `removePendingPayment()` - Clean up after verification

### UI Elements
- **"Verify Pending Payments" button** - Yellow/gold color, magnifying glass icon
- **Verification Modal** - Lists all pending payments with verify buttons
- **Result Messages** - Success/error/info alerts per payment

## Security Features

1. **Webhook Signature Verification**
   - HMAC SHA512 validation
   - Prevents fake payment notifications

2. **User Authentication**
   - Manual verification requires JWT token
   - Only user who initiated payment can verify

3. **Email Validation**
   - Paystack email must match current user
   - Prevents claiming other users' payments

4. **Idempotency**
   - Duplicate payments rejected
   - Safe to call verification multiple times

## Testing Scenarios

### Test 1: Normal Payment
1. Make payment
2. Wait for webhook
3. Check balance updated
4. ✅ Verify transaction in history

### Test 2: Missed Webhook
1. Make payment on Paystack test mode
2. Simulate webhook failure (don't trigger it)
3. Click "Verify Pending Payments"
4. Click verify on payment
5. ✅ Balance should update immediately

### Test 3: Double Verification
1. Make payment
2. Webhook fires (account credited)
3. Click "Verify Pending Payments"
4. Try to verify same payment
5. ✅ Should show "already processed" message

### Test 4: Failed Payment
1. Use Paystack test card that fails
2. Payment fails on Paystack
3. Click "Verify Pending Payments"
4. Try to verify failed payment
5. ✅ Should show "payment not successful"

## Configuration

### Environment Variables
```env
PAYSTACK_SECRET_KEY=sk_test_xxx  # For webhook signature verification
```

### Payment Reference Formats
- Deposits: `DEPOSIT_{timestamp}`
- Savings: `SAVINGS_{timestamp}`
- Shares: `SHARES_{timestamp}`
- Loan Repayments: `LOAN_REPAY_{timestamp}`

## Maintenance

### localStorage Cleanup
- System keeps last 10 pending payments
- Older ones automatically removed
- Successfully verified payments removed immediately

### Database Cleanup
- Transactions stored forever (audit trail)
- No automatic deletion
- Use admin tools for data management if needed

## Future Enhancements

1. **Auto-verification on page load** - Check pending payments when app opens
2. **Push notifications** - Alert user about unverified payments
3. **Admin dashboard** - View all pending/unverified payments
4. **Batch verification** - Verify all pending at once
5. **Email alerts** - Notify user if payment pending > 24hrs

## Support

If payment still not showing after verification:
1. Check payment reference is correct
2. Verify payment succeeded on Paystack dashboard
3. Check transaction history for duplicate
4. Contact admin with payment reference
5. Admin can manually credit account if needed

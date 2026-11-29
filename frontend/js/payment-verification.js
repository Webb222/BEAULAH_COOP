// ============================
// Payment Verification System
// Handles cases where users paid but didn't complete the flow
// ============================

/**
 * Store payment reference in localStorage when payment is initiated
 */
function storePendingPayment(reference, module, amount) {
    const pendingPayments = JSON.parse(localStorage.getItem('pending_payments') || '[]');
    
    pendingPayments.push({
        reference: reference,
        module: module,
        amount: amount,
        timestamp: new Date().toISOString(),
        status: 'pending'
    });
    
    // Keep only last 10 pending payments
    if (pendingPayments.length > 10) {
        pendingPayments.shift();
    }
    
    localStorage.setItem('pending_payments', JSON.stringify(pendingPayments));
}

/**
 * Remove payment from pending list after successful verification
 */
function removePendingPayment(reference) {
    const pendingPayments = JSON.parse(localStorage.getItem('pending_payments') || '[]');
    const updated = pendingPayments.filter(p => p.reference !== reference);
    localStorage.setItem('pending_payments', JSON.stringify(updated));
}

/**
 * Get all pending payments
 */
function getPendingPayments() {
    return JSON.parse(localStorage.getItem('pending_payments') || '[]');
}

/**
 * Verify a payment with Paystack via backend
 */
async function verifyPayment(reference) {
    try {
        const response = await fetch(`${API_BASE_URL}/payments/verify`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reference: reference })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || 'Verification failed');
        }

        return result;
    } catch (error) {
        console.error('Payment verification error:', error);
        throw error;
    }
}

/**
 * Revalidate the most recent pending payment (smart single-click verification)
 * This is the main user-facing function - checks only the latest payment
 */
async function revalidateLastPayment() {
    const pendingPayments = getPendingPayments();
    
    if (pendingPayments.length === 0) {
        alert('✅ No pending payments found. All payments are up to date!');
        return;
    }

    // Get the most recent payment (last in array)
    const latestPayment = pendingPayments[pendingPayments.length - 1];
    
    // Show loading indicator
    const loadingDiv = document.createElement('div');
    loadingDiv.id = 'revalidateLoading';
    loadingDiv.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: white;
        padding: 2rem;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.2);
        z-index: 10000;
        text-align: center;
        min-width: 300px;
    `;
    loadingDiv.innerHTML = `
        <div class="spinner" style="width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #FFC107; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 1rem;"></div>
        <p style="margin: 0; font-weight: 600;">Verifying payment...</p>
        <p style="margin: 0.5rem 0 0; font-size: 0.875rem; color: #666;">
            ${latestPayment.module.toUpperCase()}: ₦${Number(latestPayment.amount).toLocaleString('en-NG', {minimumFractionDigits: 2})}
        </p>
    `;
    
    // Add spinner animation
    const style = document.createElement('style');
    style.textContent = `
        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
    `;
    document.head.appendChild(style);
    document.body.appendChild(loadingDiv);

    try {
        const result = await verifyPayment(latestPayment.reference);

        // Remove loading
        loadingDiv.remove();

        if (result.status === 'success') {
            // Payment verified successfully
            removePendingPayment(latestPayment.reference);
            alert(`✅ ${result.message}\n\nYour balance will update now.`);
            setTimeout(() => {
                window.location.reload();
            }, 500);
            
        } else if (result.status === 'already_processed') {
            // Already recorded
            removePendingPayment(latestPayment.reference);
            alert(`ℹ️ This payment was already recorded.\n\nReference: ${latestPayment.reference}`);
            
        } else {
            // Payment not found or failed
            alert(`⚠️ ${result.message || 'Payment not confirmed by Paystack yet.'}\n\nPlease wait a few minutes and try again.`);
        }
        
    } catch (error) {
        loadingDiv.remove();
        alert(`❌ Verification failed: ${error.message}\n\nPlease try again or contact support.`);
    }
}

/**
 * Show verification modal with pending payments
 */
function showVerificationModal() {
    const pendingPayments = getPendingPayments();
    
    if (pendingPayments.length === 0) {
        alert('No pending payments found. All payments are up to date!');
        return;
    }

    // Create modal HTML
    const modalHTML = `
        <div class="modal-backdrop" id="verificationBackdrop" onclick="closeVerificationModal()"></div>
        <div class="modal" id="verificationModal">
            <div class="modal-content">
                <div class="modal-header">
                    <h2>🔍 Verify Pending Payments</h2>
                    <button class="modal-close" onclick="closeVerificationModal()">×</button>
                </div>
                <div class="modal-body">
                    <p style="margin-bottom: 1rem; color: var(--text-secondary);">
                        These payments were initiated but may not have been confirmed. Click verify to check their status with Paystack.
                    </p>
                    <div id="pendingPaymentsList">
                        ${pendingPayments.map((payment, index) => `
                            <div class="pending-payment-card" data-reference="${payment.reference}">
                                <div class="payment-info">
                                    <strong>${payment.module.toUpperCase()}</strong>
                                    <span>₦${Number(payment.amount).toLocaleString('en-NG', {minimumFractionDigits: 2})}</span>
                                </div>
                                <div class="payment-meta">
                                    <small>${new Date(payment.timestamp).toLocaleString()}</small>
                                    <small>Ref: ${payment.reference}</small>
                                </div>
                                <button 
                                    class="btn-verify" 
                                    onclick="handleVerifyPayment('${payment.reference}', ${index})"
                                    id="verifyBtn${index}">
                                    Verify Payment
                                </button>
                                <div class="verify-result" id="result${index}" style="display: none;"></div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        </div>
    `;

    // Insert modal into page
    const modalContainer = document.createElement('div');
    modalContainer.id = 'verificationModalContainer';
    modalContainer.innerHTML = modalHTML;
    document.body.appendChild(modalContainer);
}

/**
 * Close verification modal
 */
function closeVerificationModal() {
    const container = document.getElementById('verificationModalContainer');
    if (container) {
        container.remove();
    }
}

/**
 * Handle individual payment verification
 */
async function handleVerifyPayment(reference, index) {
    const btn = document.getElementById(`verifyBtn${index}`);
    const resultDiv = document.getElementById(`result${index}`);
    
    // Show loading state
    btn.disabled = true;
    btn.textContent = 'Verifying...';
    resultDiv.style.display = 'none';

    try {
        const result = await verifyPayment(reference);

        if (result.status === 'success') {
            // Payment verified successfully
            resultDiv.innerHTML = `
                <div class="alert alert-success">
                    ✅ ${result.message}
                </div>
            `;
            resultDiv.style.display = 'block';
            
            // Remove from pending list
            removePendingPayment(reference);
            
            // Update the page balance
            setTimeout(() => {
                window.location.reload();
            }, 2000);
            
        } else if (result.status === 'already_processed') {
            // Already recorded
            resultDiv.innerHTML = `
                <div class="alert alert-info">
                    ℹ️ This payment was already recorded
                </div>
            `;
            resultDiv.style.display = 'block';
            removePendingPayment(reference);
            
        } else {
            // Payment not found or failed
            resultDiv.innerHTML = `
                <div class="alert alert-warning">
                    ⚠️ ${result.message || 'Payment not confirmed by Paystack yet'}
                </div>
            `;
            resultDiv.style.display = 'block';
        }

        btn.textContent = 'Verified';
        
    } catch (error) {
        resultDiv.innerHTML = `
            <div class="alert alert-error">
                ❌ ${error.message}
            </div>
        `;
        resultDiv.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Retry';
    }
}

// Add CSS for verification UI
const verificationStyles = `
<style>
.pending-payment-card {
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    padding: 1rem;
    margin-bottom: 1rem;
    background: #f9f9f9;
}

.payment-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
    font-size: 1.1rem;
}

.payment-meta {
    display: flex;
    justify-content: space-between;
    margin-bottom: 1rem;
    color: #666;
    font-size: 0.85rem;
}

.btn-verify {
    width: 100%;
    padding: 0.75rem;
    background: #4CAF50;
    color: white;
    border: none;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.3s;
}

.btn-verify:hover:not(:disabled) {
    background: #45a049;
}

.btn-verify:disabled {
    background: #ccc;
    cursor: not-allowed;
}

.verify-result {
    margin-top: 1rem;
}

.alert {
    padding: 0.75rem;
    border-radius: 6px;
    font-size: 0.9rem;
}

.alert-success {
    background: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
}

.alert-info {
    background: #d1ecf1;
    color: #0c5460;
    border: 1px solid #bee5eb;
}

.alert-warning {
    background: #fff3cd;
    color: #856404;
    border: 1px solid #ffeaa7;
}

.alert-error {
    background: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
}
</style>
`;

// Inject styles
document.head.insertAdjacentHTML('beforeend', verificationStyles);

// ============================
// Configuration - Use global config from config.js
// ============================
// API_BASE_URL and PAYSTACK_PUBLIC_KEY are loaded from config.js
const MODULE = 'savings';

// Paystack fee configuration (1.8% to cover their 1.5% + buffer)
const PAYSTACK_FEE_PERCENTAGE = 0.018; // 1.8%

// Fetch Paystack public key from backend on load
async function loadPaystackKey() {
    try {
        const response = await fetch(`${API_BASE_URL}/auth/config/paystack-key`);
        const data = await response.json();
        if (data.public_key) {
            window.PAYSTACK_PUBLIC_KEY = data.public_key;
            PAYSTACK_PUBLIC_KEY = data.public_key;
            console.log('✅ Paystack key loaded from backend');
        }
    } catch (error) {
        console.error('Failed to load Paystack key:', error);
    }
}

// ============================
// Utility Functions
// ============================
function getAuthToken() {
    return localStorage.getItem('access_token');
}

function clearAuthToken() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_data');
}

function redirectToLogin() {
    window.location.href = '/pages/login.html';
}

function showLoading() {
    document.getElementById('loadingOverlay').classList.add('active');
}

function hideLoading() {
    document.getElementById('loadingOverlay').classList.remove('active');
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 2
    }).format(amount);
}

// ============================
// Paystack Fee Calculation
// ============================
function calculateTotalWithFee(baseAmount) {
    const fee = baseAmount * PAYSTACK_FEE_PERCENTAGE;
    const total = baseAmount + fee;
    return {
        baseAmount: baseAmount,
        fee: fee,
        total: total
    };
}

function formatNumberWithCommas(value) {
    const cleanValue = value.toString().replace(/[^\d.]/g, '');
    const parts = cleanValue.split('.');
    const integerPart = parts[0];
    const decimalPart = parts[1];
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decimalPart !== undefined ? `${formattedInteger}.${decimalPart}` : formattedInteger;
}

function handleAmountInput(event) {
    const input = event.target;
    const cursorPosition = input.selectionStart;
    const oldValue = input.value;
    const oldLength = oldValue.length;
    const rawValue = oldValue.replace(/,/g, '');
    const formattedValue = formatNumberWithCommas(rawValue);
    input.value = formattedValue;
    const newLength = formattedValue.length;
    const lengthDiff = newLength - oldLength;
    input.setSelectionRange(cursorPosition + lengthDiff, cursorPosition + lengthDiff);
    updateAmountDisplay();
}

function updateAmountDisplay() {
    const amountInput = document.getElementById('creditAmount');
    const feeDisplay = document.getElementById('feeDisplay');
    const totalDisplay = document.getElementById('totalDisplay');
    
    if (!amountInput) return;
    
    const baseAmount = parseFloat(amountInput.value.replace(/,/g, '')) || 0;
    
    if (baseAmount > 0) {
        const calculation = calculateTotalWithFee(baseAmount);
        
        if (feeDisplay) {
            feeDisplay.innerHTML = `
                <div style="color: #2563eb; font-size: 0.9rem; margin-top: 0.5rem; font-weight: 600;">
                    Total to Pay (incl. processing fee): ${formatCurrency(calculation.total)}
                </div>
            `;
        }
        
        if (totalDisplay) {
            totalDisplay.textContent = formatCurrency(calculation.total);
        }
    } else {
        if (feeDisplay) feeDisplay.innerHTML = '';
        if (totalDisplay) totalDisplay.textContent = '';
    }
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-NG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showError(elementId, message) {
    const errorElement = document.getElementById(elementId);
    if (errorElement) {
        errorElement.textContent = message;
        errorElement.classList.add('show');
    }
}

function hideError(elementId) {
    const errorElement = document.getElementById(elementId);
    if (errorElement) {
        errorElement.classList.remove('show');
    }
}

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

// Make closeModal available globally
window.closeModal = closeModal;

// ============================
// API Functions
// ============================
async function fetchBalance() {
    const response = await fetch(`${API_BASE_URL}/${MODULE}/balance`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (response.status === 401) {
        clearAuthToken();
        redirectToLogin();
        return null;
    }

    if (!response.ok) throw new Error('Failed to fetch balance');
    return await response.json();
}

async function fetchTransactions() {
    const response = await fetch(`${API_BASE_URL}/${MODULE}/transactions`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (response.status === 401) {
        clearAuthToken();
        redirectToLogin();
        return null;
    }

    if (!response.ok) throw new Error('Failed to fetch transactions');
    return await response.json();
}

async function makeDeposit(amount, description) {
    const response = await fetch(`${API_BASE_URL}/${MODULE}/credit`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount, description })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Deposit failed');
    }

    return await response.json();
}

async function makeWithdrawal(amount, description) {
    const response = await fetch(`${API_BASE_URL}/${MODULE}/debit`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount, description })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Withdrawal failed');
    }

    return await response.json();
}

async function fetchWithdrawalRequests() {
    const response = await fetch(`${API_BASE_URL}/withdrawals/?module=${MODULE}`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (response.status === 401) {
        clearAuthToken();
        redirectToLogin();
        return null;
    }

    if (!response.ok) throw new Error('Failed to fetch withdrawal requests');
    const data = await response.json();
    return Array.isArray(data) ? data : (data.requests || []);
}

async function createWithdrawalRequest(data) {
    const response = await fetch(`${API_BASE_URL}/withdrawals/request`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Withdrawal request failed');
    }

    return await response.json();
}

async function cancelWithdrawalRequest(requestId) {
    const response = await fetch(`${API_BASE_URL}/withdrawals/${requestId}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to cancel request');
    }

    return await response.json();
}

// ============================
// UI Update Functions
// ============================
function updateBalance(balanceData) {
    document.getElementById('currentBalance').textContent = formatCurrency(balanceData.balance);
}

function updateTransactionTable(transactions) {
    const tbody = document.getElementById('transactionTableBody');
    
    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="no-data">No transactions yet</td></tr>';
        return;
    }

    tbody.innerHTML = transactions.map(tx => `
        <tr>
            <td>${formatDate(tx.created_at)}</td>
            <td><span class="tx-${tx.tx_type}">${tx.tx_type.toUpperCase()}</span></td>
            <td>${formatCurrency(tx.amount)}</td>
            <td>${tx.description}</td>
            <td>${formatCurrency(tx.balance_after)}</td>
        </tr>
    `).join('');
}

function updatePendingWithdrawals(requests) {
    const section = document.getElementById('pendingWithdrawalsSection');
    const container = document.getElementById('pendingWithdrawalInfo');
    
    if (!section || !container) return;

    const pending = (Array.isArray(requests) ? requests : []).filter(r => r.status === 'pending');
    
    if (pending.length === 0) {
        section.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    section.style.display = 'block';
    container.innerHTML = pending.map(req => `
        <div class="loan-card" style="margin-top: 1rem;">
            <div class="loan-header">
                <div class="loan-info">
                    <h4>${req.reason || 'Withdrawal Request'}</h4>
                    <p style="font-size: 0.875rem; color: var(--gray-600);">
                        Applied: ${formatDate(req.requested_at || req.created_at || new Date())}
                    </p>
                </div>
                <span class="loan-status status-pending">PENDING</span>
            </div>
            
            <div class="info-note" style="margin-top: 1rem;">
                <p style="margin: 0;"><strong>Awaiting Approval</strong></p>
                <p style="margin: 0.5rem 0 0 0; font-size: 0.875rem;">Your withdrawal request is being reviewed by admin. Funds will be transferred to your account upon approval.</p>
            </div>
            
            <div class="loan-details" style="margin-top: 1rem;">
                <div class="detail-item">
                    <span class="detail-label">Requested Amount</span>
                    <span class="detail-value" style="color: var(--blue-primary); font-weight: 600;">${formatCurrency(req.amount)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">Destination Bank</span>
                    <span class="detail-value">${req.bank_name}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">Account Number</span>
                    <span class="detail-value">${req.account_number}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">Account Name</span>
                    <span class="detail-value">${req.account_name}</span>
                </div>
                ${req.reason ? `
                <div class="detail-item">
                    <span class="detail-label">Purpose</span>
                    <span class="detail-value">${req.reason}</span>
                </div>` : ''}
            </div>
            
            <div class="loan-actions" style="margin-top: 1rem;">
                <button class="btn-secondary btn-small" onclick="handleCancelWithdrawal(${req.id})" style="background: #fee2e2; color: #991b1b; border-color: #fecaca;">
                    Cancel Application
                </button>
            </div>
        </div>
    `).join('');
}

function updateUserName() {
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const userNameElement = document.getElementById('userName');
    if (userNameElement && userData.full_name) {
        userNameElement.textContent = userData.full_name;
    }
}

// ── Handle Withdrawal Request ─────────────────────────────────────────────────
function handleWithdrawalSubmit(event) {
    event.preventDefault();

    const amount = parseFloat(document.getElementById('withdrawAmount').value);
    const bank_name = document.getElementById('withdrawBankName').value.trim();
    const account_number = document.getElementById('withdrawAccountNumber').value.trim();
    const account_name = document.getElementById('withdrawAccountName').value.trim();
    const phone_number = document.getElementById('withdrawPhoneNumber').value.trim();
    const reason = document.getElementById('withdrawReason').value.trim() || 'Withdrawal request';

    // Validation
    if (!amount || amount <= 0) {
        alert('Please enter a valid amount');
        return;
    }

    if (!bank_name || !account_number || !account_name || !phone_number) {
        alert('Please fill in all required fields');
        return;
    }

    if (account_number.length !== 10 || !/^\d+$/.test(account_number)) {
        alert('Account number must be exactly 10 digits');
        return;
    }

    if (phone_number.length !== 11 || !/^\d+$/.test(phone_number)) {
        alert('Phone number must be exactly 11 digits');
        return;
    }

    showLoading();

    // Submit withdrawal request
    fetch(`${API_BASE_URL}/withdrawals/request`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            module: MODULE,
            amount: amount,
            bank_name: bank_name,
            account_number: account_number,
            account_name: account_name,
            phone_number: phone_number,
            reason: reason
        })
    })
    .then(async response => {
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to submit withdrawal request');
        }
        
        return data;
    })
    .then(async () => {
        hideLoading();
        closeModal('withdrawModal');
        document.getElementById('withdrawForm').reset();
        alert('Withdrawal request submitted successfully! It will be reviewed by an admin.');
        
        // Reload data
        const balance = await fetchBalance();
        const transactions = await fetchTransactions();
        await loadWithdrawalRequests();
        
        if (balance) updateBalance(balance);
        if (transactions) updateTransactionTable(transactions);
    })
    .catch(error => {
        hideLoading();
        console.error('Error submitting withdrawal request:', error);
        alert('Error: ' + error.message);
    });
}

// ── Load Withdrawal Requests ──────────────────────────────────────────────────
async function loadWithdrawalRequests() {
    try {
        const response = await fetch(`${API_BASE_URL}/withdrawals?module=${MODULE}`, {
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`
            }
        });

        if (!response.ok) return;

        const requests = await response.json();
        renderWithdrawalRequests(requests);
    } catch (error) {
        console.error('Error loading withdrawal requests:', error);
    }
}

function renderWithdrawalRequests(requests) {
    const section = document.getElementById('withdrawalRequestsSection');
    const container = document.getElementById('withdrawalRequestsContainer');
    const countBadge = document.getElementById('withdrawalRequestCount');

    // ✅ ONLY SHOW PENDING REQUESTS (approved/rejected are sent as notifications)
    const pendingRequests = requests ? requests.filter(req => req.status === 'pending') : [];

    if (!pendingRequests || pendingRequests.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    countBadge.textContent = `${pendingRequests.length} pending request${pendingRequests.length !== 1 ? 's' : ''}`;

    const html = pendingRequests.map(req => {
        const statusColors = {
            'pending': { bg: 'rgba(245, 158, 11, 0.1)', text: '#d97706', border: '#f59e0b' }
        };
        const colors = statusColors['pending'];

        return `
            <div style="
                background: ${colors.bg};
                border-left: 4px solid ${colors.border};
                border-radius: var(--radius-lg);
                padding: var(--space-4);
                margin-bottom: var(--space-3);
            ">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: var(--space-2);">
                    <div>
                        <span style="
                            display: inline-block;
                            padding: 0.25rem 0.75rem;
                            background: white;
                            color: ${colors.text};
                            border-radius: var(--radius-full);
                            font-size: 0.75rem;
                            font-weight: 700;
                            text-transform: uppercase;
                            border: 1px solid ${colors.border};
                        ">${req.status}</span>
                    </div>
                    <div style="font-size: 1.25rem; font-weight: 700; color: ${colors.text};">
                        ${formatCurrency(req.amount)}
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-2); font-size: 0.875rem; color: var(--text-secondary);">
                    <div><strong>Bank:</strong> ${req.bank_name}</div>
                    <div><strong>Account:</strong> ${req.account_number}</div>
                    <div><strong>Requested:</strong> ${formatDate(req.requested_at)}</div>
                </div>
                ${req.reason ? `<div style="margin-top: var(--space-2); font-size: 0.875rem; color: var(--text-secondary);"><strong>Reason:</strong> ${req.reason}</div>` : ''}
            </div>
        `;
    }).join('');

    container.innerHTML = html;
}

// ============================
// Paystack Integration
// ============================
function initializePaystack(amount, email, onSuccess) {
    const handler = PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: email,
        amount: Math.round(amount * 100), // Convert to kobo and ensure integer
        currency: 'NGN',
        ref: 'SAVINGS_' + Math.floor((Math.random() * 1000000000) + 1),
        callback: function(response) {
            onSuccess(response.reference);
        },
        onClose: function() {
            hideLoading();
            // Payment cancelled - no alert needed
        }
    });
    
    handler.openIframe();
}

// ============================
// Event Handlers
// ============================
function handleCreditSubmit(event) {
    event.preventDefault();
    hideError('creditError');

    const baseAmount = parseFloat(document.getElementById('creditAmount').value.replace(/,/g, ''));
    const description = document.getElementById('creditDescription').value.trim() || 'Savings deposit';

    if (!baseAmount || baseAmount <= 0) {
        showError('creditError', 'Please enter a valid amount');
        return;
    }

    // Calculate total with Paystack fee
    const calculation = calculateTotalWithFee(baseAmount);
    const totalAmount = calculation.total;

    // Get user email from localStorage
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    
    if (!userData.email) {
        showError('creditError', 'User email not found');
        return;
    }

    // Initialize Paystack for payment with TOTAL amount (base + fee)
    initializePaystack(totalAmount, userData.email, async (reference) => {
        console.log('Payment successful, reference:', reference);
        
        try {
            showLoading();
            
            // Record the BASE amount (what user intended to save)
            const response = await fetch(`${API_BASE_URL}/${MODULE}/credit`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    amount: baseAmount,
                    description: `${description} (Ref: ${reference})`
                })
            });

            hideLoading();

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Failed to process payment');
            }

            // Refresh balance and transactions
            const balance = await fetchBalance();
            const transactions = await fetchTransactions();
            
            if (balance) updateBalance(balance);
            if (transactions) updateTransactionTable(transactions);
            
            closeModal('creditModal');
            document.getElementById('creditForm').reset();
            updateAmountDisplay(); // Clear fee display
            alert('Savings deposit successful!');
            
        } catch (error) {
            hideLoading();
            console.error('Error processing payment:', error);
            alert('Payment successful but failed to update records. Please contact support with reference: ' + reference);
        }
    });
}

// ── Handle Withdrawal Request ─────────────────────────────────────────────────
function handleWithdrawalSubmit(event) {
    event.preventDefault();

    const amount = parseFloat(document.getElementById('withdrawAmount').value);
    const bank_name = document.getElementById('withdrawBankName').value.trim();
    const account_number = document.getElementById('withdrawAccountNumber').value.trim();
    const account_name = document.getElementById('withdrawAccountName').value.trim();
    const phone_number = document.getElementById('withdrawPhoneNumber').value.trim();
    const reason = document.getElementById('withdrawReason').value.trim() || 'Withdrawal request';

    // Validation
    if (!amount || amount <= 0) {
        alert('Please enter a valid amount');
        return;
    }

    if (!bank_name || !account_number || !account_name || !phone_number) {
        alert('Please fill in all required fields');
        return;
    }

    if (account_number.length !== 10 || !/^\d+$/.test(account_number)) {
        alert('Account number must be exactly 10 digits');
        return;
    }

    if (phone_number.length !== 11 || !/^\d+$/.test(phone_number)) {
        alert('Phone number must be exactly 11 digits');
        return;
    }

    showLoading();

    // Submit withdrawal request
    fetch(`${API_BASE_URL}/withdrawals/request`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            module: MODULE,
            amount: amount,
            bank_name: bank_name,
            account_number: account_number,
            account_name: account_name,
            phone_number: phone_number,
            reason: reason
        })
    })
    .then(async response => {
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to submit withdrawal request');
        }
        
        return data;
    })
    .then(async () => {
        hideLoading();
        closeModal('withdrawModal');
        document.getElementById('withdrawForm').reset();
        alert('Withdrawal request submitted successfully! It will be reviewed by an admin.');
        
        // Reload data
        await loadModuleData();
    })
    .catch(error => {
        hideLoading();
        console.error('Error submitting withdrawal request:', error);
        alert('Error: ' + error.message);
    });
}

// ============================
// Original Credit Handler
// ============================
function handleCreditSubmit_OLD(event) {
    event.preventDefault();
    hideError('creditError');

    const amount = parseFloat(document.getElementById('creditAmount').value);
    const description = document.getElementById('creditDescription').value.trim();
    
    if (!description) {
        showError('creditError', 'Please enter or select a description');
        return;
    }
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');

    if (!userData.email) {
        showError('creditError', 'User email not found');
        return;
    }

    showLoading();
    
    // Initialize Paystack
    initializePaystack(amount, userData.email, async (reference) => {
        try {
            // After successful payment, record the deposit
            await makeDeposit(amount, description + ` (Ref: ${reference})`);
            
            // Refresh data
            const balance = await fetchBalance();
            const transactions = await fetchTransactions();
            
            if (balance) updateBalance(balance);
            if (transactions) updateTransactionTable(transactions);
            
            closeModal('creditModal');
            document.getElementById('creditForm').reset();
            const customDesc = document.getElementById('customDescriptionGroup');
            if (customDesc) customDesc.style.display = 'none';
            // Success - UI already updated, no alert needed
            
        } catch (error) {
            showError('creditError', error.message);
        } finally {
            hideLoading();
        }
    });
}

function handleWithdrawalSubmit(event) {
    event.preventDefault();
    hideError('withdrawalError');
    hideError('debitError');

    const amountInput = document.getElementById('withdrawalAmount') || document.getElementById('debitAmount');
    const bankNameInput = document.getElementById('bankName');
    const accountNumberInput = document.getElementById('accountNumber');
    const accountNameInput = document.getElementById('accountName');
    const phoneNumberInput = document.getElementById('withdrawalPhone');
    const reasonInput = document.getElementById('withdrawalReason') || document.getElementById('debitDescriptionSelect') || document.getElementById('debitDescription');

    const amount = parseFloat(amountInput ? amountInput.value : '');
    const bankName = bankNameInput ? bankNameInput.value.trim() : '';
    const accountNumber = accountNumberInput ? accountNumberInput.value.trim() : '';
    const accountName = accountNameInput ? accountNameInput.value.trim() : '';
    const phoneNumber = phoneNumberInput ? phoneNumberInput.value.trim() : '';
    const reason = reasonInput ? reasonInput.value.trim() : '';

    if (!amount || isNaN(amount) || amount <= 0) {
        showError('withdrawalError', 'Please enter a valid amount');
        showError('debitError', 'Please enter a valid amount');
        return;
    }

    if (!bankName) {
        showError('withdrawalError', 'Please select your bank');
        showError('debitError', 'Please select your bank');
        return;
    }

    if (!accountNumber || !/^\d{10}$/.test(accountNumber)) {
        showError('withdrawalError', 'Account number must be exactly 10 digits');
        showError('debitError', 'Account number must be exactly 10 digits');
        return;
    }

    if (!accountName) {
        showError('withdrawalError', 'Please enter account name');
        showError('debitError', 'Please enter account name');
        return;
    }

    if (phoneNumber && !/^[0-9]{11}$/.test(phoneNumber)) {
        showError('withdrawalError', 'Phone number must be exactly 11 digits');
        showError('debitError', 'Phone number must be exactly 11 digits');
        return;
    }

    if (!reason) {
        showError('withdrawalError', 'Please specify a reason for withdrawal');
        showError('debitError', 'Please specify a reason for withdrawal');
        return;
    }

    showLoading();

    createWithdrawalRequest({
        module: MODULE,
        amount: amount,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        phone_number: phoneNumber,
        reason: reason
    })
        .then(async () => {
            const requests = await fetchWithdrawalRequests();
            if (requests) updatePendingWithdrawals(requests);
            
            closeModal('withdrawalModal');
            closeModal('debitModal');
            const wForm = document.getElementById('withdrawalForm');
            if (wForm) wForm.reset();
            const dForm = document.getElementById('debitForm');
            if (dForm) dForm.reset();
            const customReasonGroup = document.getElementById('customWithdrawalReasonGroup');
            if (customReasonGroup) customReasonGroup.style.display = 'none';
        })
        .catch(error => {
            showError('withdrawalError', error.message);
            showError('debitError', error.message);
        })
        .finally(() => {
            hideLoading();
        });
}

// ============================
// Initialization
// ============================
async function init() {
    if (!getAuthToken()) {
        redirectToLogin();
        return;
    }

    // Load Paystack key from backend first
    await loadPaystackKey();
    
    // Setup logout button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to logout?')) {
                clearAuthToken();
                redirectToLogin();
            }
        });
    }

    // Setup event listeners
    const creditBtn = document.getElementById('creditBtn');
    const withdrawBtn = document.getElementById('withdrawBtn');
    const creditForm = document.getElementById('creditForm');
    const withdrawForm = document.getElementById('withdrawForm');
    
    if (creditBtn) creditBtn.addEventListener('click', () => {
        // Update available balance in modal
        const balanceElement = document.getElementById('currentBalance');
        const availableBalance = document.getElementById('availableBalance');
        if (balanceElement && availableBalance) {
            availableBalance.textContent = balanceElement.textContent;
        }
        openModal('creditModal');
    });
    
    if (withdrawBtn) withdrawBtn.addEventListener('click', () => {
        // Update available balance in modal
        const balanceElement = document.getElementById('currentBalance');
        const availableBalance = document.getElementById('availableBalance');
        if (balanceElement && availableBalance) {
            availableBalance.textContent = balanceElement.textContent;
        }
        openModal('withdrawModal');
    });
    
    if (creditForm) creditForm.addEventListener('submit', handleCreditSubmit);
    if (withdrawForm) withdrawForm.addEventListener('submit', handleWithdrawalSubmit);
    
    // Event listeners for dropdowns (if they exist)
    const creditDescSelect = document.getElementById('creditDescriptionSelect');
    const debitDescriptionSelect = document.getElementById('debitDescriptionSelect');
    
    if (creditDescSelect) {
        creditDescSelect.addEventListener('change', function() {
            const customGroup = document.getElementById('customDescriptionGroup');
            if (customGroup) {
                if (this.value === 'custom') {
                    customGroup.style.display = 'block';
                    document.getElementById('creditDescription').required = true;
                } else {
                    customGroup.style.display = 'none';
                    document.getElementById('creditDescription').required = false;
                }
            }
        });
    }
    
    if (debitDescriptionSelect) {
        debitDescriptionSelect.addEventListener('change', function() {
            const customGroup = document.getElementById('customWithdrawalReasonGroup');
            if (customGroup) {
                if (this.value === 'custom') {
                    customGroup.style.display = 'block';
                    document.getElementById('withdrawalReason').required = true;
                } else {
                    customGroup.style.display = 'none';
                    document.getElementById('withdrawalReason').required = false;
                }
            }
        });
    }

    // Update user name
    updateUserName();

    // Load data
    showLoading();
    try {
        const balance = await fetchBalance();
        const transactions = await fetchTransactions();
        await loadWithdrawalRequests();
        
        if (balance) updateBalance(balance);
        if (transactions) updateTransactionTable(transactions);
    } catch (error) {
        console.error('Error loading data:', error);
        alert('Failed to load data. Please refresh the page.');
    } finally {
        hideLoading();
    }
}

// ============================
// Entry Point
// ============================
document.addEventListener('DOMContentLoaded', init);

// Global function for cancel withdrawal (called from HTML)
window.handleCancelWithdrawal = async function(requestId) {
    if (!confirm('Are you sure you want to cancel this withdrawal request?')) {
        return;
    }

    try {
        showLoading();
        await cancelWithdrawalRequest(requestId);
        
        // Refresh pending withdrawals
        const requests = await fetchWithdrawalRequests();
        if (requests) updatePendingWithdrawals(requests);
    } catch (error) {
        alert('Error: ' + error.message);
    } finally {
        hideLoading();
    }
};

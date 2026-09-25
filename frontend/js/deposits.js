// ============================
// Configuration
// ============================
const API_BASE_URL =
    window.location.hostname === 'localhost' || window.location.protocol === 'capacitor:'
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`
        : window.location.origin + '/api';
const PAYSTACK_PUBLIC_KEY = 'pk_test_f37e3630454917f07f93f6210db852e26de1e484';
const MODULE = 'deposits';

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

async function fetchWithdrawalRequests() {
    const response = await fetch(`${API_BASE_URL}/withdrawals?module=${MODULE}`, {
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
    return await response.json();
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

function updateUserName() {
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const sidebarUserName = document.getElementById('sidebarUserName');
    if (sidebarUserName && userData.full_name) {
        sidebarUserName.textContent = userData.full_name;
    }
}

function updatePendingWithdrawals(requests) {
    const section = document.getElementById('pendingWithdrawalsSection');
    const info = document.getElementById('pendingWithdrawalInfo');

    if (!requests || !Array.isArray(requests)) {
        if (section) section.style.display = 'none';
        return;
    }

    const pending = requests.filter(r => r.status === 'pending');

    if (pending.length > 0) {
        const req = pending[0];
        info.innerHTML = `
            <p style="margin: 0 0 0.5rem 0; font-size: 0.875rem;">
                <strong>Amount:</strong> ${formatCurrency(req.amount)}<br>
                ${req.bank_name ? `<strong>Bank:</strong> ${escapeHtml(req.bank_name)}<br>` : ''}
                ${req.account_number ? `<strong>Account:</strong> ${escapeHtml(req.account_number)} -${escapeHtml(req.account_name || '')}<br>` : ''}
                ${req.reason ? `<strong>Reason:</strong> ${escapeHtml(req.reason)}<br>` : ''}
                <strong>Requested:</strong> ${formatDate(req.created_at || req.requested_at)}
            </p>
            <button class="btn-secondary btn-small" onclick="handleCancelWithdrawal('${req.id}')" style="background: #fce8e6; color: #c5221f; border: none;">
                Cancel Request
            </button>
        `;
        section.style.display = 'block';
    } else {
        section.style.display = 'none';
    }
}

window.handleCancelWithdrawal = async function(requestId) {
    if (!confirm('Are you sure you want to cancel this withdrawal request?')) {
        return;
    }
    
    showLoading();
    try {
        await cancelWithdrawalRequest(requestId);
        const requests = await fetchWithdrawalRequests();
        if (requests) updatePendingWithdrawals(requests);
        // Success - UI already updated, no alert needed
    } catch (error) {
        alert('Error: ' + error.message);
    } finally {
        hideLoading();
    }
};

// ============================
// Paystack Integration
// ============================
function initializePaystack(amount, email, onSuccess) {
    // Show loading with message
    showLoading();
    
    try {
        const handler = PaystackPop.setup({
            key: PAYSTACK_PUBLIC_KEY,
            email: email,
            amount: Math.round(amount * 100), // Convert to kobo and ensure integer
            currency: 'NGN',
            ref: 'DEPOSIT_' + Math.floor((Math.random() * 1000000000) + 1),
            callback: function(response) {
                showLoading(); // Keep showing loading during processing
                onSuccess(response.reference);
            },
            onClose: function() {
                hideLoading();
                // Payment cancelled - no alert needed
            }
        });
        
        // Small delay to ensure Paystack is ready, then open
        setTimeout(() => {
            hideLoading();
            handler.openIframe();
        }, 100);
        
    } catch (error) {
        hideLoading();
        alert('Error initializing payment: ' + error.message);
    }
}

// ============================
// Event Handlers
// ============================
function handleCreditSubmit(event) {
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

    // Show initial loading
    showLoading();
    
    // Initialize Paystack with better UX
    try {
        initializePaystack(amount, userData.email, async (reference) => {
            showLoading(); // Show loading during backend processing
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
                document.getElementById('customDescriptionGroup').style.display = 'none';
                // Success - UI already updated, no alert needed
                
            } catch (error) {
                showError('creditError', error.message);
            } finally {
                hideLoading();
            }
        });
    } catch (error) {
        hideLoading();
        showError('creditError', 'Failed to initialize payment: ' + error.message);
    }
}

function handleDebitSubmit(event) {
    event.preventDefault();
    hideError('debitError');

    const amount = parseFloat(document.getElementById('debitAmount')?.value);
    const bankName = document.getElementById('bankName')?.value || '';
    const accountNumber = document.getElementById('accountNumber')?.value || '';
    const accountName = document.getElementById('accountName')?.value || '';
    const reasonSelect = document.getElementById('debitDescriptionSelect')?.value || '';
    const customReason = document.getElementById('debitDescription')?.value || '';

    // Determine which reason to use
    let reason;
    if (reasonSelect === 'custom') {
        reason = customReason.trim();
        if (!reason) {
            showError('debitError', 'Please enter a custom reason');
            return;
        }
    } else {
        reason = reasonSelect;
        if (!reason) {
            showError('debitError', 'Please select a reason');
            return;
        }
    }

//    if (!bankName || !accountNumber || !accountName) {
//        showError('withdrawalError', 'Please fill in all bank details');
//        return;
//    }

    showLoading();

    createWithdrawalRequest({
        module: MODULE,
        amount: amount,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        reason: reason
    })
        .then(async () => {
            const requests = await fetchWithdrawalRequests();
            if (requests) updatePendingWithdrawals(requests);
            
            closeModal('withdrawalModal');
            document.getElementById('withdrawalForm').reset();
            document.getElementById('customWithdrawalReasonGroup').style.display = 'none';
            // Success - UI already updated, no alert needed
        })
        .catch(error => {
            showError('withdrawalError', error.message);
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

    // Setup event listeners with null checks
    const creditBtn = document.getElementById('creditBtn');
    const withdrawBtn = document.getElementById('withdrawBtn');
    const creditForm = document.getElementById('creditForm');
    const debitForm = document.getElementById('debitForm');
    const creditDescSelect = document.getElementById('creditDescriptionSelect');
    const debitDescriptionSelect = document.getElementById('debitDescriptionSelect');
    const logoutBtn = document.getElementById('logoutBtn');

    if (creditBtn) creditBtn.addEventListener('click', () => openModal('creditModal'));
    if (withdrawBtn) withdrawBtn.addEventListener('click', () => openModal('withdrawalModal'));
    if (creditForm) creditForm.addEventListener('submit', handleCreditSubmit);
    if (debitForm) debitForm.addEventListener('submit', handleDebitSubmit);
    
    // Handle dropdown changes to show/hide custom input
    if (creditDescSelect) {
        creditDescSelect.addEventListener('change', function() {
            const customGroup = document.getElementById('customDescriptionGroup');
            if (this.value === 'custom') {
                customGroup.style.display = 'block';
                document.getElementById('creditDescription').required = true;
            } else {
                customGroup.style.display = 'none';
                document.getElementById('creditDescription').required = false;
            }
        });
    }
    
    if (debitDescriptionSelect) {
        debitDescriptionSelect.addEventListener('change', function() {
            const customGroup = document.getElementById('customDebitDescriptionGroup');
            if (this.value === 'custom') {
                customGroup.style.display = 'block';
                document.getElementById('withdrawalReason').required = true;
            } else {
                customGroup.style.display = 'none';
                document.getElementById('withdrawalReason').required = false;
            }
        });
    }
    
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to logout?')) {
                clearAuthToken();
                redirectToLogin();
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
        
        if (balance) updateBalance(balance);
        if (transactions) updateTransactionTable(transactions);
        
        // Fetch withdrawal requests separately - don't block if it fails
        try {
            const requests = await fetchWithdrawalRequests();
            if (requests) updatePendingWithdrawals(requests);
        } catch (reqError) {
            console.warn('Could not load withdrawal requests:', reqError);
            // Hide the pending withdrawals section if the feature is not available
            const section = document.getElementById('pendingWithdrawalsSection');
            if (section) section.style.display = 'none';
        }
    } catch (error) {
        console.error('Error loading data:', error);
        alert('Failed to load data. Please refresh the page.');
    } finally {
        hideLoading();
    }
}


// ============================
// Mobile Menu Toggle
// ============================
function setupMobileMenu() {
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');

    if (menuToggle && sidebar && sidebarOverlay) {
        menuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('active');
            sidebarOverlay.classList.toggle('active');
        });

        sidebarOverlay.addEventListener('click', () => {
            sidebar.classList.remove('active');
            sidebarOverlay.classList.remove('active');
        });

        // Close sidebar when clicking a link
        const sidebarLinks = sidebar.querySelectorAll('.sidebar-link');
        sidebarLinks.forEach(link => {
            link.addEventListener('click', () => {
                sidebar.classList.remove('active');
                sidebarOverlay.classList.remove('active');
            });
        });
    }
}

// ============================
// Entry Point
// ============================
document.addEventListener('DOMContentLoaded', init);

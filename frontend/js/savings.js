// ============================
// Configuration
// ============================
const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';
const PAYSTACK_PUBLIC_KEY = 'pk_test_f37e3630454917f07f93f6210db852e26de1e484';
const MODULE = 'savings';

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
    const info = document.getElementById('pendingWithdrawalInfo');
    
    const pending = requests.filter(r => r.status === 'pending');
    
    if (pending.length > 0) {
        const req = pending[0];
        info.innerHTML = `
            <p style="margin: 0 0 0.5rem 0; font-size: 0.875rem;">
                <strong>Amount:</strong> ${formatCurrency(req.amount)}<br>
                <strong>Bank:</strong> ${req.bank_name}<br>
                <strong>Account:</strong> ${req.account_number} - ${req.account_name}<br>
                <strong>Requested:</strong> ${formatDate(req.requested_at)}
            </p>
            <button class="btn-secondary btn-small" onclick="handleCancelWithdrawal(${req.id})" style="background: #fee2e2; color: #991b1b; border-color: #fecaca;">
                Cancel Request
            </button>
        `;
        section.style.display = 'block';
    } else {
        section.style.display = 'none';
    }
}

function updateUserName() {
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const userNameElement = document.getElementById('userName');
    if (userNameElement && userData.full_name) {
        userNameElement.textContent = userData.full_name;
    }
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

    const amount = parseFloat(document.getElementById('creditAmount').value);
    const descriptionSelect = document.getElementById('creditDescriptionSelect').value;
    const customDescription = document.getElementById('creditDescription').value;
    
    // Determine which description to use
    let description;
    if (descriptionSelect === 'custom') {
        description = customDescription.trim();
        if (!description) {
            showError('creditError', 'Please enter a custom description');
            return;
        }
    } else {
        description = descriptionSelect;
        if (!description) {
            showError('creditError', 'Please select a description');
            return;
        }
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
            document.getElementById('customDescriptionGroup').style.display = 'none';
            // Success - UI already updated, no alert needed
            
        } catch (error) {
            showError('creditError', error.message);
        } finally {
            hideLoading();
        }
    });
}

function handleDebitSubmit(event) {
    event.preventDefault();
    hideError('withdrawalError');

    const amount = parseFloat(document.getElementById('withdrawalAmount').value);
    const bankName = document.getElementById('bankName').value;
    const accountNumber = document.getElementById('accountNumber').value;
    const accountName = document.getElementById('accountName').value;
    const reasonSelect = document.getElementById('withdrawalReasonSelect').value;
    const customReason = document.getElementById('withdrawalReason').value;
    
    // Determine which reason to use
    let reason;
    if (reasonSelect === 'custom') {
        reason = customReason.trim();
        if (!reason) {
            showError('withdrawalError', 'Please enter a custom reason');
            return;
        }
    } else {
        reason = reasonSelect;
        if (!reason) {
            showError('withdrawalError', 'Please select a reason');
            return;
        }
    }

    if (!bankName || !accountNumber || !accountName) {
        showError('withdrawalError', 'Please fill in all bank details');
        return;
    }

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
    setupMobileMenu();
    console.log('Savings page initializing...');
    console.log('API_BASE_URL:', API_BASE_URL);
    
    if (!getAuthToken()) {
        console.log('No token, redirecting to login');
        redirectToLogin();
        return;
    }

    console.log('Token found, setting up page...');

    // Setup event listeners
    const creditBtn = document.getElementById('creditBtn');
    const withdrawBtn = document.getElementById('withdrawBtn');
    const creditForm = document.getElementById('creditForm');
    const withdrawalForm = document.getElementById('withdrawalForm');
    
    if (creditBtn) creditBtn.addEventListener('click', () => openModal('creditModal'));
    if (withdrawBtn) withdrawBtn.addEventListener('click', () => openModal('withdrawalModal'));
    if (creditForm) creditForm.addEventListener('submit', handleCreditSubmit);
    if (withdrawalForm) withdrawalForm.addEventListener('submit', handleDebitSubmit);
    
    // Handle dropdown changes to show/hide custom input
    document.getElementById('creditDescriptionSelect').addEventListener('change', function() {
        const customGroup = document.getElementById('customDescriptionGroup');
        if (this.value === 'custom') {
            customGroup.style.display = 'block';
            document.getElementById('creditDescription').required = true;
        } else {
            customGroup.style.display = 'none';
            document.getElementById('creditDescription').required = false;
        }
    });
    
    document.getElementById('withdrawalReasonSelect').addEventListener('change', function() {
        const customGroup = document.getElementById('customWithdrawalReasonGroup');
        if (this.value === 'custom') {
            customGroup.style.display = 'block';
            document.getElementById('withdrawalReason').required = true;
        } else {
            customGroup.style.display = 'none';
            document.getElementById('withdrawalReason').required = false;
        }
    });
    
    document.getElementById('logoutBtn').addEventListener('click', () => {
        if (confirm('Are you sure you want to logout?')) {
            clearAuthToken();
            redirectToLogin();
        }
    });

    // Update user name
    updateUserName();

    // Load data
    showLoading();
    try {
        console.log('Fetching balance...');
        const balance = await fetchBalance();
        console.log('Balance received:', balance);
        
        console.log('Fetching transactions...');
        const transactions = await fetchTransactions();
        console.log('Transactions received:', transactions);
        
        console.log('Fetching withdrawal requests...');
        const withdrawalRequests = await fetchWithdrawalRequests();
        console.log('Withdrawal requests received:', withdrawalRequests);
        
        if (balance) {
            console.log('Updating balance display...');
            updateBalance(balance);
        }
        if (transactions) {
            console.log('Updating transaction table...');
            updateTransactionTable(transactions);
        }
        if (withdrawalRequests) {
            console.log('Updating pending withdrawals...');
            updatePendingWithdrawals(withdrawalRequests);
        }
        console.log('All data loaded successfully!');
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

// Global function for cancel withdrawal (called from HTML)
window.handleCancelWithdrawal = async function(requestId) {
    if (!confirm('Are you sure you want to cancel this withdrawal request?')) {
        return;
    }

    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/withdrawals/${requestId}/cancel`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`
            }
        });

        if (!response.ok) {
            throw new Error('Failed to cancel withdrawal request');
        }

        // Success - UI already updated, no alert needed
        
        // Refresh pending withdrawals
        const requests = await fetchWithdrawalRequests();
        if (requests) updatePendingWithdrawals(requests);
        
    } catch (error) {
        alert('Error: ' + error.message);
    } finally {
        hideLoading();
    }
};

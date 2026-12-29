// ============================
// Configuration - Use global config from config.js
// ============================
// API_BASE_URL and PAYSTACK_PUBLIC_KEY are loaded from config.js
const MODULE = 'shares';

// Fetch Paystack public key from backend on load
async function loadPaystackKey() {
    try {
        const response = await fetch(`${API_BASE_URL}/auth/config/paystack-key`);
        const data = await response.json();
        if (data.public_key) {
            // Update the global variable from config.js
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

// ============================
// UI Update Functions
// ============================
function updateBalance(balanceData) {
    document.getElementById('currentBalance').textContent = formatCurrency(balanceData.balance);
}

function updateTransactionTable(transactions) {
    const tbody = document.getElementById('transactionTableBody');
    const countBadge = document.getElementById('transactionCount');
    
    // Update count badge
    if (countBadge) {
        const count = transactions ? transactions.length : 0;
        countBadge.textContent = count === 1 ? '1 transaction' : `${count} transactions`;
    }
    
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
        ref: 'SHARES_' + Math.floor((Math.random() * 1000000000) + 1),
        callback: function(response) {
            showLoading(); // Show loading during verification
            onSuccess(response.reference);
        },
        onClose: function() {
            hideLoading();
            // Payment cancelled - no alert needed
        }
    });
    
    // Hide loading before opening iframe so it doesn't block Paystack
    hideLoading();
    handler.openIframe();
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
        showError('creditError', 'Please enter or select a purpose');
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
            document.getElementById('customDescriptionGroup').style.display = 'none';
            // Success - UI already updated, no alert needed
            
        } catch (error) {
            showError('creditError', error.message);
        } finally {
            hideLoading();
        }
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

    // Setup event listeners
    document.getElementById('creditBtn').addEventListener('click', () => openModal('creditModal'));
    document.getElementById('creditForm').addEventListener('submit', handleCreditSubmit);
    
    // Event listeners for dropdowns (if they exist)
    const creditDescSelect = document.getElementById('creditDescriptionSelect');
    const logoutBtn = document.getElementById('logoutBtn');
    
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

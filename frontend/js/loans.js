// ============================
// Configuration
// ============================
const API_BASE_URL =
    window.location.hostname === 'localhost' && window.location.protocol === 'https:'
        ? 'https://web-production-e6c917c1.up.railway.app/api'
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`
        : window.location.origin + '/api';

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
        day: 'numeric'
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

window.closeModal = closeModal;

// ============================
// API Functions
// ============================
async function fetchLoanSummary() {
    const response = await fetch(`${API_BASE_URL}/loans/summary/overview`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (response.status === 401) {
        clearAuthToken();
        redirectToLogin();
        return null;
    }

    if (!response.ok) throw new Error('Failed to fetch loan summary');
    return await response.json();
}

// Note: fetchLoans and repayLoan functions removed - using simplified view

async function applyForLoan(data) {
    const response = await fetch(`${API_BASE_URL}/loans/apply`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to apply for loan');
    }

    return await response.json();
}

async function fetchTransactions() {
    const response = await fetch(`${API_BASE_URL}/loans/transactions`, {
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

// Note: Cancel loan function removed - using simplified transaction view

// ============================
// UI Update Functions
// ============================
function updateSummary(summary) {
    // Update the current balance display (total outstanding)
    const balanceElement = document.getElementById('currentBalance');
    if (balanceElement) {
        balanceElement.textContent = formatCurrency(summary.total_outstanding || 0);
    }
}

// Note: Loan details display removed - using simple transaction history view like other modules

function updateTransactionTable(transactions) {
    const tbody = document.getElementById('transactionTableBody');
    const transactionCount = document.getElementById('transactionCount');
    
    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="no-data">No transactions yet</td></tr>';
        if (transactionCount) transactionCount.textContent = '0 transactions';
        return;
    }

    // Update transaction count
    if (transactionCount) {
        transactionCount.textContent = `${transactions.length} transaction${transactions.length !== 1 ? 's' : ''}`;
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

// Note: Paystack removed - loan applications don't require payment

// ============================
// Event Handlers
// ============================
function handleCreditSubmit(event) {
    event.preventDefault();

    // Get all form values
    const principal = parseFloat(document.getElementById('creditAmount').value);
    const tenure_months = parseInt(document.getElementById('creditTenure').value);
    const purpose = document.getElementById('creditDescription').value.trim();
    const bank_name = document.getElementById('bankName').value.trim();
    const account_number = document.getElementById('accountNumber').value.trim();
    const account_name = document.getElementById('accountName').value.trim();
    const phone_number = document.getElementById('phoneNumber').value.trim();
    const guarantor_name = document.getElementById('guarantorName').value.trim() || null;
    const guarantor_phone = document.getElementById('guarantorPhone').value.trim() || null;

    // Validate required fields
    if (!principal || principal < 1000) {
        alert('Minimum loan amount is ₦1,000');
        return;
    }

    if (!tenure_months || tenure_months < 1 || tenure_months > 60) {
        alert('Tenure must be between 1 and 60 months');
        return;
    }

    if (!purpose) {
        alert('Please enter a loan purpose');
        return;
    }

    if (!bank_name || !account_number || !account_name) {
        alert('Please provide complete bank account details');
        return;
    }

    if (!phone_number) {
        alert('Please provide your phone number');
        return;
    }

    // Validate account number format (10 digits)
    if (account_number.length !== 10 || !/^\d+$/.test(account_number)) {
        alert('Account number must be exactly 10 digits');
        return;
    }

    // Validate phone number format (11 digits)
    if (phone_number.length !== 11 || !/^\d+$/.test(phone_number)) {
        alert('Phone number must be exactly 11 digits');
        return;
    }

    // Validate guarantor phone if provided
    if (guarantor_phone && (guarantor_phone.length !== 11 || !/^\d+$/.test(guarantor_phone))) {
        alert('Guarantor phone number must be exactly 11 digits');
        return;
    }

    console.log('Applying for loan:', { 
        principal, 
        tenure_months, 
        purpose, 
        bank_name, 
        account_number,
        account_name,
        phone_number,
        guarantor_name,
        guarantor_phone
    });
    
    showLoading();

    applyForLoan({
        principal,
        tenure_months,
        purpose,
        bank_name,
        account_number,
        account_name,
        phone_number,
        guarantor_name,
        guarantor_phone
    })
        .then(async (newLoan) => {
            console.log('Loan application successful:', newLoan);
            
            const summary = await fetchLoanSummary();
            const transactions = await fetchTransactions();
            
            if (summary) updateSummary(summary);
            if (transactions) updateTransactionTable(transactions);
            
            closeModal('creditModal');
            document.getElementById('creditForm').reset();
            alert('Loan application submitted successfully! Awaiting admin approval.');
        })
        .catch(error => {
            console.error('Loan application error:', error);
            alert('Error: ' + error.message);
        })
        .finally(() => {
            hideLoading();
        });
}

// Note: Loan repayment functions removed - using simplified transaction view
// Repayments will be handled through admin panel

// ============================
// Initialization
// ============================
async function init() {
    if (!getAuthToken()) {
        redirectToLogin();
        return;
    }

    // Setup event listeners
    const creditBtn = document.getElementById('creditBtn');
    const creditForm = document.getElementById('creditForm');
    const logoutBtn = document.getElementById('logoutBtn');

    if (creditBtn) creditBtn.addEventListener('click', () => openModal('creditModal'));
    if (creditForm) creditForm.addEventListener('submit', handleCreditSubmit);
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
        const summary = await fetchLoanSummary();
        const transactions = await fetchTransactions();
        
        if (summary) updateSummary(summary);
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

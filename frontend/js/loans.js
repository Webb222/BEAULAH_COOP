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

async function fetchLoans() {
    try {
        console.log('Fetching loans from:', `${API_BASE_URL}/loans/`);
        console.log('Auth token:', getAuthToken() ? 'Present' : 'Missing');
        
        const response = await fetch(`${API_BASE_URL}/loans/`, {
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`
            }
        });

        console.log('Loans response status:', response.status);

        if (response.status === 401) {
            console.log('Unauthorized - redirecting to login');
            clearAuthToken();
            redirectToLogin();
            return null;
        }

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Fetch loans failed:', response.status, errorText);
            throw new Error('Failed to fetch loans');
        }
        
        const data = await response.json();
        console.log('Loans fetched:', data);
        return data;
    } catch (error) {
        console.error('Error in fetchLoans:', error);
        throw error;
    }
}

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

async function repayLoan(loanId, amount, note) {
    const response = await fetch(`${API_BASE_URL}/loans/${loanId}/repay`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount, note })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Repayment failed');
    }

    return await response.json();
}

async function cancelLoan(loanId) {
    if (!confirm('Are you sure you want to cancel this loan application?')) {
        return;
    }

    showLoading();
    
    try {
        const response = await fetch(`${API_BASE_URL}/loans/${loanId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Failed to cancel loan');
        }

        // Reload data
        const summary = await fetchLoanSummary();
        const loans = await fetchLoans();
        
        if (summary) updateSummary(summary);
        if (loans) updateLoansDisplay(loans);
        
        // Success - UI already updated, no alert needed
    } catch (error) {
        alert('Error: ' + error.message);
    } finally {
        hideLoading();
    }
}

window.cancelLoan = cancelLoan;

// ============================
// UI Update Functions
// ============================
function updateSummary(summary) {
    document.getElementById('outstanding').textContent = formatCurrency(summary.total_outstanding || 0);
    document.getElementById('monthlyDue').textContent = formatCurrency(summary.monthly_due || 0);
    document.getElementById('totalCollected').textContent = formatCurrency(summary.total_borrowed || 0);
    document.getElementById('activeLoans').textContent = summary.active_loans || 0;
}

function updateLoansDisplay(loans) {
    const container = document.getElementById('activeLoansContainer');
    
    if (!loans || loans.length === 0) {
        container.innerHTML = '<div class="no-data">No loans yet. Apply for your first loan!</div>';
        return;
    }

    container.innerHTML = loans.map(loan => {
        const isPending = loan.status === 'pending';
        const isActive = loan.status === 'active';
        const isCompleted = loan.status === 'completed';
        
        return `
        <div class="loan-card">
            <div class="loan-header">
                <div class="loan-info">
                    <h4>${loan.purpose}</h4>
                    <p style="font-size: 0.875rem; color: var(--gray-600);">
                        Applied: ${formatDate(loan.disbursed_at || new Date())}
                    </p>
                </div>
                <span class="loan-status status-${loan.status}">${loan.status.toUpperCase()}</span>
            </div>
            
            ${isPending ? `
                <div class="info-note" style="margin-top: 1rem;">
                    <p style="margin: 0;"><strong>Awaiting Approval</strong></p>
                    <p style="margin: 0.5rem 0 0 0; font-size: 0.875rem;">Your loan application is being reviewed by admin. Interest rate and repayment schedule will be set upon approval.</p>
                </div>
                <div class="loan-details" style="margin-top: 1rem;">
                    <div class="detail-item">
                        <span class="detail-label">Requested Amount</span>
                        <span class="detail-value">${formatCurrency(loan.principal)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Requested Tenure</span>
                        <span class="detail-value">${loan.tenure_months} months</span>
                    </div>
                </div>
                <div class="loan-actions" style="margin-top: 1rem;">
                    <button class="btn-secondary btn-small" onclick="cancelLoan(${loan.id})" style="background: #fee2e2; color: #991b1b; border-color: #fecaca;">
                        Cancel Application
                    </button>
                </div>
            ` : `
                <div class="loan-details">
                    <div class="detail-item">
                        <span class="detail-label">Principal</span>
                        <span class="detail-value">${formatCurrency(loan.principal)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Interest Rate</span>
                        <span class="detail-value">${loan.interest_rate}% /month</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Tenure</span>
                        <span class="detail-value">${loan.tenure_months} months</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Monthly Payment</span>
                        <span class="detail-value">${formatCurrency(loan.monthly_repayment)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Total Repayable</span>
                        <span class="detail-value">${formatCurrency(loan.total_repayable)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Amount Repaid</span>
                        <span class="detail-value">${formatCurrency(loan.amount_repaid)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Outstanding</span>
                        <span class="detail-value" style="color: var(--blue-primary);">${formatCurrency(loan.outstanding)}</span>
                    </div>
                </div>

                ${isActive ? `
                    <div class="loan-actions">
                        <button class="btn-primary btn-small" onclick="openRepayModal(${loan.id}, ${loan.outstanding}, ${loan.monthly_repayment})">
                            Make Payment
                        </button>
                    </div>
                ` : ''}

                ${loan.payments && loan.payments.length > 0 ? `
                    <div style="margin-top: 1rem;">
                        <h5 style="font-size: 0.875rem; margin-bottom: 0.5rem; color: var(--gray-700);">Payment History</h5>
                        <div style="font-size: 0.75rem;">
                            ${loan.payments.map(p => `
                                <div style="display: flex; justify-content: space-between; padding: 0.25rem 0; color: var(--gray-600);">
                                    <span>${formatDate(p.paid_at)}</span>
                                    <span>${formatCurrency(p.amount)}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            `}
        </div>
    `}).join('');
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

// ============================
// Paystack Integration
// ============================
function initializePaystack(amount, email, onSuccess) {
    const handler = PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: email,
        amount: Math.round(amount * 100), // Convert to kobo and ensure integer
        currency: 'NGN',
        ref: 'LOAN_REPAY_' + Math.floor((Math.random() * 1000000000) + 1),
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
function handleApplyLoan(event) {
    event.preventDefault();
    hideError('loanError');

    const principal = parseFloat(document.getElementById('loanAmount').value);
    const tenure_months = parseInt(document.getElementById('loanTenure').value);
    
    // Get purpose from input field (with datalist)
    const purpose = document.getElementById('loanPurpose').value.trim();
    
    // Get bank details
    const bank_name = document.getElementById('loanBankName').value.trim();
    const account_number = document.getElementById('loanAccountNumber').value.trim();
    const account_name = document.getElementById('loanAccountName').value.trim();
    
    // Get new fields: phone number and guarantor info
    const phone_number = document.getElementById('loanPhoneNumber').value.trim();
    const guarantor_name = document.getElementById('loanGuarantorName').value.trim();
    const guarantor_phone = document.getElementById('loanGuarantorPhone').value.trim();

    if (!purpose) {
        showError('loanError', 'Please enter a loan purpose');
        return;
    }
    
    if (!bank_name || !account_number || !account_name) {
        showError('loanError', 'Please provide all bank account details');
        return;
    }
    
    if (!/^\d{10}$/.test(account_number)) {
        showError('loanError', 'Account number must be exactly 10 digits');
        return;
    }
    
    if (!phone_number || !/^\d{11}$/.test(phone_number)) {
        showError('loanError', 'Please provide a valid 11-digit phone number');
        return;
    }
    
    if (!guarantor_name) {
        showError('loanError', 'Please provide guarantor name');
        return;
    }
    
    if (!guarantor_phone || !/^\d{11}$/.test(guarantor_phone)) {
        showError('loanError', 'Please provide a valid 11-digit guarantor phone number');
        return;
    }

    console.log('Applying for loan:', { principal, tenure_months, purpose, bank_name, account_number, account_name, phone_number, guarantor_name, guarantor_phone });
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
            
            console.log('Fetching updated summary and loans...');
            const summary = await fetchLoanSummary();
            const loans = await fetchLoans();
            
            console.log('Summary:', summary);
            console.log('Loans:', loans);
            
            if (summary) {
                console.log('Updating summary display...');
                updateSummary(summary);
            }
            if (loans) {
                console.log('Updating loans display...', loans.length, 'loans');
                updateLoansDisplay(loans);
            }
            
            closeModal('applyLoanModal');
            document.getElementById('applyLoanForm').reset();
            // Success - UI already updated, no alert needed
        })
        .catch(error => {
            console.error('Loan application error:', error);
            showError('loanError', error.message);
        })
        .finally(() => {
            hideLoading();
        });
}

function openRepayModal(loanId, outstanding, monthlyPayment) {
    document.getElementById('repayLoanId').value = loanId;
    document.getElementById('repayAmount').value = monthlyPayment;
    
    document.getElementById('repaymentInfo').innerHTML = `
        <p><strong>Outstanding Amount:</strong> ${formatCurrency(outstanding)}</p>
        <p><strong>Suggested Payment:</strong> ${formatCurrency(monthlyPayment)}</p>
        <p style="font-size: 0.875rem; color: var(--gray-600); margin-top: 0.5rem;">
            You can pay any amount up to the outstanding balance.
        </p>
    `;
    
    openModal('repayLoanModal');
}

window.openRepayModal = openRepayModal;

function handleRepayLoan(event) {
    event.preventDefault();
    hideError('repayError');

    const loanId = parseInt(document.getElementById('repayLoanId').value);
    const amount = parseFloat(document.getElementById('repayAmount').value);
    const note = document.getElementById('repayNote').value || 'Loan repayment';
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');

    if (!userData.email) {
        showError('repayError', 'User email not found');
        return;
    }

    // Don't show loading yet - wait until after Paystack payment
    
    // Initialize Paystack
    initializePaystack(amount, userData.email, async (reference) => {
        // Now show loading after successful payment
        showLoading();
        
        try {
            await repayLoan(loanId, amount, `${note} (Ref: ${reference})`);
            
            const summary = await fetchLoanSummary();
            const loans = await fetchLoans();
            const transactions = await fetchTransactions();
            
            if (summary) updateSummary(summary);
            if (loans) updateLoansDisplay(loans);
            if (transactions) updateTransactionTable(transactions);
            
            closeModal('repayLoanModal');
            document.getElementById('repayLoanForm').reset();
            // Success - UI already updated, no alert needed
            
        } catch (error) {
            showError('repayError', error.message);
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

    // Setup event listeners
    const applyLoanBtn = document.getElementById('applyLoanBtn');
    const applyLoanForm = document.getElementById('applyLoanForm');
    const repayLoanForm = document.getElementById('repayLoanForm');
    const logoutBtn = document.getElementById('logoutBtn');

    if (applyLoanBtn) applyLoanBtn.addEventListener('click', () => openModal('applyLoanModal'));
    if (applyLoanForm) applyLoanForm.addEventListener('submit', handleApplyLoan);
    if (repayLoanForm) repayLoanForm.addEventListener('submit', handleRepayLoan);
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
        const loans = await fetchLoans();
        const transactions = await fetchTransactions();
        
        if (summary) updateSummary(summary);
        if (loans) updateLoansDisplay(loans);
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

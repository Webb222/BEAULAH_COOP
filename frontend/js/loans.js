// ============================
// Configuration - Use global config from config.js
// ============================
// API_BASE_URL and PAYSTACK_PUBLIC_KEY are loaded from config.js
const MODULE = 'loans';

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

function handleRepaymentAmountInput(event) {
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
    updateRepaymentAmountDisplay();
}

function updateRepaymentAmountDisplay() {
    const amountInput = document.getElementById('debitAmount');
    const feeDisplay = document.getElementById('repayFeeDisplay');
    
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
    } else {
        if (feeDisplay) feeDisplay.innerHTML = '';
    }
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
// Paystack Integration
// ============================
function initializePaystack(amount, email, onSuccess) {
    // Show loading with message
    showLoading();
    
    setTimeout(() => {
        hideLoading();
        
        const handler = PaystackPop.setup({
            key: PAYSTACK_PUBLIC_KEY,
            email: email,
            amount: Math.round(amount * 100), // Convert to kobo and ensure integer
            currency: 'NGN',
            ref: 'LOAN_REPAY_' + Math.floor((Math.random() * 1000000000) + 1),
            callback: function(response) {
                console.log('Payment complete! Reference: ' + response.reference);
                onSuccess(response.reference);
            },
            onClose: function() {
                console.log('Payment window closed');
            }
        });
        
        handler.openIframe();
    }, 300);
}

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

async function fetchPendingLoanApplications() {
    const response = await fetch(`${API_BASE_URL}/loans?status=pending`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (response.status === 401) {
        clearAuthToken();
        redirectToLogin();
        return [];
    }

    if (!response.ok) return [];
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

function renderPendingLoanApplications(applications) {
    const section = document.getElementById('loanApplicationsSection');
    const container = document.getElementById('loanApplicationsContainer');
    const countBadge = document.getElementById('loanApplicationCount');
    
    // Filter only pending applications
    const pendingApplications = applications ? applications.filter(loan => loan.status === 'pending') : [];
    
    if (!pendingApplications || pendingApplications.length === 0) {
        section.style.display = 'none';
        return;
    }
    
    section.style.display = 'block';
    countBadge.textContent = `${pendingApplications.length} pending`;
    
    container.innerHTML = pendingApplications.map(loan => `
        <div class="request-card" style="
            background: var(--surface-secondary);
            border-radius: var(--radius-lg);
            padding: var(--space-4);
            margin-bottom: var(--space-3);
            border: 1px solid var(--border-color);
        ">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: var(--space-3);">
                <div>
                    <div style="font-weight: 600; color: var(--text-primary); margin-bottom: var(--space-1);">
                        ${formatCurrency(loan.principal)}
                    </div>
                    <div style="font-size: 0.8125rem; color: var(--text-secondary);">
                        ${loan.tenure_months} months • ${loan.interest_rate}% interest
                    </div>
                </div>
                <span style="
                    padding: 0.25rem 0.75rem;
                    background: var(--warning-100);
                    color: var(--warning-700);
                    border-radius: var(--radius-full);
                    font-size: 0.75rem;
                    font-weight: 600;
                ">⏳ Pending</span>
            </div>
            
            <div style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: var(--space-2);">
                <strong>Purpose:</strong> ${loan.purpose}
            </div>
            
            <div style="
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: var(--space-2);
                font-size: 0.8125rem;
                padding-top: var(--space-2);
                border-top: 1px solid var(--border-color);
            ">
                <div>
                    <div style="color: var(--text-secondary);">Total Repayable</div>
                    <div style="font-weight: 600; color: var(--text-primary);">${formatCurrency(loan.total_repayable)}</div>
                </div>
                <div>
                    <div style="color: var(--text-secondary);">Applied</div>
                    <div style="font-weight: 600; color: var(--text-primary);">${formatDate(loan.disbursed_at)}</div>
                </div>
            </div>
        </div>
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
            const pendingLoans = await fetchPendingLoanApplications();
            
            if (summary) updateSummary(summary);
            if (transactions) updateTransactionTable(transactions);
            if (pendingLoans) renderPendingLoanApplications(pendingLoans);
            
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

// ── Handle Loan Repayment ─────────────────────────────────────────────────────
let currentActiveLoan = null; // Store the active loan

async function openRepayModal() {
    try {
        showLoading();
        
        // Fetch active loans
        const response = await fetch(`${API_BASE_URL}/loans?status=active`, {
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`
            }
        });
        
        if (!response.ok) {
            throw new Error('Failed to fetch loan details');
        }
        
        const activeLoans = await response.json();
        
        hideLoading();
        
        if (!activeLoans || activeLoans.length === 0) {
            alert('You have no active loans to repay.');
            return;
        }
        
        // Use the first active loan (or sum if multiple - for now, first one)
        currentActiveLoan = activeLoans[0];
        
        // Calculate outstanding balance
        const outstanding = currentActiveLoan.total_repayable - currentActiveLoan.amount_repaid;
        
        // Populate modal with loan details
        document.getElementById('modalTotalRepayable').textContent = formatCurrency(currentActiveLoan.total_repayable);
        document.getElementById('modalAmountRepaid').textContent = formatCurrency(currentActiveLoan.amount_repaid);
        document.getElementById('modalOutstanding').textContent = formatCurrency(outstanding);
        document.getElementById('modalMonthlyPayment').textContent = formatCurrency(currentActiveLoan.monthly_repayment);
        document.getElementById('quickPayMonthly').textContent = formatCurrency(currentActiveLoan.monthly_repayment);
        document.getElementById('quickPayFull').textContent = formatCurrency(outstanding);
        
        // Open the modal
        openModal('debitModal');
        
    } catch (error) {
        hideLoading();
        console.error('Error loading loan details:', error);
        alert('Failed to load loan details. Please try again.');
    }
}

function handleDebitSubmit(event) {
    event.preventDefault();
    hideError('debitError');

    if (!currentActiveLoan) {
        showError('debitError', 'No active loan found. Please close and reopen the modal.');
        return;
    }

    const amountInput = document.getElementById('debitAmount');
    const baseAmount = parseFloat(amountInput.value.replace(/,/g, ''));
    const description = document.getElementById('debitDescription').value.trim() || 'Loan repayment';
    const outstanding = parseFloat(document.getElementById('modalOutstanding').textContent.replace(/[^0-9.]/g, ''));

    console.log('Loan Repayment - Amount entered:', baseAmount, 'Outstanding:', outstanding);
    console.log('Loan details:', {
        tenure: currentActiveLoan.tenure_months,
        disbursed: currentActiveLoan.disbursed_at,
        monthly: currentActiveLoan.monthly_repayment,
        total: currentActiveLoan.total_repayable,
        paid: currentActiveLoan.amount_repaid
    });

    // Validation
    if (!baseAmount || isNaN(baseAmount) || baseAmount <= 0) {
        showError('debitError', 'Please enter a valid amount');
        return;
    }
    
    if (baseAmount < 100) {
        showError('debitError', 'Minimum repayment amount is ₦100');
        return;
    }
    
    // Calculate months elapsed since disbursement
    const disbursedDate = new Date(currentActiveLoan.disbursed_at);
    const currentDate = new Date();
    const monthsElapsed = Math.floor((currentDate - disbursedDate) / (1000 * 60 * 60 * 24 * 30));
    const isLastMonth = monthsElapsed >= (currentActiveLoan.tenure_months - 1);
    
    console.log('Months elapsed:', monthsElapsed, 'Tenure:', currentActiveLoan.tenure_months, 'Is last month:', isLastMonth);
    
    // Last month rule: Must pay full outstanding (or more)
    if (isLastMonth && baseAmount < outstanding) {
        showError('debitError', `This is the final month of your loan. You must pay at least ${formatCurrency(outstanding)} to clear your outstanding balance.`);
        return;
    }
    
    // Before last month: Allow partial payments (₦100+) or overpayment
    // No maximum limit - users can pay more than outstanding if they want

    console.log('Validation passed. Initiating Paystack payment...');

    // Calculate total with Paystack fee
    const calculation = calculateTotalWithFee(baseAmount);
    const totalAmount = calculation.total;
    
    console.log('Payment calculation:', {
        baseAmount: baseAmount,
        fee: calculation.fee,
        totalAmount: totalAmount,
        totalAmountKobo: Math.round(totalAmount * 100)
    });

    // Get user email from localStorage
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    
    if (!userData.email) {
        showError('debitError', 'User email not found');
        return;
    }

    // Initialize Paystack with TOTAL amount (base + fee)
    initializePaystack(totalAmount, userData.email, async (reference) => {
        console.log('Payment successful, reference:', reference);
        
        try {
            showLoading();
            
            // After successful payment, record the loan repayment
            const response = await fetch(`${API_BASE_URL}/loans/${currentActiveLoan.id}/repay`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    amount: baseAmount,
                    note: `${description} (Ref: ${reference})`
                })
            });

            hideLoading();

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Failed to process repayment');
            }

            // Refresh balance and transactions
            const summary = await fetchLoanSummary();
            const transactions = await fetchTransactions();
            const pendingLoans = await fetchPendingLoanApplications();
            
            if (summary) updateSummary(summary);
            if (transactions) updateTransactionTable(transactions);
            if (pendingLoans) renderPendingLoanApplications(pendingLoans);
            
            closeModal('debitModal');
            document.getElementById('debitForm').reset();
            updateRepaymentAmountDisplay(); // Clear fee display
            currentActiveLoan = null; // Clear the stored loan
            
            // Check if loan is fully paid
            const newOutstanding = outstanding - baseAmount;
            if (newOutstanding <= 0) {
                alert('🎉 Congratulations! Your loan has been fully repaid!');
            } else {
                alert(`Loan repayment successful! Remaining balance: ${formatCurrency(newOutstanding)}`);
            }
            
        } catch (error) {
            hideLoading();
            console.error('Error processing repayment:', error);
            alert('Payment successful but failed to update records. Please contact support with reference: ' + reference);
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
    const creditBtn = document.getElementById('creditBtn');
    const debitBtn = document.getElementById('debitBtn');
    const creditForm = document.getElementById('creditForm');
    const debitForm = document.getElementById('debitForm');
    const logoutBtn = document.getElementById('logoutBtn');

    if (creditBtn) creditBtn.addEventListener('click', () => openModal('creditModal'));
    if (debitBtn) debitBtn.addEventListener('click', () => openRepayModal());
    if (creditForm) creditForm.addEventListener('submit', handleCreditSubmit);
    if (debitForm) debitForm.addEventListener('submit', handleDebitSubmit);
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to logout?')) {
                clearAuthToken();
                redirectToLogin();
            }
        });
    }
    
    // Quick payment buttons
    document.querySelectorAll('.quick-pay-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const type = this.getAttribute('data-type');
            const amount = this.querySelector('div:last-child').textContent.replace(/[^0-9.]/g, '');
            const amountInput = document.getElementById('debitAmount');
            amountInput.value = amount;
            // Format with commas and update fee display
            handleRepaymentAmountInput({ target: amountInput });
        });
    });

    // Update user name
    updateUserName();

    // Load data
    showLoading();
    try {
        const summary = await fetchLoanSummary();
        const transactions = await fetchTransactions();
        const pendingLoans = await fetchPendingLoanApplications();
        
        if (summary) updateSummary(summary);
        if (transactions) updateTransactionTable(transactions);
        if (pendingLoans) renderPendingLoanApplications(pendingLoans);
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

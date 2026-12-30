// ============================
// Configuration - Use global config from config.js
// ============================
// API_BASE_URL and PAYSTACK_PUBLIC_KEY are loaded from config.js
const MODULE = 'shares';

// Paystack fee configuration (1.8% to cover their 1.5% + buffer)
const PAYSTACK_FEE_PERCENTAGE = 0.018; // 1.8%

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
    // Remove all non-digit characters except decimal point
    const cleanValue = value.toString().replace(/[^\d.]/g, '');
    
    // Split into integer and decimal parts
    const parts = cleanValue.split('.');
    const integerPart = parts[0];
    const decimalPart = parts[1];
    
    // Add commas to integer part
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    
    // Return with decimal if exists
    return decimalPart !== undefined ? `${formattedInteger}.${decimalPart}` : formattedInteger;
}

function handleAmountInput(event) {
    const input = event.target;
    const cursorPosition = input.selectionStart;
    const oldValue = input.value;
    const oldLength = oldValue.length;
    
    // Get raw number value (remove commas)
    const rawValue = oldValue.replace(/,/g, '');
    
    // Format with commas
    const formattedValue = formatNumberWithCommas(rawValue);
    
    // Update input value
    input.value = formattedValue;
    
    // Adjust cursor position after formatting
    const newLength = formattedValue.length;
    const lengthDiff = newLength - oldLength;
    input.setSelectionRange(cursorPosition + lengthDiff, cursorPosition + lengthDiff);
    
    // Update fee display
    updateAmountDisplay();
}

function updateAmountDisplay() {
    const amountInput = document.getElementById('creditAmount');
    const feeDisplay = document.getElementById('feeDisplay');
    const totalDisplay = document.getElementById('totalDisplay');
    
    if (!amountInput) return;
    
    // Get raw number (remove commas)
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
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
    } else {
        console.error(`Modal not found: ${modalId}`);
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
    }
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

    // Get raw number (remove commas)
    const baseAmount = parseFloat(document.getElementById('creditAmount').value.replace(/,/g, ''));
    const description = document.getElementById('creditDescription').value.trim();
    
    if (!description) {
        showError('creditError', 'Please enter or select a purpose');
        return;
    }
    
    // Calculate total with Paystack fee
    const calculation = calculateTotalWithFee(baseAmount);
    const totalAmount = calculation.total;
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');

    if (!userData.email) {
        showError('creditError', 'User email not found');
        return;
    }

    showLoading();
    
    // Initialize Paystack with TOTAL amount (base + fee)
    initializePaystack(totalAmount, userData.email, async (reference) => {
        try {
            // Record the BASE amount (what user intended to pay)
            await makeDeposit(baseAmount, description + ` (Ref: ${reference})`);
            
            // Refresh data
            const balance = await fetchBalance();
            const transactions = await fetchTransactions();
            
            if (balance) updateBalance(balance);
            if (transactions) updateTransactionTable(transactions);
            
            closeModal('creditModal');
            document.getElementById('creditForm').reset();
            document.getElementById('customDescriptionGroup').style.display = 'none';
            updateAmountDisplay(); // Clear fee display
            
        } catch (error) {
            showError('creditError', error.message);
        } finally {
            hideLoading();
        }
    });
}

/* ============================
   DVA PAYMENT FEATURE - DISABLED
   Waiting for Paystack DVA approval
   ============================

// Store payment details for later use
window.pendingPayment = {
    amount,
    description,
    email: userData.email
};

// Close credit modal and show payment method selection
closeModal('creditModal');
openModal('paymentMethodModal');

// Handle DVA (Bank Transfer) payment option
async function handleDVAPayment() {
    const { amount, description } = window.pendingPayment;
    
    closeModal('paymentMethodModal');
    showLoading();
    
    try {
        // Generate reference
        const reference = `SHARES_${Date.now()}${Math.floor(Math.random() * 1000)}`;
        
        // Initialize DVA payment
        const response = await fetch(`${API_BASE_URL}/dva/init`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                module: MODULE,
                amount: amount,
                reference: reference
            })
        });
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Failed to initialize payment');
        }
        
        const data = await response.json();
        
        // Show DVA transfer instructions
        displayDVAInstructions(data.payment, description);
        
    } catch (error) {
        hideLoading();
        alert(error.message);
        openModal('creditModal'); // Go back to amount input
    }
}

// Display DVA transfer instructions
function displayDVAInstructions(payment, description) {
    hideLoading();
    
    // Populate DVA modal
    document.getElementById('dvaAccountNumber').textContent = payment.account.account_number;
    document.getElementById('dvaBankName').textContent = payment.account.bank_name;
    document.getElementById('dvaAccountName').textContent = payment.account.account_name;
    document.getElementById('dvaAmount').textContent = formatCurrency(payment.amount);
    document.getElementById('dvaReference').textContent = payment.reference;
    
    // Store for polling
    window.currentPaymentReference = payment.reference;
    window.currentPaymentDescription = description;
    
    // Setup copy buttons
    document.getElementById('copyAccountBtn').onclick = () => {
        navigator.clipboard.writeText(payment.account.account_number);
        showTemporaryMessage('Account number copied!');
    };
    
    document.getElementById('copyReferenceBtn').onclick = () => {
        navigator.clipboard.writeText(payment.reference);
        showTemporaryMessage('Reference copied!');
    };
    
    openModal('dvaInstructionsModal');
    
    // Start polling for payment confirmation
    startPaymentPolling(payment.reference, description);
}

// Poll backend to check if payment has been received
let pollingInterval;
function startPaymentPolling(reference, description) {
    // Clear any existing polling
    if (pollingInterval) {
        clearInterval(pollingInterval);
    }
    
    // Poll every 5 seconds
    pollingInterval = setInterval(async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/dva/pending/${reference}`, {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });
            
            if (response.ok) {
                const data = await response.json();
                
                if (data.payment.status === 'completed') {
                    // Payment received!
                    clearInterval(pollingInterval);
                    closeModal('dvaInstructionsModal');
                    
                    // Refresh balance and transactions
                    const balance = await fetchBalance();
                    const transactions = await fetchTransactions();
                    
                    if (balance) updateBalance(balance);
                    if (transactions) updateTransactionTable(transactions);
                    
                    document.getElementById('creditForm').reset();
                    document.getElementById('customDescriptionGroup').style.display = 'none';
                    
                    showTemporaryMessage(`✅ Payment received! ₦${payment.amount} credited.`, 5000);
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000);
}

// Handle Paystack (Card/Other) payment option
function handlePaystackPayment() {
    const { amount, description, email } = window.pendingPayment;
    
    closeModal('paymentMethodModal');
    showLoading();
    
    // Initialize Paystack
    initializePaystack(amount, email, async (reference) => {
        try {
            // After successful payment, record the deposit
            await makeDeposit(amount, description + ` (Ref: ${reference})`);
            
            // Refresh data
            const balance = await fetchBalance();
            const transactions = await fetchTransactions();
            
            if (balance) updateBalance(balance);
            if (transactions) updateTransactionTable(transactions);
            
            document.getElementById('creditForm').reset();
            document.getElementById('customDescriptionGroup').style.display = 'none';
            
        } catch (error) {
            showError('creditError', error.message);
        } finally {
            hideLoading();
        }
    });
}

// Show temporary message
function showTemporaryMessage(message, duration = 3000) {
    const msgDiv = document.createElement('div');
    msgDiv.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 15px 25px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 10000;
        font-size: 14px;
    `;
    msgDiv.textContent = message;
    document.body.appendChild(msgDiv);
    
    setTimeout(() => {
        msgDiv.style.opacity = '0';
        msgDiv.style.transition = 'opacity 0.3s';
        setTimeout(() => msgDiv.remove(), 300);
    }, duration);
}

// Make these functions globally available
window.handleDVAPayment = handleDVAPayment;
window.handlePaystackPayment = handlePaystackPayment;

   END OF DVA CODE - DISABLED
   ============================ */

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

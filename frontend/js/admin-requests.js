// ══════════════════════════════════════════════════════════════════════════════
// ADMIN REQUESTS PAGE - Loan Applications & Withdrawal Requests
// ══════════════════════════════════════════════════════════════════════════════

const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';`n`n// Remove trailing slash if present`nAPI_BASE_URL = API_BASE_URL.replace(/\/$/, '');

// ── Authentication ────────────────────────────────────────────────────────────

function checkAuth() {
    const token = localStorage.getItem('access_token');
    const isAdmin = localStorage.getItem('is_admin');
    
    if (!token || isAdmin !== 'true') {
        window.location.href = '/pages/admin-login.html';
        return false;
    }
    return true;
}

function getAuthHeaders() {
    return {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        'Content-Type': 'application/json'
    };
}

// ── Loading State ─────────────────────────────────────────────────────────────

function showLoading() {
    document.getElementById('loadingOverlay').classList.add('active');
}

function hideLoading() {
    document.getElementById('loadingOverlay').classList.remove('active');
}

// ── Helper Functions ──────────────────────────────────────────────────────────

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 2
    }).format(amount || 0);
}

// ── Load Pending Requests ─────────────────────────────────────────────────────

async function loadPendingRequests() {
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/requests/pending`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            throw new Error('Failed to load pending requests');
        }
        
        const data = await response.json();
        renderPendingRequests(data);
        
    } catch (error) {
        console.error('Error loading pending requests:', error);
        const container = document.getElementById('requestsContainer');
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">❌</div>
                <h3>Failed to load requests</h3>
                <p style="color: var(--gray-600); margin-top: 0.5rem;">${error.message}</p>
                <button onclick="loadPendingRequests()" style="margin-top: 1rem; padding: 0.75rem 1.5rem; background: var(--blue-primary); color: white; border: none; border-radius: 8px; cursor: pointer;">
                    🔄 Retry
                </button>
            </div>
        `;
    } finally {
        hideLoading();
    }
}

// ── Render Pending Requests ───────────────────────────────────────────────────

function renderPendingRequests(data) {
    const container = document.getElementById('requestsContainer');
    
    const totalLoans = data.loans?.length || 0;
    const totalWithdrawals = data.withdrawals?.length || 0;
    const totalRequests = totalLoans + totalWithdrawals;
    
    // Update stats
    document.getElementById('totalPending').textContent = totalRequests;
    document.getElementById('totalLoans').textContent = totalLoans;
    document.getElementById('totalWithdrawals').textContent = totalWithdrawals;
    
    if (totalRequests === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">✅</div>
                <h3>No pending requests</h3>
                <p style="color: var(--gray-600); margin-top: 0.5rem;">All requests have been processed</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    
    // Render loan applications
    if (data.loans && data.loans.length > 0) {
        html += '<h2 style="margin-bottom: 1rem; color: var(--gray-700);">💳 Loan Applications</h2>';
        
        data.loans.forEach(loan => {
            const requestDate = new Date(loan.created_at).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            
            html += `
                <div class="request-card">
                    <div class="request-header">
                        <div>
                            <span class="request-type-badge badge-loan">LOAN APPLICATION</span>
                            <h3>${loan.user.full_name} (${loan.user.member_id})</h3>
                            <p style="color: var(--gray-500); font-size: 0.875rem; margin: 0.25rem 0 0 0;">
                                Applied on: ${requestDate}
                            </p>
                        </div>
                        <div class="request-actions">
                            <button class="btn-approve" onclick="approveLoan(${loan.id})">✓ Approve</button>
                            <button class="btn-reject" onclick="rejectLoan(${loan.id})">✗ Reject</button>
                        </div>
                    </div>
                    <div class="request-details">
                        <div>
                            <strong>Loan Amount</strong>
                            <div style="font-size: 1.25rem; font-weight: 700; color: var(--blue-primary);">
                                ${formatCurrency(loan.principal)}
                            </div>
                        </div>
                        <div>
                            <strong>Tenure</strong>
                            <div style="font-size: 1.125rem; font-weight: 600;">
                                ${loan.tenure_months} months
                            </div>
                        </div>
                        <div>
                            <strong>Purpose</strong>
                            <div style="font-size: 0.9375rem;">
                                ${loan.purpose || 'Not specified'}
                            </div>
                        </div>
                        <div>
                            <strong>Member's Shares Balance</strong>
                            <div style="font-size: 1.125rem; font-weight: 600; color: #8b5cf6;">
                                ${formatCurrency(loan.user.balances?.shares || 0)}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });
    }
    
    // Render withdrawal requests
    if (data.withdrawals && data.withdrawals.length > 0) {
        html += '<h2 style="margin: 2rem 0 1rem 0; color: var(--gray-700);">💸 Withdrawal Requests</h2>';
        
        data.withdrawals.forEach(withdrawal => {
            const requestDate = new Date(withdrawal.created_at).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            
            const moduleColor = {
                'deposits': '#3b82f6',
                'savings': '#10b981',
                'loans': '#f59e0b'
            }[withdrawal.module] || '#6b7280';
            
            html += `
                <div class="request-card">
                    <div class="request-header">
                        <div>
                            <span class="request-type-badge badge-withdrawal" style="background: rgba(239, 68, 68, 0.2); color: ${moduleColor};">
                                ${withdrawal.module.toUpperCase()} WITHDRAWAL
                            </span>
                            <h3>${withdrawal.user.full_name} (${withdrawal.user.member_id})</h3>
                            <p style="color: var(--gray-500); font-size: 0.875rem; margin: 0.25rem 0 0 0;">
                                Requested on: ${requestDate}
                            </p>
                        </div>
                        <div class="request-actions">
                            <button class="btn-approve" onclick="approveWithdrawal(${withdrawal.id})">✓ Approve</button>
                            <button class="btn-reject" onclick="rejectWithdrawal(${withdrawal.id})">✗ Reject</button>
                        </div>
                    </div>
                    <div class="request-details">
                        <div>
                            <strong>Withdrawal Amount</strong>
                            <div style="font-size: 1.25rem; font-weight: 700; color: #ef4444;">
                                ${formatCurrency(withdrawal.amount)}
                            </div>
                        </div>
                        <div>
                            <strong>Bank Details</strong>
                            <div style="font-size: 0.9375rem;">
                                ${withdrawal.bank_name}<br>
                                ${withdrawal.account_number}<br>
                                <span style="color: var(--gray-600);">${withdrawal.account_name}</span>
                            </div>
                        </div>
                        <div>
                            <strong>Reason</strong>
                            <div style="font-size: 0.9375rem;">
                                ${withdrawal.reason || 'Not specified'}
                            </div>
                        </div>
                        <div>
                            <strong>Available Balance</strong>
                            <div style="font-size: 1.125rem; font-weight: 600; color: ${moduleColor};">
                                ${formatCurrency(withdrawal.user.balances?.[withdrawal.module] || 0)}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });
    }
    
    container.innerHTML = html;
}

// ── Approve Loan ──────────────────────────────────────────────────────────────

async function approveLoan(loanId) {
    const interestRate = prompt('Enter interest rate (% per month):');
    
    if (interestRate === null) return; // User cancelled
    
    const rate = parseFloat(interestRate);
    if (isNaN(rate) || rate < 0) {
        alert('Invalid interest rate. Please enter a valid number.');
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/loans/${loanId}/approve?interest_rate=${rate}`, {
            method: 'PUT',
            headers: getAuthHeaders()
        });
        
        hideLoading();
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to approve loan');
        }
        
        alert(`✅ Loan approved successfully!\n\nInterest Rate: ${rate}% per month`);
        loadPendingRequests(); // Reload
        
    } catch (error) {
        hideLoading();
        console.error('Error approving loan:', error);
        alert('❌ ' + (error.message || 'Failed to approve loan'));
    }
}

// ── Reject Loan ───────────────────────────────────────────────────────────────

async function rejectLoan(loanId) {
    if (!confirm('Are you sure you want to reject this loan application?\n\nThis action cannot be undone.')) {
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/loans/${loanId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        
        hideLoading();
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to reject loan');
        }
        
        alert('✅ Loan application rejected successfully');
        loadPendingRequests(); // Reload
        
    } catch (error) {
        hideLoading();
        console.error('Error rejecting loan:', error);
        alert('❌ ' + (error.message || 'Failed to reject loan'));
    }
}

// ── Approve Withdrawal ────────────────────────────────────────────────────────

async function approveWithdrawal(withdrawalId) {
    if (!confirm('Approve this withdrawal request?\n\nThe amount will be debited from the member\'s account.')) {
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/withdrawals/${withdrawalId}/approve`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        
        hideLoading();
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to approve withdrawal');
        }
        
        alert('✅ Withdrawal approved successfully');
        loadPendingRequests(); // Reload
        
    } catch (error) {
        hideLoading();
        console.error('Error approving withdrawal:', error);
        alert('❌ ' + (error.message || 'Failed to approve withdrawal'));
    }
}

// ── Reject Withdrawal ─────────────────────────────────────────────────────────

async function rejectWithdrawal(withdrawalId) {
    if (!confirm('Are you sure you want to reject this withdrawal request?\n\nThis action cannot be undone.')) {
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/withdrawals/${withdrawalId}/reject`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        
        hideLoading();
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to reject withdrawal');
        }
        
        alert('✅ Withdrawal request rejected');
        loadPendingRequests(); // Reload
        
    } catch (error) {
        hideLoading();
        console.error('Error rejecting withdrawal:', error);
        alert('❌ ' + (error.message || 'Failed to reject withdrawal'));
    }
}

// ── Initialize ────────────────────────────────────────────────────────────────

if (checkAuth()) {
    loadPendingRequests();
    
    // Auto-refresh every 30 seconds
    setInterval(loadPendingRequests, 30000);
}

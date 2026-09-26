// ══════════════════════════════════════════════════════════════════════════════
// ADMIN REQUESTS PAGE - Loan Applications & Withdrawal Requests
// ══════════════════════════════════════════════════════════════════════════════

const API_BASE_URL =
    window.location.hostname === 'localhost' || window.location.protocol === 'capacitor:'
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`
        : window.location.origin + '/api';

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
    // Store data for detail views
    currentRequests = data;
    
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
            // Parse date properly - use created_at or disbursed_at
            const dateStr = loan.created_at || loan.disbursed_at;
            let requestDate = 'Date not available';
            if (dateStr) {
                try {
                    const date = new Date(dateStr);
                    if (!isNaN(date.getTime())) {
                        requestDate = date.toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        });
                    }
                } catch (e) {
                    console.error('Date parsing error:', e);
                }
            }
            
            const society = loan.user.society || 'N/A';
            
            html += `
                <div class="request-card" style="cursor: pointer;" onclick="viewLoanDetails(${loan.id})">
                    <div class="request-header">
                        <div>
                            <span class="request-type-badge badge-loan">LOAN APPLICATION</span>
                            <h3>${loan.user.full_name} (${loan.user.member_id})</h3>
                            <p style="color: var(--gray-500); font-size: 0.875rem; margin: 0.25rem 0 0 0;">
                                🏛️ ${society} • Applied on: ${requestDate}
                            </p>
                        </div>
                        <div class="request-actions" onclick="event.stopPropagation()">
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
                            <strong>Guarantor</strong>
                            <div style="font-size: 0.9375rem;">
                                ${loan.guarantor_name || 'Not provided'}<br>
                                <span style="color: var(--gray-600);">${loan.guarantor_phone || ''}</span>
                            </div>
                        </div>
                        <div>
                            <strong>Applicant Phone</strong>
                            <div style="font-size: 0.9375rem;">
                                ${loan.phone_number || 'Not provided'}
                            </div>
                        </div>
                        <div>
                            <strong>Member's Shares Balance</strong>
                            <div style="font-size: 1.125rem; font-weight: 600; color: #8b5cf6;">
                                ${formatCurrency(loan.user.balances?.shares || 0)}
                            </div>
                        </div>
                    </div>
                    <p style="margin-top: 0.75rem; font-size: 0.875rem; color: var(--gray-500); font-style: italic;">
                        💡 Click card for full details
                    </p>
                </div>
            `;
        });
    }
    
    // Render withdrawal requests
    if (data.withdrawals && data.withdrawals.length > 0) {
        html += '<h2 style="margin: 2rem 0 1rem 0; color: var(--gray-700);">💸 Withdrawal Requests</h2>';
        
        data.withdrawals.forEach(withdrawal => {
            // Parse date properly
            const dateStr = withdrawal.created_at || withdrawal.requested_at;
            let requestDate = 'Date not available';
            if (dateStr) {
                try {
                    const date = new Date(dateStr);
                    if (!isNaN(date.getTime())) {
                        requestDate = date.toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        });
                    }
                } catch (e) {
                    console.error('Date parsing error:', e);
                }
            }
            
            const society = withdrawal.user.society || 'N/A';
            
            const moduleColor = {
                'deposits': '#3b82f6',
                'savings': '#10b981',
                'loans': '#f59e0b'
            }[withdrawal.module] || '#6b7280';
            
            html += `
                <div class="request-card" style="cursor: pointer;" onclick="viewWithdrawalDetails(${withdrawal.id})">
                    <div class="request-header">
                        <div>
                            <span class="request-type-badge badge-withdrawal" style="background: rgba(239, 68, 68, 0.2); color: ${moduleColor};">
                                ${withdrawal.module.toUpperCase()} WITHDRAWAL
                            </span>
                            <h3>${withdrawal.user.full_name} (${withdrawal.user.member_id})</h3>
                            <p style="color: var(--gray-500); font-size: 0.875rem; margin: 0.25rem 0 0 0;">
                                🏛️ ${society} • Requested on: ${requestDate}
                            </p>
                        </div>
                        <div class="request-actions" onclick="event.stopPropagation()">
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
                    <p style="margin-top: 0.75rem; font-size: 0.875rem; color: var(--gray-500); font-style: italic;">
                        💡 Click card for full details
                    </p>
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
        const response = await fetch(`${API_BASE_URL}/loans/${loanId}/reject`, {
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

// Store current data for detail views
let currentRequests = { loans: [], withdrawals: [] };

function viewLoanDetails(loanId) {
    const loan = currentRequests.loans.find(l => l.id === loanId);
    if (!loan) {
        alert('Loan not found');
        return;
    }
    
    const dateStr = loan.created_at || loan.disbursed_at;
    let requestDate = 'Date not available';
    if (dateStr) {
        try {
            const date = new Date(dateStr);
            if (!isNaN(date.getTime())) {
                requestDate = date.toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }
        } catch (e) {
            console.error('Date parsing error:', e);
        }
    }
    
    const detailHTML = `
        <div style="padding: 2rem; background: white; border-radius: 12px; max-width: 800px; margin: 2rem auto;">
            <h2 style="margin: 0 0 1.5rem 0;">💳 Loan Application Details</h2>
            
            <div style="display: grid; gap: 1.5rem;">
                <div style="padding: 1rem; background: #f9fafb; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">👤 Applicant Information</h3>
                    <p style="margin: 0.25rem 0;"><strong>Name:</strong> ${loan.user.full_name}</p>
                    <p style="margin: 0.25rem 0;"><strong>Member ID:</strong> ${loan.user.member_id}</p>
                    <p style="margin: 0.25rem 0;"><strong>Email:</strong> ${loan.user.email}</p>
                    <p style="margin: 0.25rem 0;"><strong>Society:</strong> ${loan.user.society || 'N/A'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Phone:</strong> ${loan.phone_number || 'Not provided'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Applied on:</strong> ${requestDate}</p>
                </div>
                
                <div style="padding: 1rem; background: #f9fafb; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">💰 Loan Details</h3>
                    <p style="margin: 0.25rem 0;"><strong>Amount Requested:</strong> ${formatCurrency(loan.principal)}</p>
                    <p style="margin: 0.25rem 0;"><strong>Tenure:</strong> ${loan.tenure_months} months</p>
                    <p style="margin: 0.25rem 0;"><strong>Purpose:</strong> ${loan.purpose || 'Not specified'}</p>
                </div>
                
                <div style="padding: 1rem; background: #eff6ff; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">🏦 Disbursement Account Details</h3>
                    <p style="margin: 0.25rem 0;"><strong>Bank Name:</strong> ${loan.bank_name || 'Not provided'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Account Number:</strong> ${loan.account_number || 'Not provided'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Account Name:</strong> ${loan.account_name || 'Not provided'}</p>
                </div>
                
                <div style="padding: 1rem; background: #f0fdf4; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">🤝 Guarantor Information</h3>
                    <p style="margin: 0.25rem 0;"><strong>Guarantor Name:</strong> ${loan.guarantor_name || 'Not provided'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Guarantor Phone:</strong> ${loan.guarantor_phone || 'Not provided'}</p>
                </div>
                
                <div style="padding: 1rem; background: #fef3c7; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">📊 Member's Financial Status</h3>
                    <p style="margin: 0.25rem 0;"><strong>Shares Balance:</strong> ${formatCurrency(loan.user.balances?.shares || 0)}</p>
                    <p style="margin: 0.25rem 0;"><strong>Savings Balance:</strong> ${formatCurrency(loan.user.balances?.savings || 0)}</p>
                    <p style="margin: 0.25rem 0;"><strong>Deposits Balance:</strong> ${formatCurrency(loan.user.balances?.deposits || 0)}</p>
                </div>
                
                <div style="display: flex; gap: 1rem; justify-content: center; margin-top: 1rem;">
                    <button class="btn-approve" onclick="approveLoan(${loan.id}); document.getElementById('detailModal').style.display='none';" style="padding: 0.875rem 2rem; font-size: 1rem;">
                        ✓ Approve Loan
                    </button>
                    <button class="btn-reject" onclick="rejectLoan(${loan.id}); document.getElementById('detailModal').style.display='none';" style="padding: 0.875rem 2rem; font-size: 1rem;">
                        ✗ Reject Loan
                    </button>
                    <button onclick="document.getElementById('detailModal').style.display='none'" style="padding: 0.875rem 2rem; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 1rem; font-weight: 600;">
                        Close
                    </button>
                </div>
            </div>
        </div>
    `;
    
    showDetailModal(detailHTML);
}

function viewWithdrawalDetails(withdrawalId) {
    const withdrawal = currentRequests.withdrawals.find(w => w.id === withdrawalId);
    if (!withdrawal) {
        alert('Withdrawal request not found');
        return;
    }
    
    const dateStr = withdrawal.created_at || withdrawal.requested_at;
    let requestDate = 'Date not available';
    if (dateStr) {
        try {
            const date = new Date(dateStr);
            if (!isNaN(date.getTime())) {
                requestDate = date.toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }
        } catch (e) {
            console.error('Date parsing error:', e);
        }
    }
    
    const moduleColor = {
        'deposits': '#3b82f6',
        'savings': '#10b981',
        'loans': '#f59e0b'
    }[withdrawal.module] || '#6b7280';
    
    const detailHTML = `
        <div style="padding: 2rem; background: white; border-radius: 12px; max-width: 800px; margin: 2rem auto;">
            <h2 style="margin: 0 0 1.5rem 0;">💸 Withdrawal Request Details</h2>
            
            <div style="display: grid; gap: 1.5rem;">
                <div style="padding: 1rem; background: #f9fafb; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">👤 Member Information</h3>
                    <p style="margin: 0.25rem 0;"><strong>Name:</strong> ${withdrawal.user.full_name}</p>
                    <p style="margin: 0.25rem 0;"><strong>Member ID:</strong> ${withdrawal.user.member_id}</p>
                    <p style="margin: 0.25rem 0;"><strong>Email:</strong> ${withdrawal.user.email}</p>
                    <p style="margin: 0.25rem 0;"><strong>Society:</strong> ${withdrawal.user.society || 'N/A'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Requested on:</strong> ${requestDate}</p>
                </div>
                
                <div style="padding: 1rem; background: #fef2f2; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">💰 Withdrawal Details</h3>
                    <p style="margin: 0.25rem 0;"><strong>Module:</strong> ${withdrawal.module.toUpperCase()}</p>
                    <p style="margin: 0.25rem 0;"><strong>Amount:</strong> <span style="color: #ef4444; font-weight: 700; font-size: 1.25rem;">${formatCurrency(withdrawal.amount)}</span></p>
                    <p style="margin: 0.25rem 0;"><strong>Reason:</strong> ${withdrawal.reason || 'Not specified'}</p>
                    <p style="margin: 0.25rem 0;"><strong>Available Balance:</strong> <span style="color: ${moduleColor}; font-weight: 600;">${formatCurrency(withdrawal.user.balances?.[withdrawal.module] || 0)}</span></p>
                </div>
                
                <div style="padding: 1rem; background: #eff6ff; border-radius: 8px;">
                    <h3 style="margin: 0 0 0.5rem 0; font-size: 1.125rem;">🏦 Bank Details</h3>
                    <p style="margin: 0.25rem 0;"><strong>Bank Name:</strong> ${withdrawal.bank_name}</p>
                    <p style="margin: 0.25rem 0;"><strong>Account Number:</strong> ${withdrawal.account_number}</p>
                    <p style="margin: 0.25rem 0;"><strong>Account Name:</strong> ${withdrawal.account_name}</p>
                </div>
                
                <div style="display: flex; gap: 1rem; justify-content: center; margin-top: 1rem;">
                    <button class="btn-approve" onclick="approveWithdrawal(${withdrawal.id}); document.getElementById('detailModal').style.display='none';" style="padding: 0.875rem 2rem; font-size: 1rem;">
                        ✓ Approve Withdrawal
                    </button>
                    <button class="btn-reject" onclick="rejectWithdrawal(${withdrawal.id}); document.getElementById('detailModal').style.display='none';" style="padding: 0.875rem 2rem; font-size: 1rem;">
                        ✗ Reject Withdrawal
                    </button>
                    <button onclick="document.getElementById('detailModal').style.display='none'" style="padding: 0.875rem 2rem; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 1rem; font-weight: 600;">
                        Close
                    </button>
                </div>
            </div>
        </div>
    `;
    
    showDetailModal(detailHTML);
}

function showDetailModal(htmlContent) {
    let modal = document.getElementById('detailModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'detailModal';
        modal.style.cssText = 'display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.7); z-index: 2000; overflow-y: auto; padding: 1rem;';
        modal.onclick = (e) => {
            if (e.target === modal) modal.style.display = 'none';
        };
        document.body.appendChild(modal);
    }
    modal.innerHTML = htmlContent;
    modal.style.display = 'block';
}

if (checkAuth()) {
    loadPendingRequests();
}

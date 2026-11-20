// ══════════════════════════════════════════════════════════════════════════════
// ADMIN DASHBOARD - Overview with Real Data
// ══════════════════════════════════════════════════════════════════════════════

const API_BASE_URL =
    window.location.hostname === 'localhost' || window.location.protocol === 'capacitor:'
        ? 'https://beaulah-coop.onrender.com/api'
        : window.location.hostname.includes('onrender.com')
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
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.classList.add('active');
}

function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.classList.remove('active');
}

// ── Helper Functions ──────────────────────────────────────────────────────────

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(amount || 0);
}

function timeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);
    
    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
    
    return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

function getActivityIcon(module, txType) {
    const icons = {
        shares: '🪑',
        loans: '💰',
        savings: '💵',
        deposits: '💳'
    };
    return icons[module] || '📋';
}

function getActivityColor(module) {
    const colors = {
        shares: 'blue',
        loans: 'orange',
        savings: 'green',
        deposits: 'blue'
    };
    return colors[module] || 'blue';
}

// ── Load Dashboard Stats ──────────────────────────────────────────────────────

async function loadDashboardStats() {
    try {
        const statsResponse = await fetch(`${API_BASE_URL}/admin/stats`, {
            headers: getAuthHeaders()
        });
        
        if (statsResponse.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (statsResponse.ok) {
            const stats = await statsResponse.json();
            
            const totalMembersEl = document.getElementById('totalMembers');
            const totalSharesEl = document.getElementById('totalShares');
            const totalSavingsEl = document.getElementById('totalSavings');
            const totalLoansEl = document.getElementById('totalLoans');
            const totalDepositsEl = document.getElementById('totalDeposits');
            const pendingRequestsEl = document.getElementById('pendingRequests');
            const sidebarBadge = document.getElementById('sidebarRequestsBadge');
            
            if (totalMembersEl) totalMembersEl.textContent = stats.total_members || 0;
            if (totalSharesEl) totalSharesEl.textContent = formatCurrency(stats.total_shares || 0);
            if (totalSavingsEl) totalSavingsEl.textContent = formatCurrency(stats.total_savings || 0);
            if (totalLoansEl) totalLoansEl.textContent = formatCurrency(stats.total_loans || 0);
            if (totalDepositsEl) totalDepositsEl.textContent = formatCurrency(stats.total_deposits || 0);
            
            const totalPending = (stats.pending_loans || 0) + (stats.pending_withdrawals || 0);
            
            if (pendingRequestsEl) {
                pendingRequestsEl.textContent = totalPending;
            }
            
            // Update sidebar badge
            if (sidebarBadge) {
                if (totalPending > 0) {
                    sidebarBadge.textContent = totalPending;
                    sidebarBadge.style.display = 'flex';
                } else {
                    sidebarBadge.style.display = 'none';
                }
            }
        } else {
            console.error('Failed to load stats:', statsResponse.status);
        }
        
    } catch (error) {
        console.error('Error loading dashboard stats:', error);
    }
}

// ── Load Recent Activity ──────────────────────────────────────────────────────

async function loadRecentActivity() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/transactions/all?limit=10`, {
            headers: getAuthHeaders()
        });
        
        if (response.ok) {
            const transactions = await response.json();
            const activityList = document.querySelector('.activity-list');
            
            if (!activityList) return;
            
            if (transactions.length === 0) {
                activityList.innerHTML = `
                    <div style="text-align: center; padding: var(--space-5); color: var(--text-secondary);">
                        <p>No recent activity</p>
                    </div>
                `;
                return;
            }
            
            activityList.innerHTML = transactions.map(tx => {
                const actionText = tx.tx_type === 'credit' ? 'deposited' : 'withdrew';
                const moduleText = tx.module.charAt(0).toUpperCase() + tx.module.slice(1);
                
                return `
                    <div class="activity-item">
                        <div class="activity-icon ${getActivityColor(tx.module)}">
                            ${getActivityIcon(tx.module, tx.tx_type)}
                        </div>
                        <div class="activity-content">
                            <h4>${tx.user.full_name} ${actionText} to ${moduleText}</h4>
                            <p>${formatCurrency(tx.amount)} - ${tx.description}</p>
                        </div>
                        <span class="activity-time">${timeAgo(tx.created_at)}</span>
                    </div>
                `;
            }).join('');
        }
    } catch (error) {
        console.error('Error loading recent activity:', error);
    }
}

// ── Load Pending Requests ─────────────────────────────────────────────────────

async function loadPendingRequests() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/requests/pending`, {
            headers: getAuthHeaders()
        });
        
        if (response.ok) {
            const data = await response.json();
            const requestsContainer = document.querySelector('.dashboard-card:last-child > div:last-child');
            
            if (!requestsContainer) return;
            
            const allRequests = [
                ...(data.loans || []).map(loan => ({
                    type: 'loan',
                    id: loan.id,
                    icon: '💰',
                    title: 'Loan Application',
                    description: `${formatCurrency(loan.principal)} - ${loan.user.full_name}`,
                    user: loan.user
                })),
                ...(data.withdrawals || []).map(w => ({
                    type: 'withdrawal',
                    id: w.id,
                    icon: '💸',
                    title: 'Withdrawal Request',
                    description: `${formatCurrency(w.amount)} from ${w.module} - ${w.user.full_name}`,
                    user: w.user,
                    module: w.module
                }))
            ];
            
            if (allRequests.length === 0) {
                requestsContainer.innerHTML = `
                    <div style="text-align: center; padding: var(--space-5); color: var(--text-secondary);">
                        <p>✅ No pending requests</p>
                    </div>
                `;
                return;
            }
            
            // Show only first 3 requests
            requestsContainer.innerHTML = allRequests.slice(0, 3).map(req => `
                <div class="request-item">
                    <div class="request-icon">${req.icon}</div>
                    <div class="request-info">
                        <h4>${req.title}</h4>
                        <p>${req.description}</p>
                    </div>
                    <div class="request-actions">
                        <button class="btn-request btn-approve" onclick="handleApprove('${req.type}', ${req.id}, '${req.module || ''}')">✓</button>
                        <button class="btn-request btn-reject" onclick="handleReject('${req.type}', ${req.id})">✕</button>
                    </div>
                </div>
            `).join('');
        }
    } catch (error) {
        console.error('Error loading pending requests:', error);
    }
}

// ── Handle Approve/Reject ─────────────────────────────────────────────────────

async function handleApprove(type, id, module) {
    if (!confirm('Are you sure you want to approve this request?')) return;
    
    try {
        showLoading();
        
        let endpoint;
        if (type === 'loan') {
            endpoint = `${API_BASE_URL}/admin/loans/${id}/approve`;
        } else {
            endpoint = `${API_BASE_URL}/admin/withdrawals/${id}/approve`;
        }
        
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        
        if (response.ok) {
            alert('Request approved successfully!');
            loadPendingRequests();
            loadDashboardStats();
            loadRecentActivity();
        } else {
            const error = await response.json();
            alert(`Error: ${error.detail || 'Failed to approve request'}`);
        }
    } catch (error) {
        console.error('Error approving request:', error);
        alert('Failed to approve request');
    } finally {
        hideLoading();
    }
}

async function handleReject(type, id) {
    if (!confirm('Are you sure you want to reject this request?')) return;
    
    try {
        showLoading();
        
        let endpoint;
        if (type === 'loan') {
            endpoint = `${API_BASE_URL}/admin/loans/${id}/reject`;
        } else {
            endpoint = `${API_BASE_URL}/admin/withdrawals/${id}/reject`;
        }
        
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        
        if (response.ok) {
            alert('Request rejected successfully!');
            loadPendingRequests();
            loadDashboardStats();
        } else {
            const error = await response.json();
            alert(`Error: ${error.detail || 'Failed to reject request'}`);
        }
    } catch (error) {
        console.error('Error rejecting request:', error);
        alert('Failed to reject request');
    } finally {
        hideLoading();
    }
}

// ── Initialize ────────────────────────────────────────────────────────────────

async function initDashboard() {
    if (!checkAuth()) return;
    
    showLoading();
    
    try {
        // Load all data in parallel
        await Promise.all([
            loadDashboardStats(),
            loadRecentActivity(),
            loadPendingRequests()
        ]);
    } catch (error) {
        console.error('Error initializing dashboard:', error);
    } finally {
        hideLoading();
    }
    
    // Refresh data every 30 seconds
    setInterval(async () => {
        try {
            await Promise.all([
                loadDashboardStats(),
                loadRecentActivity(),
                loadPendingRequests()
            ]);
        } catch (error) {
            console.error('Error refreshing data:', error);
        }
    }, 30000);
}

// Start the dashboard when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDashboard);
} else {
    initDashboard();
}

// ══════════════════════════════════════════════════════════════════════════════
// ADMIN DASHBOARD - Overview and Quick Actions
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

// ── Load Dashboard Stats ──────────────────────────────────────────────────────

async function loadDashboardStats() {
    try {
        showLoading();
        
        // Load main stats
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
            
            document.getElementById('totalMembers').textContent = stats.total_members || 0;
            document.getElementById('totalShares').textContent = formatCurrency(stats.total_shares || 0);
            document.getElementById('totalSavings').textContent = formatCurrency(stats.total_savings || 0);
            document.getElementById('totalLoans').textContent = formatCurrency(stats.total_loans || 0);
            document.getElementById('totalDeposits').textContent = formatCurrency(stats.total_deposits || 0);
        }
        
        // Load pending requests count
        const requestsResponse = await fetch(`${API_BASE_URL}/admin/requests/pending`, {
            headers: getAuthHeaders()
        });
        
        if (requestsResponse.ok) {
            const requests = await requestsResponse.json();
            const totalPending = (requests.loans?.length || 0) + (requests.withdrawals?.length || 0);
            document.getElementById('pendingRequests').textContent = totalPending;
            
            // Highlight if there are pending requests
            if (totalPending > 0) {
                const pendingCard = document.getElementById('pendingRequests').closest('.stat-card');
                pendingCard.style.animation = 'pulse 2s infinite';
            }
        }
        
    } catch (error) {
        console.error('Error loading dashboard stats:', error);
    } finally {
        hideLoading();
    }
}

// Add pulse animation
const style = document.createElement('style');
style.textContent = `
    @keyframes pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.02); }
    }
`;
document.head.appendChild(style);

// ── Initialize ────────────────────────────────────────────────────────────────

if (checkAuth()) {
    loadDashboardStats();
    
    // Refresh stats every 30 seconds
    setInterval(loadDashboardStats, 30000);
}

// ============================
// Configuration
// ============================
const API_BASE_URL =
    window.location.hostname === 'localhost' && window.location.protocol === 'https:'
        ? 'https://web-production-e6c917c1.up.railway.app/api'  // Android app
        : window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://127.0.0.1:8000/api'  // Web development
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`  // Railway production
        : window.location.origin + '/api';  // Other

// ============================
// Utility Functions
// ============================
function getAuthToken() {
    return localStorage.getItem('access_token');
}

function setAuthToken(token) {
    localStorage.setItem('access_token', token);
}

function clearAuthToken() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_data');
}

function isAuthenticated() {
    return !!getAuthToken();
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

function showError(message) {
    alert(message); // You can replace this with a better notification system
}

// ============================
// API Functions
// ============================
async function fetchDashboardSummary() {
    try {
        const token = getAuthToken();
        if (!token) {
            console.log('No token found, redirecting to login');
            redirectToLogin();
            return;
        }

        console.log('Fetching dashboard summary from:', `${API_BASE_URL}/dashboard/summary`);
        showLoading();

        const response = await fetch(`${API_BASE_URL}/dashboard/summary`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        console.log('Dashboard response status:', response.status);
        hideLoading();

        if (response.status === 401) {
            console.log('Unauthorized, clearing token');
            clearAuthToken();
            redirectToLogin();
            return;
        }

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        console.log('Dashboard data received:', data);
        return data;

    } catch (error) {
        hideLoading();
        console.error('Error fetching dashboard summary:', error);
        showError('Failed to load dashboard data: ' + error.message + '. Please try again.');
        return null;
    }
}

async function fetchUserProfile() {
    try {
        const token = getAuthToken();
        if (!token) {
            redirectToLogin();
            return;
        }

        // Check if user data is already cached
        const cachedUser = localStorage.getItem('user_data');
        if (cachedUser) {
            return JSON.parse(cachedUser);
        }

        const response = await fetch(`${API_BASE_URL}/auth/me`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (response.status === 401) {
            clearAuthToken();
            redirectToLogin();
            return;
        }

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const userData = await response.json();
        localStorage.setItem('user_data', JSON.stringify(userData));
        return userData;

    } catch (error) {
        console.error('Error fetching user profile:', error);
        return null;
    }
}

// ============================
// UI Update Functions
// ============================
function updateBalanceCards(summary) {
    // Update Deposits
    const depositsElement = document.getElementById('depositsBalance');
    if (depositsElement) {
        depositsElement.textContent = formatCurrency(summary.deposits);
    }

    // Update Savings
    const savingsElement = document.getElementById('savingsBalance');
    if (savingsElement) {
        savingsElement.textContent = formatCurrency(summary.savings);
    }

    // Update Loans
    const loansElement = document.getElementById('loansBalance');
    if (loansElement) {
        loansElement.textContent = formatCurrency(summary.loans);
    }

    // Update Shares
    const sharesElement = document.getElementById('sharesBalance');
    if (sharesElement) {
        sharesElement.textContent = formatCurrency(summary.shares);
    }
}

function updateUserName(userData) {
    // Update sidebar user name
    const sidebarUserName = document.getElementById('sidebarUserName');
    if (sidebarUserName && userData) {
        sidebarUserName.textContent = userData.full_name || userData.email;
    }
    
    // Update sidebar member ID
    const sidebarMemberId = document.getElementById('sidebarMemberId');
    if (sidebarMemberId && userData) {
        sidebarMemberId.textContent = `ID: ${userData.member_id}`;
    }
    
    // Update welcome name
    const welcomeName = document.getElementById('welcomeName');
    if (welcomeName && userData) {
        const firstName = userData.full_name ? userData.full_name.split(' ')[0] : 'User';
        welcomeName.textContent = firstName;
    }
}

// ============================
// Event Handlers
// ============================
function setupEventListeners() {
    // Logout button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }
    
    // Set current date
    const dateDisplay = document.getElementById('currentDate');
    if (dateDisplay) {
        const now = new Date();
        const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
        dateDisplay.textContent = now.toLocaleDateString('en-US', options);
    }
}

function handleLogout() {
    if (confirm('Are you sure you want to logout?')) {
        clearAuthToken();
        redirectToLogin();
    }
}

// ============================
// Initialization
// ============================
async function initDashboard() {
    console.log('Dashboard initializing...');
    
    // Check authentication
    if (!isAuthenticated()) {
        console.log('Not authenticated, redirecting to login');
        redirectToLogin();
        return;
    }

    console.log('User is authenticated');

    // Setup event listeners
    setupEventListeners();

    // Fetch and display user data
    const userData = await fetchUserProfile();
    if (userData) {
        console.log('User data loaded:', userData);
        updateUserName(userData);
    }

    // Fetch and display dashboard summary
    const summary = await fetchDashboardSummary();
    if (summary) {
        console.log('Dashboard summary loaded:', summary);
        updateBalanceCards(summary);
    }
}

// ============================
// Auto-refresh (optional)
// ============================
function setupAutoRefresh() {
    // Refresh dashboard data every 2 minutes (increased from 30s for better performance)
    setInterval(async () => {
        const summary = await fetchDashboardSummary();
        if (summary) {
            updateBalanceCards(summary);
        }
    }, 120000); // 2 minutes (reduced frequency for performance)
}

// ============================
// Entry Point
// ============================
document.addEventListener('DOMContentLoaded', () => {
    initDashboard();
    loadNotificationCount(); // Load notification badge count
    
    // Auto-refresh notification count every 60 seconds
    setInterval(loadNotificationCount, 60000);
    
    // Mobile menu toggle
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
    
    // Uncomment to enable auto-refresh
    // setupAutoRefresh();
});

// ============================
// Handle page visibility changes
// ============================
document.addEventListener('visibilitychange', async () => {
    if (!document.hidden && isAuthenticated()) {
        const summary = await fetchDashboardSummary();
        if (summary) {
            updateBalanceCards(summary);
        }
    }
});


// ============================
// Member Transaction Card Modal
// ============================

async function openMemberCard() {
    try {
        showLoading();
        
        const response = await fetch(`${API_BASE_URL}/dashboard/my-card`, {
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.status === 401) {
            clearAuthToken();
            redirectToLogin();
            return;
        }
        
        if (!response.ok) {
            throw new Error('Failed to load transaction card');
        }
        
        const data = await response.json();
        
        // Update modal header
        document.getElementById('cardMemberName').textContent = data.user.full_name;
        document.getElementById('cardMemberId').textContent = `Member ID: ${data.user.member_id}`;
        
        // Render transaction grid
        renderMemberTransactionGrid(data.transactions);
        
        // Show modal
        document.getElementById('memberCardModal').style.display = 'flex';
        
    } catch (error) {
        console.error('Error loading transaction card:', error);
        alert('Failed to load your transaction card. Please try again.');
    } finally {
        hideLoading();
    }
}

function closeMemberCard() {
    document.getElementById('memberCardModal').style.display = 'none';
}

function renderMemberTransactionGrid(transactions) {
    const tbody = document.getElementById('memberCardGridBody');
    
    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align: center; padding: 2rem; border: 1px solid var(--gray-200); color: var(--gray-500);">No transactions found</td></tr>';
        return;
    }
    
    // Group transactions by date
    const byDate = {};
    transactions.forEach(tx => {
        const date = new Date(tx.created_at).toISOString().split('T')[0];
        if (!byDate[date]) {
            byDate[date] = {
                shares: { credit: 0, debit: 0, balance: 0 },
                loans: { credit: 0, debit: 0, balance: 0 },
                savings: { credit: 0, debit: 0, balance: 0 },
                deposits: { credit: 0, debit: 0, balance: 0 }
            };
        }
        
        const module = tx.module;
        const amount = parseFloat(tx.amount);
        
        if (tx.tx_type === 'credit') {
            byDate[date][module].credit += amount;
        } else {
            byDate[date][module].debit += amount;
        }
        
        byDate[date][module].balance = tx.balance_after;
    });
    
    // Sort dates (most recent first)
    const sortedDates = Object.keys(byDate).sort().reverse();
    
    // Render rows
    const rows = sortedDates.map((date, index) => {
        const data = byDate[date];
        const formattedDate = new Date(date).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
        
        return `
            <tr>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200);">${index + 1}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200);">${formattedDate}</td>
                
                <!-- Shares -->
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(16, 185, 129, 0.05);">${data.shares.credit ? formatCurrency(data.shares.credit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(239, 68, 68, 0.05);">${data.shares.debit ? formatCurrency(data.shares.debit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(59, 130, 246, 0.05); font-weight: 600;">${data.shares.balance ? formatCurrency(data.shares.balance) : '-'}</td>
                
                <!-- Loans -->
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(16, 185, 129, 0.05);">${data.loans.credit ? formatCurrency(data.loans.credit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(239, 68, 68, 0.05);">${data.loans.debit ? formatCurrency(data.loans.debit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(59, 130, 246, 0.05); font-weight: 600;">${data.loans.balance ? formatCurrency(data.loans.balance) : '-'}</td>
                
                <!-- Savings -->
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(16, 185, 129, 0.05);">${data.savings.credit ? formatCurrency(data.savings.credit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(239, 68, 68, 0.05);">${data.savings.debit ? formatCurrency(data.savings.debit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(59, 130, 246, 0.05); font-weight: 600;">${data.savings.balance ? formatCurrency(data.savings.balance) : '-'}</td>
                
                <!-- Deposits -->
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(16, 185, 129, 0.05);">${data.deposits.credit ? formatCurrency(data.deposits.credit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(239, 68, 68, 0.05);">${data.deposits.debit ? formatCurrency(data.deposits.debit) : '-'}</td>
                <td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid var(--gray-200); background: rgba(59, 130, 246, 0.05); font-weight: 600;">${data.deposits.balance ? formatCurrency(data.deposits.balance) : '-'}</td>
            </tr>
        `;
    }).join('');
    
    tbody.innerHTML = rows;
}

// Note: Member card is now a separate page at /pages/transaction-card.html
// Modal functionality removed - buttons now navigate to the page

// ============================
// Notification Functions
// ============================
async function loadNotificationCount() {
    try {
        const token = getAuthToken();
        if (!token) return;
        
        const response = await fetch(`${API_BASE_URL}/notifications/count`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            updateNotificationBadge(data.unread_count);
        }
    } catch (error) {
        console.error('Error loading notification count:', error);
    }
}

function updateNotificationBadge(count) {
    const badge = document.getElementById('notificationBadge');
    if (badge) {
        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : count.toString();
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
}


// ============================
// Mobile Menu Toggle
// ============================
function initializeMobileMenu() {
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');
    
    if (!menuToggle || !sidebar || !sidebarOverlay) {
        console.warn('Menu toggle elements not found');
        return;
    }
    
    // Toggle sidebar on button click
    menuToggle.addEventListener('click', function(e) {
        e.stopPropagation();
        sidebar.classList.toggle('active');
        sidebarOverlay.classList.toggle('active');
        document.body.style.overflow = sidebar.classList.contains('active') ? 'hidden' : '';
    });
    
    // Close sidebar when clicking overlay
    sidebarOverlay.addEventListener('click', function() {
        sidebar.classList.remove('active');
        sidebarOverlay.classList.remove('active');
        document.body.style.overflow = '';
    });
    
    // Close sidebar when clicking a menu link on mobile
    const sidebarLinks = sidebar.querySelectorAll('.sidebar-link');
    sidebarLinks.forEach(link => {
        link.addEventListener('click', function() {
            if (window.innerWidth <= 1024) {
                sidebar.classList.remove('active');
                sidebarOverlay.classList.remove('active');
                document.body.style.overflow = '';
            }
        });
    });
    
    // Close sidebar on window resize if desktop
    window.addEventListener('resize', function() {
        if (window.innerWidth > 1024) {
            sidebar.classList.remove('active');
            sidebarOverlay.classList.remove('active');
            document.body.style.overflow = '';
        }
    });
    
    console.log('Mobile menu initialized successfully');
}

// Initialize mobile menu when DOM loads
document.addEventListener('DOMContentLoaded', function() {
    initializeMobileMenu();
});

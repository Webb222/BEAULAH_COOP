// ══════════════════════════════════════════════════════════════════════════════
// ADMIN TRANSACTIONS PAGE - View All System Transactions
// ══════════════════════════════════════════════════════════════════════════════

const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';`n`n// Remove trailing slash if present`nAPI_BASE_URL = API_BASE_URL.replace(/\/$/, '');
let allTransactionsData = [];
let filteredTransactionsData = [];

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

// ── Load All Transactions ─────────────────────────────────────────────────────

async function loadAllTransactions() {
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/transactions/all?limit=500`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            throw new Error('Failed to load transactions');
        }
        
        allTransactionsData = await response.json();
        filteredTransactionsData = [...allTransactionsData];
        
        updateStatsSummary(allTransactionsData);
        renderAllTransactions(allTransactionsData);
        
    } catch (error) {
        console.error('Error loading all transactions:', error);
        alert('Failed to load transactions');
    } finally {
        hideLoading();
    }
}

// ── Update Stats Summary ──────────────────────────────────────────────────────

function updateStatsSummary(transactions) {
    const totalCount = transactions.length;
    let totalCredits = 0;
    let totalDebits = 0;
    
    transactions.forEach(tx => {
        if (tx.tx_type === 'credit') {
            totalCredits += tx.amount;
        } else {
            totalDebits += tx.amount;
        }
    });
    
    document.getElementById('totalTxCount').textContent = totalCount.toLocaleString();
    document.getElementById('totalCredits').textContent = formatCurrency(totalCredits);
    document.getElementById('totalDebits').textContent = formatCurrency(totalDebits);
}

// ── Render Transactions ───────────────────────────────────────────────────────

function renderAllTransactions(transactions) {
    const tbody = document.getElementById('allTransactionsBody');
    
    if (transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 2rem;">No transactions found</td></tr>';
        return;
    }
    
    tbody.innerHTML = transactions.map(tx => {
        const date = new Date(tx.created_at).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        const typeClass = tx.tx_type === 'credit' ? 'credit' : 'debit';
        
        return `
            <tr>
                <td style="white-space: nowrap;">${date}</td>
                <td>${tx.user.full_name}</td>
                <td><strong>${tx.user.member_id}</strong></td>
                <td><span class="society-badge">${tx.user.society || 'Unassigned'}</span></td>
                <td><span class="module-badge ${tx.module}">${tx.module.toUpperCase()}</span></td>
                <td><span class="type-badge ${typeClass}">${tx.tx_type.toUpperCase()}</span></td>
                <td><strong>${formatCurrency(tx.amount)}</strong></td>
                <td>${formatCurrency(tx.balance_after)}</td>
                <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${tx.description}">${tx.description}</td>
            </tr>
        `;
    }).join('');
}

// ── Search Transactions ───────────────────────────────────────────────────────

document.getElementById('transactionSearch').addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    
    let filtered = filteredTransactionsData;
    
    if (query) {
        filtered = filtered.filter(tx => 
            tx.user.full_name.toLowerCase().includes(query) ||
            tx.user.member_id.toLowerCase().includes(query) ||
            (tx.user.society && tx.user.society.toLowerCase().includes(query)) ||
            tx.module.toLowerCase().includes(query) ||
            tx.tx_type.toLowerCase().includes(query) ||
            tx.description.toLowerCase().includes(query)
        );
    }
    
    updateStatsSummary(filtered);
    renderAllTransactions(filtered);
});

// ── Apply Filters ─────────────────────────────────────────────────────────────

function applyFilters() {
    const moduleFilter = document.getElementById('moduleFilter').value;
    const typeFilter = document.getElementById('typeFilter').value;
    const dateFilter = document.getElementById('dateFilter').value;
    
    let filtered = [...allTransactionsData];
    
    // Module filter
    if (moduleFilter) {
        filtered = filtered.filter(tx => tx.module === moduleFilter);
    }
    
    // Type filter
    if (typeFilter) {
        filtered = filtered.filter(tx => tx.tx_type === typeFilter);
    }
    
    // Date filter
    if (dateFilter) {
        filtered = filtered.filter(tx => {
            const txDate = new Date(tx.created_at).toISOString().split('T')[0];
            return txDate === dateFilter;
        });
    }
    
    filteredTransactionsData = filtered;
    
    // Also apply search if there's text in the search box
    const searchQuery = document.getElementById('transactionSearch').value.toLowerCase();
    if (searchQuery) {
        filtered = filtered.filter(tx => 
            tx.user.full_name.toLowerCase().includes(searchQuery) ||
            tx.user.member_id.toLowerCase().includes(searchQuery) ||
            (tx.user.society && tx.user.society.toLowerCase().includes(searchQuery)) ||
            tx.module.toLowerCase().includes(searchQuery) ||
            tx.tx_type.toLowerCase().includes(searchQuery) ||
            tx.description.toLowerCase().includes(searchQuery)
        );
    }
    
    updateStatsSummary(filtered);
    renderAllTransactions(filtered);
}

// ── Clear Filters ─────────────────────────────────────────────────────────────

function clearFilters() {
    document.getElementById('moduleFilter').value = '';
    document.getElementById('typeFilter').value = '';
    document.getElementById('dateFilter').value = '';
    document.getElementById('transactionSearch').value = '';
    
    filteredTransactionsData = [...allTransactionsData];
    updateStatsSummary(allTransactionsData);
    renderAllTransactions(allTransactionsData);
}

// ── Initialize ────────────────────────────────────────────────────────────────

if (checkAuth()) {
    loadAllTransactions();
}

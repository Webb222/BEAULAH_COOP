// ══════════════════════════════════════════════════════════════════════════════
// ADMIN TRANSACTIONS PAGE - All Transactions Management
// ══════════════════════════════════════════════════════════════════════════════

// API_BASE_URL is loaded from config.js

let allTransactions = [];
let filteredTransactions = [];
let currentPage = 1;
const TRANSACTIONS_PER_PAGE = 50;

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

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// ── Load Transactions ─────────────────────────────────────────────────────────

async function loadTransactions() {
    try {
        showLoading();
        
        // Load more transactions (increase limit)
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
        
        allTransactions = await response.json();
        filteredTransactions = [...allTransactions];
        currentPage = 1;
        
        renderTransactions();
        
    } catch (error) {
        console.error('Error loading transactions:', error);
        const tbody = document.getElementById('transactionsBody');
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: var(--space-8); color: var(--text-secondary);">
                        <div style="font-size: 4rem; margin-bottom: var(--space-4); opacity: 0.5;">❌</div>
                        <p>Failed to load transactions</p>
                        <button onclick="loadTransactions()" style="margin-top: 1rem;" class="btn-view">Retry</button>
                    </td>
                </tr>
            `;
        }
    } finally {
        hideLoading();
    }
}

// ── Render Transactions ───────────────────────────────────────────────────────

function renderTransactions() {
    const tbody = document.getElementById('transactionsBody');
    
    if (!tbody) return;
    
    // Calculate totals from filtered transactions
    updateTotals();
    
    if (filteredTransactions.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: var(--space-8); color: var(--text-secondary);">
                    <div style="font-size: 4rem; margin-bottom: var(--space-4); opacity: 0.5;">📋</div>
                    <p>No transactions found</p>
                </td>
            </tr>
        `;
        updatePaginationInfo(0, 0, 0);
        return;
    }
    
    // Calculate pagination
    const totalPages = Math.ceil(filteredTransactions.length / TRANSACTIONS_PER_PAGE);
    const startIdx = (currentPage - 1) * TRANSACTIONS_PER_PAGE;
    const endIdx = Math.min(startIdx + TRANSACTIONS_PER_PAGE, filteredTransactions.length);
    const pageTransactions = filteredTransactions.slice(startIdx, endIdx);
    
    tbody.innerHTML = pageTransactions.map(tx => {
        const typeClass = tx.tx_type === 'credit' ? 'tx-credit' : 'tx-debit';
        const typeIcon = tx.tx_type === 'credit' ? '↗' : '↘';
        
        return `
            <tr>
                <td class="tx-date">${formatDate(tx.created_at)}</td>
                <td>
                    <div class="member-info">${tx.user.full_name}</div>
                    <div class="member-id">${tx.user.member_id}</div>
                </td>
                <td>
                    <span class="module-badge ${tx.module}">${tx.module}</span>
                </td>
                <td>
                    <span class="${typeClass}" style="display: flex; align-items: center; gap: 0.25rem;">
                        <span>${typeIcon}</span>
                        <span style="text-transform: capitalize;">${tx.tx_type}</span>
                    </span>
                </td>
                <td>
                    <span class="tx-amount ${typeClass}">${formatCurrency(tx.amount)}</span>
                </td>
                <td>
                    <span class="tx-amount">${formatCurrency(tx.balance_after)}</span>
                </td>
                <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${tx.description}">
                    ${tx.description}
                </td>
            </tr>
        `;
    }).join('');
    
    updatePaginationInfo(startIdx + 1, endIdx, filteredTransactions.length);
    updatePaginationControls(currentPage, totalPages);
}

// ── Update Totals ─────────────────────────────────────────────────────────────

function updateTotals() {
    const totalCount = filteredTransactions.length;
    
    let totalCredits = 0;
    let totalDebits = 0;
    
    filteredTransactions.forEach(tx => {
        if (tx.tx_type === 'credit') {
            totalCredits += tx.amount;
        } else {
            totalDebits += tx.amount;
        }
    });
    
    // Update UI
    const countEl = document.getElementById('totalTxCount');
    const creditsEl = document.getElementById('totalCredits');
    const debitsEl = document.getElementById('totalDebits');
    
    if (countEl) countEl.textContent = totalCount.toLocaleString();
    if (creditsEl) creditsEl.textContent = formatCurrency(totalCredits);
    if (debitsEl) debitsEl.textContent = formatCurrency(totalDebits);
}

// ── Update Pagination Info ────────────────────────────────────────────────────

function updatePaginationInfo(start, end, total) {
    const info = document.getElementById('paginationInfo');
    if (info) {
        info.textContent = `Showing ${start} - ${end} of ${total} transactions`;
    }
}

function updatePaginationControls(current, total) {
    const btnPrevious = document.getElementById('btnPrevious');
    const btnNext = document.getElementById('btnNext');
    const btnCurrent = document.getElementById('btnCurrent');
    
    if (btnPrevious) {
        btnPrevious.disabled = current === 1;
    }
    
    if (btnNext) {
        btnNext.disabled = current === total || total === 0;
    }
    
    if (btnCurrent) {
        btnCurrent.textContent = `${current} of ${total || 1}`;
    }
}

// ── Pagination Controls ───────────────────────────────────────────────────────

function nextPage() {
    const totalPages = Math.ceil(filteredTransactions.length / TRANSACTIONS_PER_PAGE);
    if (currentPage < totalPages) {
        currentPage++;
        renderTransactions();
    }
}

function previousPage() {
    if (currentPage > 1) {
        currentPage--;
        renderTransactions();
    }
}

// ── Filter Transactions ───────────────────────────────────────────────────────

function applyFilters() {
    const searchQuery = document.getElementById('searchInput').value.toLowerCase();
    const moduleFilter = document.getElementById('moduleFilter').value;
    const typeFilter = document.getElementById('typeFilter').value;
    
    filteredTransactions = allTransactions.filter(tx => {
        // Search filter
        const matchesSearch = !searchQuery || 
            tx.user.full_name.toLowerCase().includes(searchQuery) ||
            tx.user.member_id.toLowerCase().includes(searchQuery) ||
            tx.description.toLowerCase().includes(searchQuery);
        
        // Module filter
        const matchesModule = !moduleFilter || tx.module === moduleFilter;
        
        // Type filter
        const matchesType = !typeFilter || tx.tx_type === typeFilter;
        
        return matchesSearch && matchesModule && matchesType;
    });
    
    currentPage = 1; // Reset to first page when filtering
    renderTransactions();
}

// Setup filter event listeners
document.getElementById('searchInput')?.addEventListener('input', applyFilters);
document.getElementById('moduleFilter')?.addEventListener('change', applyFilters);
document.getElementById('typeFilter')?.addEventListener('change', applyFilters);

// ── Initialize ────────────────────────────────────────────────────────────────

async function initPage() {
    if (!checkAuth()) return;
    
    await loadTransactions();
}

// Start when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage);
} else {
    initPage();
}

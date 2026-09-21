// ══════════════════════════════════════════════════════════════════════════════
// COOP UNION - ADMIN PANEL JAVASCRIPT
// ══════════════════════════════════════════════════════════════════════════════

const API_BASE_URL = window.location.origin + '/api';
let currentMemberId = null;
let allMembers = [];
let currentMemberData = null;

// ── Authentication & Initialization ───────────────────────────────────────────

function checkAuth() {
    const token = localStorage.getItem('access_token');
    const isAdmin = localStorage.getItem('is_admin');
    
    if (!token) {
        window.location.href = '/pages/admin-login.html';
        return false;
    }
    
    if (isAdmin !== 'true') {
        alert('Access denied. Admin privileges required.');
        window.location.href = '/pages/admin-login.html';
        return false;
    }
    
    return true;
}

function getAuthHeaders() {
    const token = localStorage.getItem('access_token');
    return {
        'Authorization': `Bearer ${token}`,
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

// ── Page Navigation ───────────────────────────────────────────────────────────

function showPage(pageName) {
    // Hide all sections
    document.querySelectorAll('.page-section').forEach(section => {
        section.classList.remove('active');
    });
    
    // Remove active from all nav links
    document.querySelectorAll('.sidebar-link').forEach(link => {
        link.classList.remove('active');
    });
    
    // Show selected section
    const section = document.getElementById(`${pageName}-section`);
    if (section) {
        section.classList.add('active');
    }
    
    // Update active nav link
    const navLink = document.querySelector(`.sidebar-link[data-page="${pageName}"]`);
    if (navLink) {
        navLink.classList.add('active');
    }
    
    // Update page title
    const titles = {
        'dashboard': 'Dashboard',
        'members': 'All Members',
        'bulk-import': 'Bulk Import',
        'shares-deduction': 'Shares Deduction',
        'transactions': 'All Transactions',
        'requests': 'Pending Requests'
    };
    document.getElementById('pageTitle').textContent = titles[pageName] || 'Admin Panel';
    
    // Load data for the page
    if (pageName === 'dashboard') {
        loadDashboardStats();
    } else if (pageName === 'members') {
        loadAllMembers();
    } else if (pageName === 'shares-deduction') {
        loadSharesDeductionStats();
    } else if (pageName === 'transactions') {
        loadAllTransactions();
    } else if (pageName === 'requests') {
        loadPendingRequests();
    }
}

// ── Dashboard Stats ───────────────────────────────────────────────────────────

async function loadDashboardStats() {
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/stats`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            throw new Error('Failed to load statistics');
        }
        
        const stats = await response.json();
        
        document.getElementById('statMembers').textContent = stats.total_members;
        document.getElementById('statDeposits').textContent = formatCurrency(stats.total_deposits);
        document.getElementById('statSavings').textContent = formatCurrency(stats.total_savings);
        document.getElementById('statLoans').textContent = formatCurrency(stats.total_loans);
        document.getElementById('statShares').textContent = formatCurrency(stats.total_shares);
        document.getElementById('statPending').textContent = stats.pending_loans + stats.pending_withdrawals;
        
    } catch (error) {
        console.error('Error loading stats:', error);
        alert('Failed to load dashboard statistics');
    } finally {
        hideLoading();
    }
}

// ── Members List ──────────────────────────────────────────────────────────────

async function loadAllMembers() {
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/users`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            throw new Error('Failed to load members');
        }
        
        allMembers = await response.json();
        renderMembersTable(allMembers);
        
    } catch (error) {
        console.error('Error loading members:', error);
        alert('Failed to load members list');
    } finally {
        hideLoading();
    }
}

function renderMembersTable(members) {
    const tbody = document.getElementById('membersTableBody');
    
    if (members.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 2rem;">No members found</td></tr>';
        return;
    }
    
    tbody.innerHTML = members.map(member => `
        <tr onclick="openMemberDetail(${member.id})">
            <td>${member.member_id}</td>
            <td>${member.full_name}</td>
            <td>${member.society || 'Unassigned'}</td>
            <td>${member.email}</td>
            <td>${formatCurrency(member.balances.shares || 0)}</td>
            <td>${formatCurrency(member.balances.loans || 0)}</td>
            <td>${formatCurrency(member.balances.savings || 0)}</td>
            <td>${formatCurrency(member.balances.deposits || 0)}</td>
        </tr>
    `).join('');
}

// Member search
document.getElementById('memberSearch').addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const filtered = allMembers.filter(member => 
        member.full_name.toLowerCase().includes(query) ||
        member.member_id.toLowerCase().includes(query) ||
        member.email.toLowerCase().includes(query)
    );
    renderMembersTable(filtered);
});

// ── Member Detail Modal ───────────────────────────────────────────────────────

async function openMemberDetail(memberId) {
    currentMemberId = memberId;
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/members/${memberId}`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            throw new Error('Failed to load member details');
        }
        
        currentMemberData = await response.json();
        
        // Update modal header
        document.getElementById('modalMemberName').textContent = `${currentMemberData.user.full_name} - Transaction Card`;
        document.getElementById('modalMemberId').textContent = currentMemberData.user.member_id;
        
        // Render transaction grid
        renderTransactionGrid(currentMemberData.transactions);
        
        // Show modal
        document.getElementById('memberModal').classList.add('active');
        
    } catch (error) {
        console.error('Error loading member details:', error);
        alert('Failed to load member details');
    } finally {
        hideLoading();
    }
}

function renderTransactionGrid(transactions) {
    const tbody = document.getElementById('transactionGridBody');
    
    if (transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align: center; padding: 2rem;">No transactions yet</td></tr>';
        return;
    }
    
    // Group transactions by date AND hour (to separate multiple meetings same day)
    const transactionsBySession = {};
    
    transactions.forEach(tx => {
        const txDate = new Date(tx.created_at);
        const dateKey = txDate.toLocaleDateString('en-GB', { 
            day: '2-digit', 
            month: 'short',
            year: 'numeric'
        });
        
        // Create session key with date + hour to group meetings within same hour
        const sessionKey = `${dateKey}-${txDate.getHours()}`;
        
        if (!transactionsBySession[sessionKey]) {
            transactionsBySession[sessionKey] = {
                date: dateKey,
                time: txDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                shares: { credit: 0, debit: 0, balance: 0 },
                loans: { credit: 0, debit: 0, balance: 0 },
                savings: { credit: 0, debit: 0, balance: 0 },
                deposits: { credit: 0, debit: 0, balance: 0 },
                transactions: [],
                timestamp: txDate.getTime()
            };
        }
        
        // Accumulate amounts for the same session
        const sessionData = transactionsBySession[sessionKey];
        sessionData.transactions.push(tx);
        
        if (tx.module === 'shares') {
            if (tx.tx_type === 'credit') sessionData.shares.credit += tx.amount;
            else sessionData.shares.debit += tx.amount;
            // Use the LAST transaction's balance_after for this module (most recent in the session)
            sessionData.shares.balance = tx.balance_after;
        } else if (tx.module === 'loans') {
            if (tx.tx_type === 'credit') sessionData.loans.credit += tx.amount;
            else sessionData.loans.debit += tx.amount;
            sessionData.loans.balance = tx.balance_after;
        } else if (tx.module === 'savings') {
            if (tx.tx_type === 'credit') sessionData.savings.credit += tx.amount;
            else sessionData.savings.debit += tx.amount;
            sessionData.savings.balance = tx.balance_after;
        } else if (tx.module === 'deposits') {
            if (tx.tx_type === 'credit') sessionData.deposits.credit += tx.amount;
            else sessionData.deposits.debit += tx.amount;
            sessionData.deposits.balance = tx.balance_after;
        }
    });
    
    // Convert to array and sort by most recent first
    const groupedData = Object.values(transactionsBySession).sort((a, b) => {
        return b.timestamp - a.timestamp;
    });
    
    // Get all transaction IDs for this session group (for edit functionality)
    const rows = groupedData.map((sessionData, index) => {
        const txIds = sessionData.transactions.map(t => t.id).join(',');
        
        return `
            <tr id="tx-row-${txIds}" data-tx-ids="${txIds}" data-date="${sessionData.date}">
                <td>${index + 1}</td>
                <td>${sessionData.date}<br><small style="color: var(--gray-500);">${sessionData.time}</small></td>
                <td class="credit-col" data-field="shares-credit">${sessionData.shares.credit > 0 ? formatCurrency(sessionData.shares.credit) : '-'}</td>
                <td class="debit-col" data-field="shares-debit">${sessionData.shares.debit > 0 ? formatCurrency(sessionData.shares.debit) : '-'}</td>
                <td class="balance-col" data-field="shares-balance">${sessionData.shares.balance > 0 ? formatCurrency(sessionData.shares.balance) : '-'}</td>
                <td class="credit-col" data-field="loans-credit">${sessionData.loans.credit > 0 ? formatCurrency(sessionData.loans.credit) : '-'}</td>
                <td class="debit-col" data-field="loans-debit">${sessionData.loans.debit > 0 ? formatCurrency(sessionData.loans.debit) : '-'}</td>
                <td class="balance-col" data-field="loans-balance">${sessionData.loans.balance > 0 ? formatCurrency(sessionData.loans.balance) : '-'}</td>
                <td class="credit-col" data-field="savings-credit">${sessionData.savings.credit > 0 ? formatCurrency(sessionData.savings.credit) : '-'}</td>
                <td class="debit-col" data-field="savings-debit">${sessionData.savings.debit > 0 ? formatCurrency(sessionData.savings.debit) : '-'}</td>
                <td class="balance-col" data-field="savings-balance">${sessionData.savings.balance > 0 ? formatCurrency(sessionData.savings.balance) : '-'}</td>
                <td class="credit-col" data-field="deposits-credit">${sessionData.deposits.credit > 0 ? formatCurrency(sessionData.deposits.credit) : '-'}</td>
                <td class="debit-col" data-field="deposits-debit">${sessionData.deposits.debit > 0 ? formatCurrency(sessionData.deposits.debit) : '-'}</td>
                <td class="balance-col" data-field="deposits-balance">${sessionData.deposits.balance > 0 ? formatCurrency(sessionData.deposits.balance) : '-'}</td>
                <td>
                    <button class="btn-edit-tx" onclick="enableRowEditing('${txIds}')" title="Edit this session's transactions">✏️</button>
                </td>
            </tr>
        `;
    }).join('');
    
    tbody.innerHTML = rows;
}

function enableRowEditing(txIdsStr) {
    const row = document.getElementById(`tx-row-${txIdsStr}`);
    if (!row) return;
    
    // Mark row as editing
    row.classList.add('editing');
    
    // Get all data cells (skip No and Date columns)
    const cells = row.querySelectorAll('td[data-field]');
    
    cells.forEach(cell => {
        const field = cell.getAttribute('data-field');
        const currentValue = cell.textContent.trim();
        
        // Convert currency back to number
        let numValue = '';
        if (currentValue !== '-') {
            numValue = currentValue.replace('₦', '').replace(/,/g, '');
        }
        
        // Check if this is a balance field
        const isBalanceField = field.includes('-balance');
        
        // Create input field
        cell.innerHTML = `<input type="number" class="editable-input" 
            value="${numValue}" 
            step="0.01" 
            min="0"
            data-original="${currentValue}"
            data-field="${field}"
            ${isBalanceField ? 'readonly style="background: #f3f4f6; cursor: not-allowed;"' : ''}
            placeholder="0.00"
            oninput="updateBalanceFields()">`;
    });
    
    // Replace edit button with Save/Cancel buttons
    const actionCell = row.querySelector('td:last-child');
    actionCell.innerHTML = `
        <button class="btn-save-tx" onclick="saveRowEditing('${txIdsStr}')">💾</button>
        <button class="btn-cancel-tx" onclick="cancelRowEditing()">✖</button>
    `;
}

function updateBalanceFields() {
    // Get the editing row
    const editingRow = document.querySelector('tr.editing');
    if (!editingRow) return;
    
    // For each module, calculate: Balance = Credit - Debit
    const modules = ['shares', 'loans', 'savings', 'deposits'];
    
    modules.forEach(module => {
        const creditInput = editingRow.querySelector(`input[data-field="${module}-credit"]`);
        const debitInput = editingRow.querySelector(`input[data-field="${module}-debit"]`);
        const balanceInput = editingRow.querySelector(`input[data-field="${module}-balance"]`);
        
        if (creditInput && debitInput && balanceInput) {
            const credit = parseFloat(creditInput.value) || 0;
            const debit = parseFloat(debitInput.value) || 0;
            const balance = credit - debit;
            
            balanceInput.value = balance >= 0 ? balance.toFixed(2) : '0.00';
            
            // Color code the balance field
            if (balance < 0) {
                balanceInput.style.background = '#fee2e2';
                balanceInput.style.color = '#dc2626';
            } else {
                balanceInput.style.background = '#f3f4f6';
                balanceInput.style.color = '#000';
            }
        }
    });
}

function cancelRowEditing() {
    // Just reload the member details to restore original state
    openMemberDetail(currentMemberId);
}

async function saveRowEditing(txIdsStr) {
    const row = document.getElementById(`tx-row-${txIdsStr}`);
    if (!row) {
        console.error('Row not found:', txIdsStr);
        return;
    }
    
    const txIds = txIdsStr.split(',');
    console.log('Transaction IDs for this row:', txIds);
    
    // Get the original transactions for this date
    const dateTransactions = currentMemberData.transactions.filter(tx => 
        txIds.includes(tx.id.toString())
    );
    
    console.log('Original transactions for this date:', dateTransactions);
    
    // Calculate what was originally there
    const originalTotals = {
        shares: { credit: 0, debit: 0 },
        loans: { credit: 0, debit: 0 },
        savings: { credit: 0, debit: 0 },
        deposits: { credit: 0, debit: 0 }
    };
    
    dateTransactions.forEach(tx => {
        if (originalTotals[tx.module]) {
            if (tx.tx_type === 'credit') {
                originalTotals[tx.module].credit += tx.amount;
            } else {
                originalTotals[tx.module].debit += tx.amount;
            }
        }
    });
    
    console.log('Original totals:', originalTotals);
    
    // Get the NEW values from the edited inputs
    const inputs = row.querySelectorAll('.editable-input:not([readonly])');
    const newTotals = {
        shares: { credit: 0, debit: 0 },
        loans: { credit: 0, debit: 0 },
        savings: { credit: 0, debit: 0 },
        deposits: { credit: 0, debit: 0 }
    };
    
    inputs.forEach(input => {
        const field = input.getAttribute('data-field');
        const value = parseFloat(input.value) || 0;
        
        console.log('Input field:', field, 'Value:', value);
        
        if (field) {
            const [module, type] = field.split('-');
            if (newTotals[module] && (type === 'credit' || type === 'debit')) {
                newTotals[module][type] = value;
            }
        }
    });
    
    console.log('New totals from inputs:', newTotals);
    
    // Calculate the DIFFERENCES (what needs to be added)
    try {
        showLoading();
        let changesMade = false;
        
        for (const [module, newAmounts] of Object.entries(newTotals)) {
            const original = originalTotals[module];
            
            // Calculate differences
            const creditDiff = newAmounts.credit - original.credit;
            const debitDiff = newAmounts.debit - original.debit;
            
            console.log(`${module}: Credit diff = ${creditDiff}, Debit diff = ${debitDiff}`);
            
            // Only create new transactions if there's an increase
            if (creditDiff > 0) {
                console.log(`Creating credit transaction for ${module}: ${creditDiff}`);
                await createOrUpdateTransaction(module, 'credit', creditDiff);
                changesMade = true;
            }
            
            if (debitDiff > 0) {
                console.log(`Creating debit transaction for ${module}: ${debitDiff}`);
                await createOrUpdateTransaction(module, 'debit', debitDiff);
                changesMade = true;
            }
            
            // Warn if they're trying to reduce amounts (not supported yet)
            if (creditDiff < 0 || debitDiff < 0) {
                alert(`Warning: Cannot reduce ${module} amounts. Only additions are supported.`);
            }
        }
        
        if (changesMade) {
            // Success - UI already updated, no alert needed
            await openMemberDetail(currentMemberId);
        } else {
            // No changes - just cancel editing
            cancelRowEditing();
        }
        
    } catch (error) {
        console.error('Error saving transactions:', error);
        alert(error.message || 'Failed to save changes');
    } finally {
        hideLoading();
    }
}

async function createOrUpdateTransaction(module, txType, amount) {
    const response = await fetch(`${API_BASE_URL}/admin/members/transaction`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
            user_id: currentMemberId,
            module: module,
            tx_type: txType,
            amount: amount,
            description: `${module.charAt(0).toUpperCase() + module.slice(1)} ${txType} - Recorded by admin`
        })
    });
    
    if (response.status === 401) {
        localStorage.clear();
        window.location.href = '/pages/admin-login.html';
        throw new Error('Session expired');
    }
    
    const data = await response.json();
    
    if (!response.ok) {
        throw new Error(data.detail || `Failed to record ${module} ${txType}`);
    }
    
    return data;
}

function closeMemberModal() {
    document.getElementById('memberModal').classList.remove('active');
    document.getElementById('addTxForm').classList.remove('active');
    document.getElementById('manualTxForm').reset();
    currentMemberId = null;
    currentMemberData = null;
}

// ── Add New Meeting Day (Instant Row Creation) ──────────────────────────────

function addNewMeetingDay() {
    if (!currentMemberId) {
        alert('No member selected');
        return;
    }
    
    const tbody = document.getElementById('transactionGridBody');
    const today = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
    
    // Create a temporary ID for the new row
    const tempId = `new-${Date.now()}`;
    
    // Create new empty row with today's date
    const newRow = `
        <tr id="tx-row-${tempId}" data-tx-ids="${tempId}" data-date="${today}" class="editing new-row">
            <td>NEW</td>
            <td>${today}</td>
            <td class="credit-col" data-field="shares-credit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="debit-col" data-field="shares-debit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="balance-col" data-field="shares-balance">-</td>
            <td class="credit-col" data-field="loans-credit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="debit-col" data-field="loans-debit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="balance-col" data-field="loans-balance">-</td>
            <td class="credit-col" data-field="savings-credit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="debit-col" data-field="savings-debit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="balance-col" data-field="savings-balance">-</td>
            <td class="credit-col" data-field="deposits-credit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="debit-col" data-field="deposits-debit"><input type="number" step="0.01" min="0" placeholder="0.00" value="0"></td>
            <td class="balance-col" data-field="deposits-balance">-</td>
            <td>
                <button class="btn-save-tx" data-temp-id="${tempId}" title="Save this day's transactions">💾</button>
                <button class="btn-cancel-tx" data-temp-id="${tempId}" title="Cancel">✖️</button>
            </td>
        </tr>
    `;
    
    // Insert at the top of the table
    tbody.insertAdjacentHTML('afterbegin', newRow);
    
    // Add event listeners
    const saveBtn = tbody.querySelector(`button.btn-save-tx[data-temp-id="${tempId}"]`);
    const cancelBtn = tbody.querySelector(`button.btn-cancel-tx[data-temp-id="${tempId}"]`);
    
    if (saveBtn) {
        saveBtn.addEventListener('click', () => saveNewMeetingDay(tempId));
    }
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => cancelNewMeetingDay(tempId));
    }
    
    // Focus on first input
    const firstInput = tbody.querySelector(`#tx-row-${tempId} input`);
    if (firstInput) firstInput.focus();
}

async function saveNewMeetingDay(tempId) {
    console.log('saveNewMeetingDay called with tempId:', tempId);
    
    const row = document.getElementById(`tx-row-${tempId}`);
    if (!row) {
        console.error('Row not found:', tempId);
        return;
    }
    
    // Get all input values
    const inputs = row.querySelectorAll('input[type="number"]');
    console.log('Found inputs:', inputs.length);
    
    const values = Array.from(inputs).map(input => parseFloat(input.value) || 0);
    console.log('Values:', values);
    
    // Map to modules: [shares-cr, shares-db, loans-cr, loans-db, savings-cr, savings-db, deposits-cr, deposits-db]
    const [sharesCr, sharesDb, loansCr, loansDb, savingsCr, savingsDb, depositsCr, depositsDb] = values;
    
    // Build transactions array (only for non-zero amounts)
    const transactions = [];
    
    if (sharesCr > 0) transactions.push({ module: 'shares', tx_type: 'credit', amount: sharesCr });
    if (sharesDb > 0) transactions.push({ module: 'shares', tx_type: 'debit', amount: sharesDb });
    if (loansCr > 0) transactions.push({ module: 'loans', tx_type: 'credit', amount: loansCr });
    if (loansDb > 0) transactions.push({ module: 'loans', tx_type: 'debit', amount: loansDb });
    if (savingsCr > 0) transactions.push({ module: 'savings', tx_type: 'credit', amount: savingsCr });
    if (savingsDb > 0) transactions.push({ module: 'savings', tx_type: 'debit', amount: savingsDb });
    if (depositsCr > 0) transactions.push({ module: 'deposits', tx_type: 'credit', amount: depositsCr });
    if (depositsDb > 0) transactions.push({ module: 'deposits', tx_type: 'debit', amount: depositsDb });
    
    console.log('Transactions to create:', transactions);
    
    if (transactions.length === 0) {
        alert('Please enter at least one transaction amount (must be greater than 0)');
        return;
    }
    
    try {
        showLoading();
        
        // Create each transaction
        for (const tx of transactions) {
            console.log('Creating transaction:', tx);
            
            const response = await fetch(`${API_BASE_URL}/admin/members/transaction`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    user_id: currentMemberId,
                    module: tx.module,
                    tx_type: tx.tx_type,
                    amount: tx.amount,
                    description: `Meeting transaction - ${new Date().toLocaleDateString('en-GB')}`
                })
            });
            
            if (response.status === 401) {
                localStorage.clear();
                window.location.href = '/pages/admin-login.html';
                return;
            }
            
            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.detail || 'Failed to add transaction');
            }
            
            console.log('Transaction created successfully');
        }
        
        console.log('All transactions created, reloading member details...');
        
        // Success - reload member details
        await openMemberDetail(currentMemberId);
        
    } catch (error) {
        console.error('Error saving meeting day:', error);
        alert(error.message || 'Failed to save meeting day transactions');
    } finally {
        hideLoading();
    }
}

function cancelNewMeetingDay(tempId) {
    const row = document.getElementById(`tx-row-${tempId}`);
    if (row && confirm('Cancel this new meeting day?')) {
        row.remove();
    }
}

// ── Pending Requests ──────────────────────────────────────────────────────────

let allTransactionsData = [];

async function loadAllTransactions() {
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/transactions/all?limit=200`, {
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
        renderAllTransactions(allTransactionsData);
        
    } catch (error) {
        console.error('Error loading all transactions:', error);
        alert('Failed to load transactions');
    } finally {
        hideLoading();
    }
}

// Transaction search
document.getElementById('transactionSearch').addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const filtered = allTransactionsData.filter(tx => 
        tx.user.full_name.toLowerCase().includes(query) ||
        tx.user.member_id.toLowerCase().includes(query) ||
        (tx.user.society && tx.user.society.toLowerCase().includes(query)) ||
        tx.module.toLowerCase().includes(query) ||
        tx.tx_type.toLowerCase().includes(query) ||
        tx.description.toLowerCase().includes(query)
    );
    renderAllTransactions(filtered);
});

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
        
        const typeColor = tx.tx_type === 'credit' ? '#10b981' : '#ef4444';
        const moduleColor = {
            'deposits': '#3b82f6',
            'savings': '#10b981',
            'loans': '#f59e0b',
            'shares': '#8b5cf6'
        }[tx.module] || '#6b7280';
        
        return `
            <tr>
                <td>${date}</td>
                <td>${tx.user.full_name}</td>
                <td>${tx.user.member_id}</td>
                <td><span style="background: rgba(99, 102, 241, 0.1); color: #4f46e5; padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-weight: 600;">${tx.user.society || 'Unassigned'}</span></td>
                <td><span style="background: ${moduleColor}; color: white; padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem;">${tx.module.toUpperCase()}</span></td>
                <td><span style="color: ${typeColor}; font-weight: 600;">${tx.tx_type.toUpperCase()}</span></td>
                <td>${formatCurrency(tx.amount)}</td>
                <td>${formatCurrency(tx.balance_after)}</td>
                <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${tx.description}">${tx.description}</td>
            </tr>
        `;
    }).join('');
}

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
        alert('Failed to load pending requests');
    } finally {
        hideLoading();
    }
}

function renderPendingRequests(data) {
    const container = document.getElementById('requestsContainer');
    
    const totalRequests = data.loans.length + data.withdrawals.length;
    
    if (totalRequests === 0) {
        container.innerHTML = '<div class="empty-state">No pending requests</div>';
        return;
    }
    
    let html = '';
    
    // Render loan applications
    data.loans.forEach(loan => {
        html += `
            <div class="request-card">
                <div class="request-header">
                    <div>
                        <span class="request-type-badge badge-loan">LOAN APPLICATION</span>
                        <h3>${loan.user.full_name} (${loan.user.member_id})</h3>
                    </div>
                    <div class="request-actions">
                        <button class="btn-approve" onclick="approveLoan(${loan.id})">Approve</button>
                        <button class="btn-reject" onclick="rejectLoan(${loan.id})">Reject</button>
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">
                    <div>
                        <strong>Amount:</strong> ${formatCurrency(loan.principal)}
                    </div>
                    <div>
                        <strong>Tenure:</strong> ${loan.tenure_months} months
                    </div>
                    <div>
                        <strong>Purpose:</strong> ${loan.purpose}
                    </div>
                </div>
            </div>
        `;
    });
    
    // Render withdrawal requests
    data.withdrawals.forEach(withdrawal => {
        html += `
            <div class="request-card">
                <div class="request-header">
                    <div>
                        <span class="request-type-badge badge-withdrawal">${withdrawal.module.toUpperCase()} WITHDRAWAL</span>
                        <h3>${withdrawal.user.full_name} (${withdrawal.user.member_id})</h3>
                    </div>
                    <div class="request-actions">
                        <button class="btn-approve" onclick="approveWithdrawal(${withdrawal.id})">Approve</button>
                        <button class="btn-reject" onclick="rejectWithdrawal(${withdrawal.id})">Reject</button>
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">
                    <div>
                        <strong>Amount:</strong> ${formatCurrency(withdrawal.amount)}
                    </div>
                    <div>
                        <strong>Bank:</strong> ${withdrawal.bank_name}<br>
                        <strong>Account:</strong> ${withdrawal.account_number} (${withdrawal.account_name})
                    </div>
                    <div>
                        <strong>Reason:</strong> ${withdrawal.reason || 'Not specified'}
                    </div>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

// ── Approve/Reject Loan ───────────────────────────────────────────────────────

async function approveLoan(loanId) {
    const interestRate = prompt('Enter interest rate (% per month):');
    
    if (interestRate === null) return; // User cancelled
    
    const rate = parseFloat(interestRate);
    if (isNaN(rate) || rate < 0) {
        alert('Invalid interest rate');
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/loans/${loanId}/approve?interest_rate=${rate}`, {
            method: 'PUT',
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to approve loan');
        }
        
        // Success - UI already updated, no alert needed
        loadPendingRequests(); // Reload
        
    } catch (error) {
        console.error('Error approving loan:', error);
        alert(error.message || 'Failed to approve loan');
    } finally {
        hideLoading();
    }
}

async function rejectLoan(loanId) {
    if (!confirm('Are you sure you want to reject this loan application?')) {
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/loans/${loanId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to reject loan');
        }
        
        // Success - UI already updated, no alert needed
        loadPendingRequests(); // Reload
        
    } catch (error) {
        console.error('Error rejecting loan:', error);
        alert(error.message || 'Failed to reject loan');
    } finally {
        hideLoading();
    }
}

// ── Approve/Reject Withdrawal ─────────────────────────────────────────────────

async function approveWithdrawal(withdrawalId) {
    if (!confirm('Approve this withdrawal request? The amount will be debited from the member\'s account.')) {
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/withdrawals/${withdrawalId}/approve`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to approve withdrawal');
        }
        
        // Success - UI already updated, no alert needed
        loadPendingRequests(); // Reload
        
    } catch (error) {
        console.error('Error approving withdrawal:', error);
        alert(error.message || 'Failed to approve withdrawal');
    } finally {
        hideLoading();
    }
}

async function rejectWithdrawal(withdrawalId) {
    if (!confirm('Are you sure you want to reject this withdrawal request?')) {
        return;
    }
    
    try {
        showLoading();
        const response = await fetch(`${API_BASE_URL}/admin/withdrawals/${withdrawalId}/reject`, {
            method: 'POST',
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to reject withdrawal');
        }
        
        // Success - UI already updated, no alert needed
        loadPendingRequests(); // Reload
        
    } catch (error) {
        console.error('Error rejecting withdrawal:', error);
        alert(error.message || 'Failed to reject withdrawal');
    } finally {
        hideLoading();
    }
}

// ── Utility Functions ─────────────────────────────────────────────────────────

function formatCurrency(amount) {
    return '₦' + parseFloat(amount).toLocaleString('en-NG', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// ── Event Listeners ───────────────────────────────────────────────────────────

// ── Shares Deduction Functions ────────────────────────────────────────────────

// Load stats for shares deduction page
async function loadSharesDeductionStats() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/dashboard/stats`, {
            headers: getAuthHeaders()
        });
        
        if (!response.ok) return;
        
        const data = await response.json();
        
        // Update member count
        document.getElementById('totalMembersCount').textContent = data.total_members || 0;
        
        // Update total shares balance
        const sharesBalance = data.total_shares || 0;
        document.getElementById('totalSharesBalance').textContent = `₦${sharesBalance.toLocaleString()}`;
        
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

// Preview button handler
document.getElementById('previewBtn').addEventListener('click', async () => {
    const amount = parseFloat(document.getElementById('deductAmount').value);
    
    if (!amount || amount <= 0) {
        showDeductError('Please enter a valid amount first');
        return;
    }
    
    try {
        // Get member count from stats
        const response = await fetch(`${API_BASE_URL}/admin/dashboard/stats`, {
            headers: getAuthHeaders()
        });
        
        if (!response.ok) return;
        
        const data = await response.json();
        const memberCount = data.total_members || 0;
        const totalDeduction = amount * memberCount;
        
        // Show preview
        document.getElementById('previewMemberCount').textContent = memberCount;
        document.getElementById('previewAmount').textContent = `₦${amount.toLocaleString()}`;
        document.getElementById('previewTotal').textContent = `₦${totalDeduction.toLocaleString()}`;
        document.getElementById('deductionPreview').style.display = 'block';
        
        hideDeductError();
        
    } catch (error) {
        console.error('Error loading preview:', error);
        showDeductError('Failed to load preview');
    }
});

// Shares deduction form
document.getElementById('sharesDeductionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const meetingDate = document.getElementById('meetingDate').value;
    const amount = parseFloat(document.getElementById('deductAmount').value);
    const description = document.getElementById('deductDescription').value;
    
    if (!meetingDate) {
        showDeductError('Please select a meeting date');
        return;
    }
    
    if (!amount || amount <= 0) {
        showDeductError('Please enter a valid amount');
        return;
    }
    
    if (!confirm(`Deduct ₦${amount.toLocaleString()} from members' shares for ${meetingDate}?\n\nMembers who already paid on this date will be skipped.\n\nThis action cannot be undone.`)) {
        return;
    }
    
    try {
        showLoading();
        hideDeductError();
        
        const response = await fetch(`${API_BASE_URL}/admin/shares/deduct`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                amount: amount,
                description: description,
                meeting_date: meetingDate,
                user_ids: []  // Empty = all members
            })
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to process deduction');
        }
        
        // Show results
        displayDeductionResults(data);
        
        // Reset form
        document.getElementById('sharesDeductionForm').reset();
        
    } catch (error) {
        console.error('Error processing shares deduction:', error);
        showDeductError(error.message || 'Failed to process deduction');
    } finally {
        hideLoading();
    }
});

function showDeductError(message) {
    const errorDiv = document.getElementById('deductError');
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
}

function hideDeductError() {
    document.getElementById('deductError').style.display = 'none';
}

function displayDeductionResults(data) {
    const resultsDiv = document.getElementById('deductionResults');
    const contentDiv = document.getElementById('resultsContent');
    
    let html = `
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; margin-bottom: 1rem;">
            <div>
                <strong>Meeting Date:</strong> ${data.meeting_date}
            </div>
            <div>
                <strong>Total Members:</strong> ${data.total_members}
            </div>
            <div>
                <strong>Successful:</strong> <span style="color: #10b981;">${data.successful}</span>
            </div>
            <div>
                <strong>Skipped:</strong> <span style="color: #f59e0b;">${data.skipped}</span>
            </div>
            <div>
                <strong>Failed:</strong> <span style="color: #ef4444;">${data.failed}</span>
            </div>
            <div>
                <strong>Total Deducted:</strong> ₦${data.total_deducted.toLocaleString()}
            </div>
        </div>
    `;
    
    if (data.skipped > 0) {
        html += `
            <div style="background: #fef3c7; padding: 1rem; border-radius: 6px; margin-top: 1rem;">
                <strong style="color: #d97706;">Skipped Members (Already Paid):</strong>
                <ul style="margin-top: 0.5rem; margin-left: 1.5rem;">
                    ${data.skipped_members.map(m => `<li>${m.name} (${m.member_id}): ${m.reason}</li>`).join('')}
                </ul>
            </div>
        `;
    }
    
    if (data.failed > 0) {
        html += `
            <div style="background: #fee2e2; padding: 1rem; border-radius: 6px; margin-top: 1rem;">
                <strong style="color: #dc2626;">Failed Members:</strong>
                <ul style="margin-top: 0.5rem; margin-left: 1.5rem;">
                    ${data.failed_members.map(m => `<li>${m.name} (${m.member_id}): ${m.reason}</li>`).join('')}
                </ul>
            </div>
        `;
    }
    
    contentDiv.innerHTML = html;
    resultsDiv.style.display = 'block';
}

// Navigation
document.querySelectorAll('.sidebar-link').forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.getAttribute('data-page');
        showPage(page);
    });
});

// Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.clear();
        window.location.href = '/pages/admin-login.html';
    }
});

// Close modal when clicking overlay
document.getElementById('memberModal').addEventListener('click', (e) => {
    if (e.target.id === 'memberModal') {
        closeMemberModal();
    }
});

// ── Initialize ────────────────────────────────────────────────────────────────

window.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    
    // Load admin name
    const userData = localStorage.getItem('user_data');
    if (userData) {
        const user = JSON.parse(userData);
        document.getElementById('adminName').textContent = user.full_name;
    }
    
    // Load initial page (dashboard)
    showPage('dashboard');
});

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

// Call mobile menu setup on load
setupMobileMenu();


// ── Bulk Import Functions ─────────────────────────────────────────────────────

function downloadTemplate() {
    window.open(`${API_BASE_URL}/admin/bulk-import/template`, '_blank');
}

async function uploadCSV() {
    const fileInput = document.getElementById('csvFileInput');
    const file = fileInput.files[0];
    
    if (!file) {
        alert('Please select a CSV file');
        return;
    }
    
    if (!file.name.endsWith('.csv')) {
        alert('Please select a valid CSV file');
        return;
    }
    
    try {
        showLoading();
        
        const formData = new FormData();
        formData.append('file', file);
        
        const response = await fetch(`${API_BASE_URL}/admin/bulk-import/transactions`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${getAuthToken()}`
            },
            body: formData
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Import failed');
        }
        
        // Show results
        displayImportResults(data);
        
        // Clear file input
        fileInput.value = '';
        
    } catch (error) {
        console.error('Error uploading CSV:', error);
        alert(error.message || 'Failed to import CSV');
    } finally {
        hideLoading();
    }
}

function displayImportResults(data) {
    const resultsDiv = document.getElementById('importResults');
    
    const summary = data.summary;
    const details = data.details;
    
    let html = `
        <div style="background: white; padding: 1.5rem; border-radius: 8px; border: 2px solid var(--green-primary);">
            <h3 style="color: var(--green-primary); margin-bottom: 1rem;">✅ Import Completed</h3>
            
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
                <div style="background: var(--gray-50); padding: 1rem; border-radius: 8px; text-align: center;">
                    <div style="font-size: 2rem; font-weight: 700; color: var(--blue-primary);">${summary.total_rows}</div>
                    <div style="color: var(--gray-600); font-size: 0.875rem;">Total Rows</div>
                </div>
                <div style="background: var(--green-50); padding: 1rem; border-radius: 8px; text-align: center;">
                    <div style="font-size: 2rem; font-weight: 700; color: var(--green-primary);">${summary.imported}</div>
                    <div style="color: var(--gray-600); font-size: 0.875rem;">Imported</div>
                </div>
                <div style="background: var(--orange-50); padding: 1rem; border-radius: 8px; text-align: center;">
                    <div style="font-size: 2rem; font-weight: 700; color: #f59e0b;">${summary.skipped}</div>
                    <div style="color: var(--gray-600); font-size: 0.875rem;">Skipped</div>
                </div>
                <div style="background: var(--red-50); padding: 1rem; border-radius: 8px; text-align: center;">
                    <div style="font-size: 2rem; font-weight: 700; color: #ef4444;">${summary.failed}</div>
                    <div style="color: var(--gray-600); font-size: 0.875rem;">Failed</div>
                </div>
            </div>
    `;
    
    // Show imported details
    if (details.imported && details.imported.length > 0) {
        html += `
            <h4 style="margin-top: 1rem; margin-bottom: 0.5rem; color: var(--green-primary);">✅ Successfully Imported (First 10)</h4>
            <ul style="list-style: none; padding: 0;">
        `;
        details.imported.forEach(item => {
            html += `<li style="padding: 0.5rem; background: var(--green-50); margin-bottom: 0.5rem; border-radius: 4px;">
                Row ${item.row}: ${item.member_id} - ${item.transactions} transaction(s) created
            </li>`;
        });
        html += '</ul>';
    }
    
    // Show failed details
    if (details.failed && details.failed.length > 0) {
        html += `
            <h4 style="margin-top: 1rem; margin-bottom: 0.5rem; color: #ef4444;">❌ Failed (First 10)</h4>
            <ul style="list-style: none; padding: 0;">
        `;
        details.failed.forEach(item => {
            html += `<li style="padding: 0.5rem; background: var(--red-50); margin-bottom: 0.5rem; border-radius: 4px;">
                Row ${item.row}: ${item.member_id} - ${item.reason}
            </li>`;
        });
        html += '</ul>';
    }
    
    html += '</div>';
    
    resultsDiv.innerHTML = html;
    resultsDiv.style.display = 'block';
    
    // Scroll to results
    resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

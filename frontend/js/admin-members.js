// ══════════════════════════════════════════════════════════════════════════════
// ADMIN MEMBERS PAGE - Societies and Members Management
// ══════════════════════════════════════════════════════════════════════════════

// API_BASE_URL is loaded from config.js

let allMembers = [];
let currentSociety = '';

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

// ── Load All Members and Render Societies ────────────────────────────────────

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
        renderSocieties();
        
    } catch (error) {
        console.error('Error loading members:', error);
        const grid = document.getElementById('societiesGrid');
        if (grid) {
            grid.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: var(--space-8); color: var(--text-secondary);">
                    <div style="font-size: 4rem; margin-bottom: var(--space-4); opacity: 0.5;">❌</div>
                    <p>Failed to load members</p>
                    <button onclick="loadAllMembers()" style="margin-top: 1rem;" class="btn-view">Retry</button>
                </div>
            `;
        }
    } finally {
        hideLoading();
    }
}

// ── Render Societies Grid ─────────────────────────────────────────────────────

function renderSocieties() {
    const grid = document.getElementById('societiesGrid');
    if (!grid) return;
    
    // Group members by society
    const groups = {};
    
    // Initialize from SOCIETIES array (if available)
    if (typeof SOCIETIES !== 'undefined') {
        SOCIETIES.forEach(s => groups[s] = []);
    }
    
    // Group users
    allMembers.forEach(user => {
        const society = user.society || 'Unassigned';
        if (!groups[society]) groups[society] = [];
        groups[society].push(user);
    });
    
    const societies = Object.keys(groups).sort();
    
    if (societies.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: var(--space-8); color: var(--text-secondary);">
                <div style="font-size: 4rem; margin-bottom: var(--space-4); opacity: 0.5;">🏛️</div>
                <p>No societies found</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = societies.map(society => `
        <div class="society-card" onclick="viewSociety('${society.replace(/'/g, "\\'")}')">
            <div class="society-name">🏛️ ${society}</div>
            <div class="society-count">${groups[society].length} members</div>
        </div>
    `).join('');
    
    // Setup search
    const searchInput = document.getElementById('societySearch');
    if (searchInput) {
        searchInput.oninput = (e) => {
            const search = e.target.value.toLowerCase();
            document.querySelectorAll('.society-card').forEach(card => {
                const name = card.querySelector('.society-name').textContent.toLowerCase();
                card.style.display = name.includes(search) ? '' : 'none';
            });
        };
    }
}

// ── View Society Members ──────────────────────────────────────────────────────

function viewSociety(society) {
    currentSociety = society;
    const members = allMembers.filter(u => (u.society || 'Unassigned') === society);
    
    // Update page title
    document.getElementById('pageTitle').textContent = society;
    document.getElementById('pageSubtitle').textContent = `${members.length} members in this society`;
    
    // Render members table
    const tbody = document.getElementById('membersBody');
    if (!tbody) return;
    
    if (members.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: var(--space-8); color: var(--text-secondary);">
                    <div style="font-size: 3rem; margin-bottom: var(--space-3); opacity: 0.5;">👥</div>
                    <p>No members in this society yet</p>
                </td>
            </tr>
        `;
    } else {
        tbody.innerHTML = members.map(m => {
            // Helper to get balance from different structures
            const getBalance = (module) => {
                if (m.accounts && Array.isArray(m.accounts)) {
                    const account = m.accounts.find(a => a.module === module);
                    if (account) return account.balance || 0;
                }
                if (m.balances && m.balances[module] !== undefined) {
                    return m.balances[module];
                }
                return 0;
            };
            
            return `
                <tr>
                    <td>
                        <div class="member-name">${m.full_name}</div>
                        <div class="member-id">${m.member_id}</div>
                    </td>
                    <td>${m.email}</td>
                    <td><span class="balance-amount">${formatCurrency(getBalance('shares'))}</span></td>
                    <td><span class="balance-amount">${formatCurrency(getBalance('savings'))}</span></td>
                    <td><span class="balance-amount">${formatCurrency(getBalance('loans'))}</span></td>
                    <td><span class="balance-amount">${formatCurrency(getBalance('deposits'))}</span></td>
                    <td>
                        <button class="btn-view" onclick="viewMemberCard(${m.id})">View Card</button>
                    </td>
                </tr>
            `;
        }).join('');
    }
    
    // Show members view, hide societies view
    document.getElementById('societiesView').style.display = 'none';
    document.getElementById('membersView').style.display = 'block';
    
    // Setup member search
    const searchInput = document.getElementById('memberSearch');
    if (searchInput) {
        searchInput.oninput = (e) => {
            const search = e.target.value.toLowerCase();
            document.querySelectorAll('#membersBody tr').forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(search) ? '' : 'none';
            });
        };
    }
}

// ── Show Societies View ───────────────────────────────────────────────────────

function showSocieties() {
    document.getElementById('pageTitle').textContent = 'Members by Society';
    document.getElementById('pageSubtitle').textContent = 'View and manage cooperative members';
    
    document.getElementById('societiesView').style.display = 'block';
    document.getElementById('membersView').style.display = 'none';
}

// ── View Member Transaction Card ──────────────────────────────────────────────

let currentMemberId = null;
let currentMemberData = null;

async function viewMemberCard(memberId) {
    try {
        showLoading();
        currentMemberId = memberId;
        
        const response = await fetch(`${API_BASE_URL}/admin/members/${memberId}`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) throw new Error('Failed to load member details');
        
        currentMemberData = await response.json();
        
        // Update modal header
        document.getElementById('modalMemberName').textContent = currentMemberData.user.full_name;
        document.getElementById('modalMemberId').textContent = `ID: ${currentMemberData.user.member_id}`;
        
        // Render transaction card
        renderTransactionCard(currentMemberData.transactions);
        
        // Show modal
        document.getElementById('memberModal').classList.add('active');
        
    } catch (error) {
        console.error('Error loading member details:', error);
        alert('Failed to load member details');
    } finally {
        hideLoading();
    }
}

function renderTransactionCard(transactions) {
    const tbody = document.getElementById('transactionGridBody');
    
    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align: center; padding: 2rem;">No transactions yet</td></tr>';
        return;
    }
    
    // Group transactions by date
    const grouped = {};
    transactions.forEach(tx => {
        const txDate = new Date(tx.created_at);
        const dateKey = txDate.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
        
        if (!grouped[dateKey]) {
            grouped[dateKey] = {
                date: dateKey,
                time: txDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                shares: { credit: 0, debit: 0, balance: 0 },
                loans: { credit: 0, debit: 0, balance: 0 },
                savings: { credit: 0, debit: 0, balance: 0 },
                deposits: { credit: 0, debit: 0, balance: 0 },
                transactions: []
            };
        }
        
        const sessionData = grouped[dateKey];
        sessionData.transactions.push(tx);
        
        // Aggregate amounts
        if (tx.module === 'shares') {
            if (tx.tx_type === 'credit') sessionData.shares.credit += tx.amount;
            else sessionData.shares.debit += tx.amount;
        } else if (tx.module === 'loans') {
            if (tx.tx_type === 'credit') sessionData.loans.credit += tx.amount;
            else sessionData.loans.debit += tx.amount;
        } else if (tx.module === 'savings') {
            if (tx.tx_type === 'credit') sessionData.savings.credit += tx.amount;
            else sessionData.savings.debit += tx.amount;
        } else if (tx.module === 'deposits') {
            if (tx.tx_type === 'credit') sessionData.deposits.credit += tx.amount;
            else sessionData.deposits.debit += tx.amount;
        }
    });
    
    // Set balance_after from most recent transaction per date
    // Shares and Loans show cumulative balance
    // Savings and Deposits show daily net (credit - debit)
    Object.values(grouped).forEach(sessionData => {
        const sortedTxs = sessionData.transactions.sort((a, b) => 
            new Date(a.created_at) - new Date(b.created_at)
        );
        
        // Shares balance (cumulative)
        const sharesTxs = sortedTxs.filter(tx => tx.module === 'shares');
        if (sharesTxs.length > 0) {
            const latestSharesTx = sharesTxs[sharesTxs.length - 1];
            sessionData.shares.balance = latestSharesTx.balance_after;
        }
        
        // Loans balance (cumulative)
        const loansTxs = sortedTxs.filter(tx => tx.module === 'loans');
        if (loansTxs.length > 0) {
            const latestLoansTx = loansTxs[loansTxs.length - 1];
            sessionData.loans.balance = latestLoansTx.balance_after;
        }
    });
    
    // Sort by most recent first
    const groupedData = Object.values(grouped).sort((a, b) => {
        const dateA = new Date(a.transactions[0].created_at);
        const dateB = new Date(b.transactions[0].created_at);
        return dateB - dateA;
    });
    
    // Render rows
    tbody.innerHTML = groupedData.map((sessionData, index) => {
        const txIds = sessionData.transactions.map(t => t.id).join(',');
        const savingsNet = sessionData.savings.credit - sessionData.savings.debit;
        const depositsNet = sessionData.deposits.credit - sessionData.deposits.debit;
        
        return `
            <tr id="tx-row-${txIds}" data-tx-ids="${txIds}" data-date="${sessionData.date}">
                <td>${index + 1}</td>
                <td>${sessionData.date}<br><small style="color: #6b7280;">${sessionData.time}</small></td>
                <td class="credit-col">${sessionData.shares.credit > 0 ? formatCurrency(sessionData.shares.credit) : '-'}</td>
                <td class="debit-col">${sessionData.shares.debit > 0 ? formatCurrency(sessionData.shares.debit) : '-'}</td>
                <td class="balance-col">${sessionData.shares.balance > 0 ? formatCurrency(sessionData.shares.balance) : '-'}</td>
                <td class="credit-col">${sessionData.loans.credit > 0 ? formatCurrency(sessionData.loans.credit) : '-'}</td>
                <td class="debit-col">${sessionData.loans.debit > 0 ? formatCurrency(sessionData.loans.debit) : '-'}</td>
                <td class="balance-col">${sessionData.loans.balance > 0 ? formatCurrency(sessionData.loans.balance) : '-'}</td>
                <td class="credit-col">${sessionData.savings.credit > 0 ? formatCurrency(sessionData.savings.credit) : '-'}</td>
                <td class="debit-col">${sessionData.savings.debit > 0 ? formatCurrency(sessionData.savings.debit) : '-'}</td>
                <td class="balance-col">${savingsNet !== 0 ? formatCurrency(Math.abs(savingsNet)) : '-'}</td>
                <td class="credit-col">${sessionData.deposits.credit > 0 ? formatCurrency(sessionData.deposits.credit) : '-'}</td>
                <td class="debit-col">${sessionData.deposits.debit > 0 ? formatCurrency(sessionData.deposits.debit) : '-'}</td>
                <td class="balance-col">${depositsNet !== 0 ? formatCurrency(Math.abs(depositsNet)) : '-'}</td>
                <td>
                    <button class="btn-edit-tx" data-tx-ids="${txIds}" title="Edit this day's transactions">✏️</button>
                </td>
            </tr>
        `;
    }).join('');
    
    // Add event delegation for edit buttons
    tbody.querySelectorAll('.btn-edit-tx').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            const txIds = this.getAttribute('data-tx-ids');
            editMeetingDay(txIds);
        });
    });
}

function closeMemberModal() {
    document.getElementById('memberModal').classList.remove('active');
    currentMemberId = null;
    currentMemberData = null;
}

// ── Add New Meeting Day ───────────────────────────────────────────────────────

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
    
    const tempId = `new-${Date.now()}`;
    
    const newRow = `
        <tr id="tx-row-${tempId}" data-tx-ids="${tempId}" data-date="${today}" class="editing new-row" style="background: #f0fdf4;">
            <td style="font-weight: 700; color: #10b981;">NEW</td>
            <td>${today}</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="shares-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="shares-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="loans-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="loans-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="savings-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="savings-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="deposits-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="deposits-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td>
                <button onclick="saveNewMeetingDay('${tempId}')" title="Save" style="background: #10b981; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer; margin-right: 4px;">💾</button>
                <button onclick="cancelNewMeetingDay('${tempId}')" title="Cancel" style="background: #ef4444; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer;">✖️</button>
            </td>
        </tr>
    `;
    
    tbody.insertAdjacentHTML('afterbegin', newRow);
    tbody.querySelector(`#tx-row-${tempId} input`).focus();
}

async function saveNewMeetingDay(tempId) {
    const row = document.getElementById(`tx-row-${tempId}`);
    if (!row) return;
    
    const inputs = row.querySelectorAll('input[type="number"]');
    const [sharesCr, sharesDb, loansCr, loansDb, savingsCr, savingsDb, depositsCr, depositsDb] = 
        Array.from(inputs).map(input => parseFloat(input.value) || 0);
    
    const transactions = [];
    if (sharesCr > 0) transactions.push({ module: 'shares', tx_type: 'credit', amount: sharesCr });
    if (sharesDb > 0) transactions.push({ module: 'shares', tx_type: 'debit', amount: sharesDb });
    if (loansCr > 0) transactions.push({ module: 'loans', tx_type: 'credit', amount: loansCr });
    if (loansDb > 0) transactions.push({ module: 'loans', tx_type: 'debit', amount: loansDb });
    if (savingsCr > 0) transactions.push({ module: 'savings', tx_type: 'credit', amount: savingsCr });
    if (savingsDb > 0) transactions.push({ module: 'savings', tx_type: 'debit', amount: savingsDb });
    if (depositsCr > 0) transactions.push({ module: 'deposits', tx_type: 'credit', amount: depositsCr });
    if (depositsDb > 0) transactions.push({ module: 'deposits', tx_type: 'debit', amount: depositsDb });
    
    if (transactions.length === 0) {
        alert('Please enter at least one transaction amount');
        return;
    }
    
    try {
        showLoading();
        
        for (const tx of transactions) {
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
            
            if (!response.ok) throw new Error('Failed to create transaction');
        }
        
        // Reload member details to show updated data
        await viewMemberCard(currentMemberId);
        alert('✅ New meeting day added successfully!');
        
    } catch (error) {
        console.error('Error saving transactions:', error);
        alert('Failed to save transactions');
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

// ── Edit Existing Meeting Day ─────────────────────────────────────────────────

function editMeetingDay(txIds) {
    const row = document.getElementById(`tx-row-${txIds}`);
    if (!row) return;
    
    // Check if already editing
    if (row.classList.contains('editing')) {
        alert('This row is already being edited');
        return;
    }
    
    // Get current values from the row
    const cells = row.querySelectorAll('td');
    const date = row.getAttribute('data-date');
    
    // Parse current values (skip first two cells: #, Date)
    const sharesCr = parseFloat(cells[2].textContent.replace(/[^0-9.]/g, '')) || 0;
    const sharesDb = parseFloat(cells[3].textContent.replace(/[^0-9.]/g, '')) || 0;
    const loansCr = parseFloat(cells[5].textContent.replace(/[^0-9.]/g, '')) || 0;
    const loansDb = parseFloat(cells[6].textContent.replace(/[^0-9.]/g, '')) || 0;
    const savingsCr = parseFloat(cells[8].textContent.replace(/[^0-9.]/g, '')) || 0;
    const savingsDb = parseFloat(cells[9].textContent.replace(/[^0-9.]/g, '')) || 0;
    const depositsCr = parseFloat(cells[11].textContent.replace(/[^0-9.]/g, '')) || 0;
    const depositsDb = parseFloat(cells[12].textContent.replace(/[^0-9.]/g, '')) || 0;
    
    // Store original HTML for cancel
    row.setAttribute('data-original-html', row.innerHTML);
    
    // Convert to editable row
    row.classList.add('editing');
    row.style.background = '#fef3c7';
    
    row.innerHTML = `
        <td style="font-weight: 700; color: #f59e0b;">EDIT</td>
        <td>${date}</td>
        <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${sharesCr}" data-field="shares-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${sharesDb}" data-field="shares-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${loansCr}" data-field="loans-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${loansDb}" data-field="loans-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${savingsCr}" data-field="savings-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${savingsDb}" data-field="savings-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${depositsCr}" data-field="deposits-credit" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="${depositsDb}" data-field="deposits-debit" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td>
            <button onclick="saveMeetingDayEdit('${txIds}')" title="Save" style="background: #10b981; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer; margin-right: 4px;">💾</button>
            <button onclick="cancelMeetingDayEdit('${txIds}')" title="Cancel" style="background: #ef4444; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer;">✖️</button>
        </td>
    `;
    
    // Focus first input
    row.querySelector('input').focus();
}

async function saveMeetingDayEdit(txIds) {
    const row = document.getElementById(`tx-row-${txIds}`);
    if (!row) return;
    
    const inputs = row.querySelectorAll('input[type="number"]');
    const [sharesCr, sharesDb, loansCr, loansDb, savingsCr, savingsDb, depositsCr, depositsDb] = 
        Array.from(inputs).map(input => parseFloat(input.value) || 0);
    
    // Get original transaction IDs
    const originalTxIds = txIds.split(',').map(id => parseInt(id));
    
    try {
        showLoading();
        
        // Step 1: Delete old transactions for this meeting day
        for (const txId of originalTxIds) {
            const deleteResponse = await fetch(`${API_BASE_URL}/admin/transactions/${txId}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
            });
            
            if (!deleteResponse.ok) {
                console.warn(`Failed to delete transaction ${txId}`);
            }
        }
        
        // Step 2: Create new transactions with updated values
        const transactions = [];
        if (sharesCr > 0) transactions.push({ module: 'shares', tx_type: 'credit', amount: sharesCr });
        if (sharesDb > 0) transactions.push({ module: 'shares', tx_type: 'debit', amount: sharesDb });
        if (loansCr > 0) transactions.push({ module: 'loans', tx_type: 'credit', amount: loansCr });
        if (loansDb > 0) transactions.push({ module: 'loans', tx_type: 'debit', amount: loansDb });
        if (savingsCr > 0) transactions.push({ module: 'savings', tx_type: 'credit', amount: savingsCr });
        if (savingsDb > 0) transactions.push({ module: 'savings', tx_type: 'debit', amount: savingsDb });
        if (depositsCr > 0) transactions.push({ module: 'deposits', tx_type: 'credit', amount: depositsCr });
        if (depositsDb > 0) transactions.push({ module: 'deposits', tx_type: 'debit', amount: depositsDb });
        
        if (transactions.length === 0) {
            alert('Please enter at least one transaction amount');
            return;
        }
        
        const date = row.getAttribute('data-date');
        for (const tx of transactions) {
            const response = await fetch(`${API_BASE_URL}/admin/members/transaction`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    user_id: currentMemberId,
                    module: tx.module,
                    tx_type: tx.tx_type,
                    amount: tx.amount,
                    description: `Meeting transaction - ${date} (edited)`
                })
            });
            
            if (!response.ok) throw new Error('Failed to create transaction');
        }
        
        // Reload member details to show updated data
        await viewMemberCard(currentMemberId);
        alert('✅ Meeting day updated successfully!');
        
    } catch (error) {
        console.error('Error updating transactions:', error);
        alert('Failed to update transactions');
        // Restore original HTML on error
        const originalHtml = row.getAttribute('data-original-html');
        if (originalHtml) {
            row.innerHTML = originalHtml;
            row.classList.remove('editing');
            row.style.background = '';
        }
    } finally {
        hideLoading();
    }
}

function cancelMeetingDayEdit(txIds) {
    const row = document.getElementById(`tx-row-${txIds}`);
    if (!row) return;
    
    if (confirm('Cancel editing? All changes will be lost.')) {
        const originalHtml = row.getAttribute('data-original-html');
        if (originalHtml) {
            row.innerHTML = originalHtml;
            row.classList.remove('editing');
            row.style.background = '';
            row.removeAttribute('data-original-html');
        }
    }
}

// ── Initialize ────────────────────────────────────────────────────────────────

async function initPage() {
    if (!checkAuth()) return;
    
    await loadAllMembers();
}

// Start when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage);
} else {
    initPage();
}

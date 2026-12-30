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

// Format numbers with commas (e.g., 1000000 -> 1,000,000)
function formatNumberWithCommas(value) {
    // Remove all non-digit characters
    const numericValue = value.toString().replace(/\D/g, '');
    
    // Add commas
    return numericValue.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// Extract numeric value from formatted string
function getNumericValue(formattedValue) {
    return formattedValue.replace(/,/g, '');
}

// Setup number formatting on an input field
function setupNumberFormatting(input) {
    input.addEventListener('input', function(e) {
        const cursorPosition = this.selectionStart;
        const oldLength = this.value.length;
        
        // Format the value
        const formatted = formatNumberWithCommas(this.value);
        this.value = formatted;
        
        // Adjust cursor position to account for added/removed commas
        const newLength = formatted.length;
        const diff = newLength - oldLength;
        this.setSelectionRange(cursorPosition + diff, cursorPosition + diff);
    });
    
    // Format on blur to ensure clean value
    input.addEventListener('blur', function() {
        this.value = formatNumberWithCommas(this.value);
    });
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
let currentViewYear = new Date().getFullYear(); // Track which year we're viewing

async function viewMemberCard(memberId) {
    try {
        showLoading();
        currentMemberId = memberId;
        currentViewYear = new Date().getFullYear(); // Reset to current year when opening card
        
        const response = await fetch(`${API_BASE_URL}/admin/members/${memberId}?limit=500`, {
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
        
        // Update year display
        document.getElementById('currentYearDisplay').textContent = currentViewYear;
        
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

// ── Change Year Navigation ────────────────────────────────────────────────────

function changeYear(direction) {
    currentViewYear += direction;
    document.getElementById('currentYearDisplay').textContent = currentViewYear;
    renderTransactionCard(currentMemberData.transactions);
}

function renderTransactionCard(transactions) {
    const tbody = document.getElementById('transactionGridBody');
    
    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align: center; padding: 2rem;">No transactions yet</td></tr>';
        return;
    }
    
    // Filter transactions by current year
    const yearFilteredTransactions = transactions.filter(tx => {
        const txDate = new Date(tx.created_at);
        return txDate.getFullYear() === currentViewYear;
    });
    
    if (yearFilteredTransactions.length === 0) {
        tbody.innerHTML = `<tr><td colspan="14" style="text-align: center; padding: 2rem;">No transactions for ${currentViewYear}</td></tr>`;
        return;
    }
    
    // Group transactions by date
    const grouped = {};
    yearFilteredTransactions.forEach(tx => {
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
            <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="shares-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="shares-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="loans-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="loans-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="savings-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="savings-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="deposits-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
            <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="0" data-field="deposits-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
            <td class="balance-col">-</td>
            <td>
                <button onclick="saveNewMeetingDay('${tempId}')" title="Save" style="background: #10b981; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer; margin-right: 4px;">💾</button>
                <button onclick="cancelNewMeetingDay('${tempId}')" title="Cancel" style="background: #ef4444; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer;">✖️</button>
            </td>
        </tr>
    `;
    
    tbody.insertAdjacentHTML('afterbegin', newRow);
    
    // Apply number formatting to all inputs in the new row
    const newRowElement = tbody.querySelector(`#tx-row-${tempId}`);
    newRowElement.querySelectorAll('.number-input').forEach(input => setupNumberFormatting(input));
    
    newRowElement.querySelector('input').focus();
}

async function saveNewMeetingDay(tempId) {
    const row = document.getElementById(`tx-row-${tempId}`);
    if (!row) return;
    
    const inputs = row.querySelectorAll('input.number-input');
    const [sharesCr, sharesDb, loansCr, loansDb, savingsCr, savingsDb, depositsCr, depositsDb] = 
        Array.from(inputs).map(input => parseFloat(getNumericValue(input.value)) || 0);
    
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
        <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(sharesCr)}" data-field="shares-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(sharesDb)}" data-field="shares-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(loansCr)}" data-field="loans-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(loansDb)}" data-field="loans-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(savingsCr)}" data-field="savings-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(savingsDb)}" data-field="savings-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td class="credit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(depositsCr)}" data-field="deposits-credit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #10b981; border-radius: 4px;"></td>
        <td class="debit-col"><input type="text" inputmode="decimal" placeholder="0" value="${formatNumberWithCommas(depositsDb)}" data-field="deposits-debit" class="number-input" style="width: 100%; padding: 0.5rem; border: 1px solid #dc2626; border-radius: 4px;"></td>
        <td class="balance-col">-</td>
        <td>
            <button onclick="saveMeetingDayEdit('${txIds}')" title="Save" style="background: #10b981; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer; margin-right: 4px;">💾</button>
            <button onclick="cancelMeetingDayEdit('${txIds}')" title="Cancel" style="background: #ef4444; color: white; border: none; padding: 0.5rem; border-radius: 4px; cursor: pointer;">✖️</button>
        </td>
    `;
    
    // Apply number formatting to all inputs
    row.querySelectorAll('.number-input').forEach(input => setupNumberFormatting(input));
    
    // Focus first input
    row.querySelector('input').focus();
}

async function saveMeetingDayEdit(txIds) {
    const row = document.getElementById(`tx-row-${txIds}`);
    if (!row) return;
    
    const inputs = row.querySelectorAll('input.number-input');
    const [sharesCr, sharesDb, loansCr, loansDb, savingsCr, savingsDb, depositsCr, depositsDb] = 
        Array.from(inputs).map(input => parseFloat(getNumericValue(input.value)) || 0);
    
    // Get original transaction IDs
    const originalTxIds = txIds.split(',').map(id => parseInt(id));
    
    try {
        showLoading();
        
        // Build new transactions array (only non-zero amounts)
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
        
        // Convert date to ISO format (backend expects ISO format like "2026-11-29")
        // date is in format "29 Nov 2026", need to convert to "2026-11-29"
        let isoDate = null;
        if (date) {
            try {
                const parsedDate = new Date(date);
                if (!isNaN(parsedDate.getTime())) {
                    isoDate = parsedDate.toISOString().split('T')[0]; // Get YYYY-MM-DD part
                }
            } catch (e) {
                console.warn('Could not parse date:', date);
            }
        }
        
        // ✅ OPTIMIZED: Use new batch update endpoint (ONE request instead of multiple DELETE + POST)
        const response = await fetch(`${API_BASE_URL}/admin/transactions/batch-update`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                user_id: currentMemberId,
                old_transaction_ids: originalTxIds,
                new_transactions: transactions,
                meeting_date: isoDate
            })
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            console.error('Batch update error:', JSON.stringify(errorData, null, 2));
            console.error('Request payload:', JSON.stringify({
                user_id: currentMemberId,
                old_transaction_ids: originalTxIds,
                new_transactions: transactions,
                meeting_date: date
            }, null, 2));
            throw new Error(JSON.stringify(errorData.detail));
        }
        
        const result = await response.json();
        
        // Reload member details to show updated data
        await viewMemberCard(currentMemberId);
        alert(`✅ ${result.message}\n${result.deleted_count} old transactions deleted, ${result.created_count} new ones created`);
        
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


// ══════════════════════════════════════════════════════════════════════════════
// ADD OLD DATA (HISTORICAL) FEATURE
// ══════════════════════════════════════════════════════════════════════════════

let selectedHistoricalYear = null;

// ── Show Year Selection Modal ─────────────────────────────────────────────────

function showAddOldDataModal() {
    document.getElementById('yearSelectionModal').classList.add('active');
    document.getElementById('historicalYear').value = new Date().getFullYear() - 1; // Default to last year
}

function closeYearSelectionModal() {
    document.getElementById('yearSelectionModal').classList.remove('active');
}

// ── Load Historical Data Form ─────────────────────────────────────────────────

function loadHistoricalDataForm() {
    const yearInput = document.getElementById('historicalYear');
    const year = parseInt(yearInput.value);
    
    if (!year || year < 2000 || year > 2099) {
        alert('Please enter a valid year between 2000 and 2099');
        return;
    }
    
    selectedHistoricalYear = year;
    
    // Close year selection modal
    closeYearSelectionModal();
    
    // Update title
    document.getElementById('historicalDataTitle').textContent = `Fill Historical Data - Year ${year}`;
    
    // Generate 12-month form
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                    'July', 'August', 'September', 'October', 'November', 'December'];
    
    const tbody = document.getElementById('historicalDataBody');
    tbody.innerHTML = months.map((month, index) => `
        <tr>
            <td style="font-weight: 600; text-align: left; padding-left: 1rem; min-width: 180px;">
                <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                    <span style="font-size: 0.875rem;">${month} ${year}</span>
                    <input type="date" class="hist-date-input" data-month="${index}" 
                           value="${year}-${String(index + 1).padStart(2, '0')}-01"
                           style="width: 140px; padding: 0.375rem; border: 1px solid #cbd5e0; border-radius: 4px; font-size: 0.75rem;">
                </div>
            </td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="shares" data-type="credit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="shares" data-type="debit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="shares" data-type="balance" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="loans" data-type="credit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="loans" data-type="debit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="loans" data-type="balance" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="savings" data-type="credit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="savings" data-type="debit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="savings" data-type="balance" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="deposits" data-type="credit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="deposits" data-type="debit" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
            <td><input type="text" inputmode="decimal" class="hist-input number-input" data-month="${index}" data-module="deposits" data-type="balance" placeholder="0" style="width: 100px; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;"></td>
        </tr>
    `).join('');
    
    // Apply number formatting to all historical data inputs
    tbody.querySelectorAll('.number-input').forEach(input => setupNumberFormatting(input));
    
    // Show historical data modal
    document.getElementById('historicalDataModal').classList.add('active');
}

function closeHistoricalDataModal() {
    if (confirm('Close without saving? All entered data will be lost.')) {
        document.getElementById('historicalDataModal').classList.remove('active');
    }
}

// ── Save Historical Data ──────────────────────────────────────────────────────

async function saveHistoricalData() {
    try {
        showLoading();
        
        // Collect all data from inputs - build batch payload
        const inputs = document.querySelectorAll('.hist-input');
        const batchTransactions = []; // Array of {meeting_date, module, credit, debit, balance}
        
        // Group by month first
        const monthlyData = {};
        
        inputs.forEach(input => {
            const month = input.dataset.month;
            const module = input.dataset.module;
            const type = input.dataset.type;  // credit, debit, or balance
            const amount = parseFloat(getNumericValue(input.value)) || 0;
            
            // Collect all values including zeros for balance
            if (!monthlyData[month]) monthlyData[month] = {};
            if (!monthlyData[month][module]) monthlyData[month][module] = {};
            monthlyData[month][module][type] = amount;
        });
        
        // Convert to batch transaction format
        for (const [monthIndex, modules] of Object.entries(monthlyData)) {
            // Get the actual meeting date from the date input
            const dateInput = document.querySelector(`.hist-date-input[data-month="${monthIndex}"]`);
            const meetingDate = dateInput ? dateInput.value : null;
            
            if (!meetingDate) {
                console.warn(`No date provided for month ${monthIndex}, skipping...`);
                continue;
            }
            
            // For each module, create a transaction entry
            for (const [module, types] of Object.entries(modules)) {
                const hasCredit = types.credit > 0;
                const hasDebit = types.debit > 0;
                
                // Only add if there's actual data
                if (hasCredit || hasDebit) {
                    batchTransactions.push({
                        meeting_date: meetingDate,
                        module: module,
                        credit: types.credit || 0,
                        debit: types.debit || 0,
                        balance: types.balance || null
                    });
                }
            }
        }
        
        if (batchTransactions.length === 0) {
            alert('⚠️ No data to save. Please enter at least one transaction.');
            return;
        }
        
        console.log(`Saving ${batchTransactions.length} transactions in batch:`, batchTransactions);
        
        // ✅ OPTIMIZED: Single batch API call instead of multiple individual calls
        const response = await fetch(`${API_BASE_URL}/admin/members/historical-data/batch`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                user_id: currentMemberId,
                transactions: batchTransactions
            })
        });
        
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Batch import failed:', errorData);
            throw new Error(errorData.detail || 'Failed to save historical data');
        }
        
        const result = await response.json();
        
        alert(`✅ Historical data saved successfully!\n${result.transactions_created} transactions created.`);
        
        // Update current view year to the year we just saved
        currentViewYear = selectedHistoricalYear;
        document.getElementById('currentYearDisplay').textContent = currentViewYear;
        
        // Close modal and reload member data
        document.getElementById('historicalDataModal').classList.remove('active');
        await viewMemberCard(currentMemberId);
        
    } catch (error) {
        console.error('Error saving historical data:', error);
        alert('❌ Failed to save historical data: ' + error.message);
    } finally {
        hideLoading();
    }
}

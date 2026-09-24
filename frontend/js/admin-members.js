// ══════════════════════════════════════════════════════════════════════════════
// ADMIN MEMBERS PAGE - Transaction Card Management
// ══════════════════════════════════════════════════════════════════════════════

const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';`n`n// Remove trailing slash if present`nAPI_BASE_URL = API_BASE_URL.replace(/\/$/, '');
let currentMemberId = null;
let currentMemberData = null;
let allMembers = [];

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

// ── Load Members ──────────────────────────────────────────────────────────────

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
        
        if (!response.ok) throw new Error('Failed to load members');
        
        allMembers = await response.json();
        renderMembersTable(allMembers);
        
    } catch (error) {
        console.error('Error loading members:', error);
        alert('Failed to load members');
    } finally {
        hideLoading();
    }
}

function renderMembersTable(members) {
    const tbody = document.getElementById('membersTableBody');
    
    if (!members || members.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 2rem;">No members found</td></tr>';
        return;
    }
    
    tbody.innerHTML = members.map(member => `
        <tr>
            <td><strong>${member.member_id}</strong></td>
            <td>${member.full_name}</td>
            <td>${member.email}</td>
            <td>${member.society || 'Unassigned'}</td>
            <td>${formatCurrency(member.balances?.shares || 0)}</td>
            <td>${formatCurrency(member.balances?.loans || 0)}</td>
            <td>${formatCurrency(member.balances?.savings || 0)}</td>
            <td>${formatCurrency(member.balances?.deposits || 0)}</td>
            <td>
                <button class="btn-view" onclick="openMemberDetail(${member.id})">View Card</button>
            </td>
        </tr>
    `).join('');
}

// ── Search Members ────────────────────────────────────────────────────────────

document.getElementById('memberSearch').addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const filtered = allMembers.filter(m => 
        m.full_name.toLowerCase().includes(query) ||
        m.email.toLowerCase().includes(query) ||
        m.member_id.toLowerCase().includes(query) ||
        (m.society && m.society.toLowerCase().includes(query))
    );
    renderMembersTable(filtered);
});

// ── Open Member Transaction Card ──────────────────────────────────────────────

async function openMemberDetail(memberId) {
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
        
        console.log(`Transaction ${tx.id}: ${tx.module} ${tx.tx_type} ${tx.amount} - Date: ${dateKey}`);
        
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
            // For shares balance, we need the FINAL balance (from most recent transaction)
            // Will be set after sorting transactions by time
        } else if (tx.module === 'loans') {
            if (tx.tx_type === 'credit') sessionData.loans.credit += tx.amount;
            else sessionData.loans.debit += tx.amount;
            // Loans: Don't use balance_after, will calculate as Credit - Debit
        } else if (tx.module === 'savings') {
            if (tx.tx_type === 'credit') sessionData.savings.credit += tx.amount;
            else sessionData.savings.debit += tx.amount;
            // Savings: Don't use balance_after, will calculate as Credit - Debit
        } else if (tx.module === 'deposits') {
            if (tx.tx_type === 'credit') sessionData.deposits.credit += tx.amount;
            else sessionData.deposits.debit += tx.amount;
            // Deposits: Don't use balance_after, will calculate as Credit - Debit
        }
    });
    
    // For each grouped date, set shares balance from the MOST RECENT transaction
    Object.values(grouped).forEach(sessionData => {
        // Sort transactions by created_at to find the most recent
        const sortedTxs = sessionData.transactions.sort((a, b) => 
            new Date(b.created_at) - new Date(a.created_at)
        );
        
        // Find the most recent shares transaction to get final balance
        const latestSharesTx = sortedTxs.find(tx => tx.module === 'shares');
        if (latestSharesTx) {
            sessionData.shares.balance = latestSharesTx.balance_after;
        }
    });
    
    // Convert to array and sort by most recent first
    const groupedData = Object.values(grouped).sort((a, b) => {
        const dateA = new Date(a.transactions[0].created_at);
        const dateB = new Date(b.transactions[0].created_at);
        return dateB - dateA;
    });
    
    // Render rows
    const rows = groupedData.map((sessionData, index) => {
        const txIds = sessionData.transactions.map(t => t.id).join(',');
        
        console.log(`Row ${index + 1} (${sessionData.date}): Transaction IDs: ${txIds}`);
        console.log(`  - Transactions count: ${sessionData.transactions.length}`);
        
        // Calculate net balance for non-shares modules (Credit - Debit for that day only)
        const loansNet = sessionData.loans.credit - sessionData.loans.debit;
        const savingsNet = sessionData.savings.credit - sessionData.savings.debit;
        const depositsNet = sessionData.deposits.credit - sessionData.deposits.debit;
        
        return `
            <tr id="tx-row-${txIds}" data-tx-ids="${txIds}" data-date="${sessionData.date}">
                <td>${index + 1}</td>
                <td>${sessionData.date}<br><small style="color: var(--gray-500);">${sessionData.time}</small></td>
                <td class="credit-col" data-field="shares-credit">${sessionData.shares.credit > 0 ? formatCurrency(sessionData.shares.credit) : '-'}</td>
                <td class="debit-col" data-field="shares-debit">${sessionData.shares.debit > 0 ? formatCurrency(sessionData.shares.debit) : '-'}</td>
                <td class="balance-col" data-field="shares-balance">${sessionData.shares.balance > 0 ? formatCurrency(sessionData.shares.balance) : '-'}</td>
                <td class="credit-col" data-field="loans-credit">${sessionData.loans.credit > 0 ? formatCurrency(sessionData.loans.credit) : '-'}</td>
                <td class="debit-col" data-field="loans-debit">${sessionData.loans.debit > 0 ? formatCurrency(sessionData.loans.debit) : '-'}</td>
                <td class="balance-col" data-field="loans-balance">${loansNet !== 0 ? formatCurrency(Math.abs(loansNet)) : '-'}</td>
                <td class="credit-col" data-field="savings-credit">${sessionData.savings.credit > 0 ? formatCurrency(sessionData.savings.credit) : '-'}</td>
                <td class="debit-col" data-field="savings-debit">${sessionData.savings.debit > 0 ? formatCurrency(sessionData.savings.debit) : '-'}</td>
                <td class="balance-col" data-field="savings-balance">${savingsNet !== 0 ? formatCurrency(Math.abs(savingsNet)) : '-'}</td>
                <td class="credit-col" data-field="deposits-credit">${sessionData.deposits.credit > 0 ? formatCurrency(sessionData.deposits.credit) : '-'}</td>
                <td class="debit-col" data-field="deposits-debit">${sessionData.deposits.debit > 0 ? formatCurrency(sessionData.deposits.debit) : '-'}</td>
                <td class="balance-col" data-field="deposits-balance">${depositsNet !== 0 ? formatCurrency(Math.abs(depositsNet)) : '-'}</td>
                <td>
                    <button class="btn-edit-tx" onclick="enableRowEditing('${txIds}')" title="Edit this day's transactions">✏️</button>
                </td>
            </tr>
        `;
    }).join('');
    
    tbody.innerHTML = rows;
}

// ── Close Modal ───────────────────────────────────────────────────────────────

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
        <tr id="tx-row-${tempId}" data-tx-ids="${tempId}" data-date="${today}" class="editing new-row">
            <td>NEW</td>
            <td>${today}</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="shares-credit"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="shares-debit"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="loans-credit"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="loans-debit"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="savings-credit"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="savings-debit"></td>
            <td class="balance-col">-</td>
            <td class="credit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="deposits-credit"></td>
            <td class="debit-col"><input type="number" step="0.01" min="0" placeholder="0.00" value="0" data-field="deposits-debit"></td>
            <td class="balance-col">-</td>
            <td>
                <button class="btn-save-tx" onclick="saveNewMeetingDay('${tempId}')" title="Save">💾</button>
                <button class="btn-cancel-tx" onclick="cancelNewMeetingDay('${tempId}')" title="Cancel">✖️</button>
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
        
        await openMemberDetail(currentMemberId);
        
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

// ── Edit Row ──────────────────────────────────────────────────────────────────

function enableRowEditing(txIdsStr) {
    const row = document.getElementById(`tx-row-${txIdsStr}`);
    if (!row) return;
    
    row.classList.add('editing');
    
    // Store original transaction data for balance calculation
    const txIds = txIdsStr.split(',');
    row.setAttribute('data-editing-tx-ids', txIdsStr);
    
    const cells = row.querySelectorAll('td[data-field]');
    cells.forEach(cell => {
        const field = cell.getAttribute('data-field');
        const currentValue = cell.textContent.trim();
        const isBalanceField = field.includes('-balance');
        
        let numValue = '';
        if (currentValue !== '-') {
            numValue = currentValue.replace('₦', '').replace(/,/g, '');
        }
        
        if (isBalanceField) {
            // Balance fields show calculated value, readonly but updated by inputs
            cell.setAttribute('data-original-balance', numValue);
            cell.innerHTML = `<span class="calculated-balance" data-module="${field.split('-')[0]}">₦0.00</span>`;
        } else {
            cell.innerHTML = `<input type="number" class="editable-input" 
                value="${numValue}" 
                step="0.01" 
                min="0"
                data-field="${field}"
                oninput="updateBalancesLive()"
                placeholder="0.00">`;
        }
    });
    
    const actionCell = row.querySelector('td:last-child');
    actionCell.innerHTML = `
        <button class="btn-save-tx" onclick="saveRowEditing('${txIdsStr}')">💾</button>
        <button class="btn-cancel-tx" onclick="cancelRowEditing()">✖️</button>
    `;
    
    // Initial balance calculation
    updateBalancesLive();
}

function updateBalancesLive() {
    const editingRow = document.querySelector('tr.editing');
    if (!editingRow) return;
    
    const modules = ['shares', 'loans', 'savings', 'deposits'];
    
    modules.forEach(module => {
        const creditInput = editingRow.querySelector(`input[data-field="${module}-credit"]`);
        const debitInput = editingRow.querySelector(`input[data-field="${module}-debit"]`);
        const balanceSpan = editingRow.querySelector(`.calculated-balance[data-module="${module}"]`);
        
        if (creditInput && debitInput && balanceSpan) {
            const credit = parseFloat(creditInput.value) || 0;
            const debit = parseFloat(debitInput.value) || 0;
            
            let newBalance = 0;
            
            if (module === 'shares') {
                // SHARES: Cumulative balance (previousBalance + credit - debit)
                let previousBalance = 0;
                if (currentMemberData && currentMemberData.balances) {
                    previousBalance = currentMemberData.balances[module] || 0;
                }
                newBalance = previousBalance + credit - debit;
            } else {
                // LOANS, SAVINGS, DEPOSITS: Net for this day only (credit - debit)
                newBalance = credit - debit;
            }
            
            balanceSpan.textContent = formatCurrency(Math.abs(newBalance));
            balanceSpan.style.color = newBalance < 0 ? '#ef4444' : 'inherit';
        }
    });
}

function cancelRowEditing() {
    openMemberDetail(currentMemberId);
}

async function saveRowEditing(txIdsStr) {
    const row = document.getElementById(`tx-row-${txIdsStr}`);
    if (!row) {
        alert('Row not found');
        return;
    }
    
    const txIds = txIdsStr.split(',').map(id => parseInt(id));
    const originalDate = row.getAttribute('data-date'); // Get the original date for this row
    
    console.log('=== SAVE ROW EDITING ===');
    console.log('Transaction IDs to delete:', txIds);
    console.log('Original date:', originalDate);
    
    // Parse the original date to ISO format for backend
    // originalDate format: "16 Sept 2026"
    let originalDateISO = null;
    try {
        const dateParts = originalDate.split(' ');
        const day = dateParts[0];
        const monthStr = dateParts[1];
        const year = dateParts[2];
        
        const months = {
            'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
            'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
            'Sep': '09', 'Sept': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
        };
        
        const month = months[monthStr];
        if (month && day && year) {
            originalDateISO = `${year}-${month}-${day.padStart(2, '0')}T12:00:00Z`;
            console.log('Parsed ISO date:', originalDateISO);
        }
    } catch (err) {
        console.warn('Could not parse original date, will use current time:', err);
    }
    
    // Get NEW values from input fields
    const newValues = {
        shares: { credit: 0, debit: 0 },
        loans: { credit: 0, debit: 0 },
        savings: { credit: 0, debit: 0 },
        deposits: { credit: 0, debit: 0 }
    };
    
    const inputs = row.querySelectorAll('.editable-input');
    inputs.forEach(input => {
        const field = input.getAttribute('data-field');
        const value = parseFloat(input.value) || 0;
        
        if (field) {
            const [module, type] = field.split('-');
            if (newValues[module] && (type === 'credit' || type === 'debit')) {
                newValues[module][type] = value;
            }
        }
    });
    
    // Check if at least one transaction has data
    let hasAnyTransaction = false;
    for (const module in newValues) {
        if (newValues[module].credit > 0 || newValues[module].debit > 0) {
            hasAnyTransaction = true;
            break;
        }
    }
    
    if (!hasAnyTransaction) {
        alert('Please enter at least one transaction amount');
        return;
    }
    
    if (!confirm('Save changes to this transaction row?\n\nThis will update the transactions and recalculate balances.')) {
        return;
    }
    
    try {
        showLoading();
        
        console.log('Starting save process...');
        console.log('Transaction IDs to delete:', txIds);
        console.log('New values:', newValues);
        
        // Step 1: Delete ALL old transactions for this row
        for (const txId of txIds) {
            console.log(`Deleting transaction ${txId}...`);
            const deleteResponse = await fetch(`${API_BASE_URL}/admin/transactions/${txId}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
            });
            
            if (!deleteResponse.ok) {
                const errorData = await deleteResponse.json();
                console.error('Delete failed:', errorData);
                throw new Error(`Failed to delete transaction ${txId}: ${errorData.detail || 'Unknown error'}`);
            }
            
            const deleteResult = await deleteResponse.json();
            console.log(`Transaction ${txId} deleted. New balance:`, deleteResult.new_balance);
        }
        
        console.log('All old transactions deleted successfully');
        
        // Step 2: Create NEW transactions with edited values
        const createdTransactions = [];
        
        for (const [module, amounts] of Object.entries(newValues)) {
            // Create credit transaction if amount > 0
            if (amounts.credit > 0) {
                console.log(`Creating ${module} credit transaction: ₦${amounts.credit}`);
                
                const creditResponse = await fetch(`${API_BASE_URL}/admin/members/transaction`, {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        user_id: currentMemberId,
                        module: module,
                        tx_type: 'credit',
                        amount: amounts.credit,
                        description: `${module.charAt(0).toUpperCase() + module.slice(1)} credit - Updated by admin`,
                        created_at: originalDateISO  // Preserve original transaction date
                    })
                });
                
                if (!creditResponse.ok) {
                    const errorData = await creditResponse.json();
                    console.error('Credit creation failed:', errorData);
                    throw new Error(`Failed to create ${module} credit: ${errorData.detail || 'Unknown error'}`);
                }
                
                const creditResult = await creditResponse.json();
                console.log(`${module} credit created. New balance:`, creditResult.new_balance);
                createdTransactions.push(creditResult);
            }
            
            // Create debit transaction if amount > 0
            if (amounts.debit > 0) {
                console.log(`Creating ${module} debit transaction: ₦${amounts.debit}`);
                
                const debitResponse = await fetch(`${API_BASE_URL}/admin/members/transaction`, {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        user_id: currentMemberId,
                        module: module,
                        tx_type: 'debit',
                        amount: amounts.debit,
                        description: `${module.charAt(0).toUpperCase() + module.slice(1)} debit - Updated by admin`,
                        created_at: originalDateISO  // Preserve original transaction date
                    })
                });
                
                if (!debitResponse.ok) {
                    const errorData = await debitResponse.json();
                    console.error('Debit creation failed:', errorData);
                    throw new Error(`Failed to create ${module} debit: ${errorData.detail || 'Unknown error'}`);
                }
                
                const debitResult = await debitResponse.json();
                console.log(`${module} debit created. New balance:`, debitResult.new_balance);
                createdTransactions.push(debitResult);
            }
        }
        
        console.log('All new transactions created successfully:', createdTransactions);
        
        // Step 3: Reload the member detail to show updated card
        await openMemberDetail(currentMemberId);
        
        alert('✅ Changes saved successfully!');
        
    } catch (error) {
        console.error('Error saving transaction edits:', error);
        alert(`❌ Failed to save changes:\n\n${error.message}\n\nPlease try again or contact support.`);
        
        // Reload to show current state
        await openMemberDetail(currentMemberId);
    } finally {
        hideLoading();
    }
}

// ── Initialize ────────────────────────────────────────────────────────────────

if (checkAuth()) {
    loadAllMembers();
}

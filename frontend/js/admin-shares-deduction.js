// ══════════════════════════════════════════════════════════════════════════════
// ADMIN SHARES DEDUCTION PAGE - Monthly Shares Deduction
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

// ── Load Stats ────────────────────────────────────────────────────────────────

async function loadSharesDeductionStats() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/stats`, {
            headers: getAuthHeaders()
        });
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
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

// ── Preview Deduction ─────────────────────────────────────────────────────────

document.getElementById('previewBtn').addEventListener('click', async () => {
    const amount = parseFloat(document.getElementById('deductAmount').value);
    
    if (!amount || amount <= 0) {
        showDeductError('Please enter a valid amount first');
        return;
    }
    
    try {
        showLoading();
        
        // Get member count from stats
        const response = await fetch(`${API_BASE_URL}/admin/stats`, {
            headers: getAuthHeaders()
        });
        
        hideLoading();
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            showDeductError('Failed to load member stats');
            return;
        }
        
        const data = await response.json();
        const memberCount = data.total_members || 0;
        const totalDeduction = amount * memberCount;
        
        // Show preview
        document.getElementById('previewMemberCount').textContent = memberCount;
        document.getElementById('previewAmount').textContent = `₦${amount.toLocaleString()}`;
        document.getElementById('previewTotal').textContent = `₦${totalDeduction.toLocaleString()}`;
        document.getElementById('deductionPreview').classList.add('active');
        
        hideDeductError();
        
    } catch (error) {
        hideLoading();
        console.error('Error loading preview:', error);
        showDeductError('Failed to load preview');
    }
});

// ── Process Deduction ─────────────────────────────────────────────────────────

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
                description: description || `Shares deduction - ${meetingDate}`,
                meeting_date: meetingDate,
                user_ids: []  // Empty = all members
            })
        });
        
        hideLoading();
        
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
        document.getElementById('deductionPreview').classList.remove('active');
        
        // Reload stats
        await loadSharesDeductionStats();
        
    } catch (error) {
        hideLoading();
        console.error('Error processing shares deduction:', error);
        showDeductError(error.message || 'Failed to process deduction');
    }
});

// ── Display Results ───────────────────────────────────────────────────────────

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
                <strong>Successful:</strong> <span style="color: #10b981; font-weight: 700;">${data.successful}</span>
            </div>
            <div>
                <strong>Skipped:</strong> <span style="color: #f59e0b; font-weight: 700;">${data.skipped}</span>
            </div>
            <div>
                <strong>Failed:</strong> <span style="color: #ef4444; font-weight: 700;">${data.failed}</span>
            </div>
            <div>
                <strong>Total Deducted:</strong> <span style="color: var(--blue-primary); font-weight: 700;">₦${data.total_deducted.toLocaleString()}</span>
            </div>
        </div>
    `;
    
    if (data.skipped > 0 && data.skipped_members) {
        html += `
            <div style="background: #fef3c7; padding: 1rem; border-radius: 6px; margin-top: 1rem; border-left: 4px solid #f59e0b;">
                <strong style="color: #d97706;">⚠️ Skipped Members (Already Paid):</strong>
                <ul style="margin-top: 0.5rem; margin-left: 1.5rem; margin-bottom: 0;">
                    ${data.skipped_members.map(m => `<li>${m.name} (${m.member_id}): ${m.reason}</li>`).join('')}
                </ul>
            </div>
        `;
    }
    
    if (data.failed > 0 && data.failed_members) {
        html += `
            <div style="background: #fee2e2; padding: 1rem; border-radius: 6px; margin-top: 1rem; border-left: 4px solid #dc2626;">
                <strong style="color: #dc2626;">❌ Failed Members:</strong>
                <ul style="margin-top: 0.5rem; margin-left: 1.5rem; margin-bottom: 0;">
                    ${data.failed_members.map(m => `<li>${m.name} (${m.member_id}): ${m.reason}</li>`).join('')}
                </ul>
            </div>
        `;
    }
    
    html += `
        <button onclick="document.getElementById('deductionResults').classList.remove('active')" 
                style="background: var(--blue-primary); color: white; border: none; padding: 0.875rem 1.5rem; 
                       border-radius: 8px; font-weight: 600; cursor: pointer; margin-top: 1.5rem; width: 100%;">
            ✓ Done
        </button>
    `;
    
    contentDiv.innerHTML = html;
    resultsDiv.classList.add('active');
    
    // Scroll to results
    resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Error Handling ────────────────────────────────────────────────────────────

function showDeductError(message) {
    const errorDiv = document.getElementById('deductError');
    errorDiv.textContent = message;
    errorDiv.classList.add('active');
}

function hideDeductError() {
    const errorDiv = document.getElementById('deductError');
    errorDiv.classList.remove('active');
}

// ── Initialize ────────────────────────────────────────────────────────────────

if (checkAuth()) {
    loadSharesDeductionStats();
    
    // Set default meeting date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('meetingDate').value = today;
}

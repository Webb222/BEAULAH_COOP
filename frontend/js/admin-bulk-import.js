// ══════════════════════════════════════════════════════════════════════════════
// ADMIN BULK IMPORT PAGE - CSV Upload for Historical Transactions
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
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`
    };
}

// ── Loading State ─────────────────────────────────────────────────────────────

function showLoading() {
    document.getElementById('loadingOverlay').classList.add('active');
}

function hideLoading() {
    document.getElementById('loadingOverlay').classList.remove('active');
}

// ── Download Template ─────────────────────────────────────────────────────────

function downloadTemplate() {
    window.open(`${API_BASE_URL}/admin/bulk-import/template`, '_blank');
}

// ── File Selection ────────────────────────────────────────────────────────────

function handleFileSelect(event) {
    const file = event.target.files[0];
    
    if (!file) {
        return;
    }
    
    if (!file.name.endsWith('.csv')) {
        alert('Please select a valid CSV file');
        event.target.value = '';
        return;
    }
    
    // Show file info
    const fileInfo = document.getElementById('fileInfo');
    const fileName = document.getElementById('fileName');
    const uploadBtn = document.getElementById('uploadBtn');
    
    fileName.innerHTML = `
        <strong>${file.name}</strong><br>
        <small style="color: var(--gray-600);">Size: ${(file.size / 1024).toFixed(2)} KB</small>
    `;
    
    fileInfo.classList.add('active');
    uploadBtn.disabled = false;
}

// ── Drag & Drop Support ───────────────────────────────────────────────────────

const uploadZone = document.querySelector('.upload-zone');

uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('drag-over');
});

uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('drag-over');
});

uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    
    const file = e.dataTransfer.files[0];
    
    if (file && file.name.endsWith('.csv')) {
        const fileInput = document.getElementById('csvFileInput');
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;
        
        handleFileSelect({ target: fileInput });
    } else {
        alert('Please drop a valid CSV file');
    }
});

// ── Upload CSV ────────────────────────────────────────────────────────────────

async function uploadCSV() {
    const fileInput = document.getElementById('csvFileInput');
    const resultsDiv = document.getElementById('importResults');
    
    if (!fileInput.files || fileInput.files.length === 0) {
        alert('Please select a CSV file first');
        return;
    }
    
    const file = fileInput.files[0];
    
    if (!file.name.endsWith('.csv')) {
        alert('Please select a valid CSV file');
        return;
    }
    
    // Confirm before upload
    if (!confirm(`Are you sure you want to import transactions from "${file.name}"?\n\nThis will add historical transactions to the database.`)) {
        return;
    }
    
    try {
        showLoading();
        
        const formData = new FormData();
        formData.append('file', file);
        
        const response = await fetch(`${API_BASE_URL}/admin/bulk-import/transactions`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: formData
        });
        
        hideLoading();
        
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = '/pages/admin-login.html';
            return;
        }
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Import failed');
        }
        
        const result = await response.json();
        
        // Display results
        resultsDiv.style.display = 'block';
        resultsDiv.innerHTML = `
            <div style="background: white; padding: 2rem; border-radius: 12px; border: 2px solid #10b981;">
                <h3 style="color: #10b981; margin-bottom: 1rem;">✅ Import Successful!</h3>
                
                <div style="background: rgba(16, 185, 129, 0.1); padding: 1.5rem; border-radius: 8px; margin-bottom: 1rem;">
                    <h4 style="margin-bottom: 0.75rem;">📊 Summary</h4>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">
                        <div>
                            <div style="font-size: 0.875rem; color: var(--gray-600);">Total Rows</div>
                            <div style="font-size: 1.5rem; font-weight: 700; color: var(--blue-primary);">${result.summary.total_rows}</div>
                        </div>
                        <div>
                            <div style="font-size: 0.875rem; color: var(--gray-600);">Imported</div>
                            <div style="font-size: 1.5rem; font-weight: 700; color: #10b981;">${result.summary.imported}</div>
                        </div>
                        <div>
                            <div style="font-size: 0.875rem; color: var(--gray-600);">Skipped</div>
                            <div style="font-size: 1.5rem; font-weight: 700; color: #f59e0b;">${result.summary.skipped}</div>
                        </div>
                        <div>
                            <div style="font-size: 0.875rem; color: var(--gray-600);">Failed</div>
                            <div style="font-size: 1.5rem; font-weight: 700; color: #ef4444;">${result.summary.failed}</div>
                        </div>
                    </div>
                </div>
                
                ${result.summary.date_range ? `
                    <div style="background: rgba(37, 99, 235, 0.1); padding: 1rem; border-radius: 8px; margin-bottom: 1rem;">
                        <strong>📅 Date Range:</strong> ${result.summary.date_range.earliest} to ${result.summary.date_range.latest}
                    </div>
                ` : ''}
                
                ${result.summary.loans_disbursed > 0 ? `
                    <div style="background: rgba(245, 158, 11, 0.1); padding: 1rem; border-radius: 8px; margin-bottom: 1rem;">
                        <strong>💳 Loans Disbursed:</strong> ${result.summary.loans_disbursed}
                    </div>
                ` : ''}
                
                ${result.summary.loan_payments > 0 ? `
                    <div style="background: rgba(16, 185, 129, 0.1); padding: 1rem; border-radius: 8px; margin-bottom: 1rem;">
                        <strong>💰 Loan Payments:</strong> ${result.summary.loan_payments}
                    </div>
                ` : ''}
                
                ${result.failed && result.failed.length > 0 ? `
                    <details style="margin-top: 1rem;">
                        <summary style="cursor: pointer; font-weight: 600; color: #ef4444; padding: 0.5rem; background: rgba(239, 68, 68, 0.1); border-radius: 6px;">
                            ⚠️ View Failed Rows (${result.failed.length})
                        </summary>
                        <div style="margin-top: 1rem; max-height: 300px; overflow-y: auto;">
                            ${result.failed.map(f => `
                                <div style="padding: 0.75rem; background: rgba(239, 68, 68, 0.05); border-left: 3px solid #ef4444; margin-bottom: 0.5rem; font-size: 0.875rem;">
                                    <strong>Row ${f.row}:</strong> ${f.member_id} (${f.date})<br>
                                    <span style="color: #ef4444;">Reason: ${f.reason}</span>
                                </div>
                            `).join('')}
                        </div>
                    </details>
                ` : ''}
                
                ${result.skipped && result.skipped.length > 0 ? `
                    <details style="margin-top: 1rem;">
                        <summary style="cursor: pointer; font-weight: 600; color: #f59e0b; padding: 0.5rem; background: rgba(245, 158, 11, 0.1); border-radius: 6px;">
                            ℹ️ View Skipped Rows (${result.skipped.length})
                        </summary>
                        <div style="margin-top: 1rem; max-height: 300px; overflow-y: auto;">
                            ${result.skipped.map(s => `
                                <div style="padding: 0.75rem; background: rgba(245, 158, 11, 0.05); border-left: 3px solid #f59e0b; margin-bottom: 0.5rem; font-size: 0.875rem;">
                                    <strong>Row ${s.row}:</strong> ${s.member_id} (${s.date})<br>
                                    <span style="color: #f59e0b;">Reason: ${s.reason}</span>
                                </div>
                            `).join('')}
                        </div>
                    </details>
                ` : ''}
                
                <button onclick="location.reload()" class="btn-primary" style="margin-top: 1.5rem; width: 100%;">
                    🔄 Import Another File
                </button>
            </div>
        `;
        
        // Clear file input
        fileInput.value = '';
        document.getElementById('fileInfo').classList.remove('active');
        document.getElementById('uploadBtn').disabled = true;
        
    } catch (error) {
        hideLoading();
        resultsDiv.style.display = 'block';
        resultsDiv.innerHTML = `
            <div style="background: white; padding: 2rem; border-radius: 12px; border: 2px solid #ef4444;">
                <h3 style="color: #ef4444; margin-bottom: 1rem;">❌ Import Failed</h3>
                <p style="color: var(--gray-700); margin-bottom: 1rem;">${error.message}</p>
                <button onclick="location.reload()" class="btn-primary" style="width: 100%;">
                    🔄 Try Again
                </button>
            </div>
        `;
    }
}

// ── Initialize ────────────────────────────────────────────────────────────────

if (!checkAuth()) {
    // Redirect handled in checkAuth()
}

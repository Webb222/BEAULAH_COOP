// ============================
// Configuration - Use global config from config.js
// ============================
// API_BASE_URL is loaded from config.js (global variable)

// ============================
// Utility Functions
// ============================
function getAuthToken() {
    return localStorage.getItem('access_token');
}

function clearAuthToken() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_data');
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

function showError(elementId, message) {
    const errorElement = document.getElementById(elementId);
    if (errorElement) {
        errorElement.textContent = message;
        errorElement.classList.add('show');
    }
}

function hideError(elementId) {
    const errorElement = document.getElementById(elementId);
    if (errorElement) {
        errorElement.classList.remove('show');
    }
}

function getInitials(name) {
    return name
        .split(' ')
        .map(word => word[0])
        .join('')
        .toUpperCase()
        .substring(0, 2);
}

// ============================
// API Functions
// ============================
async function fetchUserProfile() {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (response.status === 401) {
        clearAuthToken();
        redirectToLogin();
        return null;
    }

    if (!response.ok) throw new Error('Failed to fetch profile');
    return await response.json();
}

async function changePassword(data) {
    const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'PUT',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to change password');
    }

    return await response.json();
}

async function fetchDVAAccount() {
    const response = await fetch(`${API_BASE_URL}/auth/profile/dva`, {
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (!response.ok) throw new Error('Failed to fetch DVA account');
    return await response.json();
}

async function activateDVAAccount() {
    const response = await fetch(`${API_BASE_URL}/auth/profile/dva/activate`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getAuthToken()}`
        }
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to activate DVA');
    }

    return await response.json();
}

// ============================
// UI Update Functions
// ============================
function displayUserProfile(user) {
    // Sidebar removed - skip sidebar updates
    
    // Update profile header
    const initials = getInitials(user.full_name);
    document.getElementById('profileAvatar').textContent = initials;
    document.getElementById('profileFullName').textContent = user.full_name;
    document.getElementById('profileEmail').textContent = user.email;
    document.getElementById('profileMemberId').textContent = user.member_id;
    document.getElementById('profileSocietyHeader').textContent = user.society || 'Unassigned';
    
    // Update member since date (format: Jan 2024)
    if (user.created_at) {
        const joinDate = new Date(user.created_at);
        const formattedDate = joinDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const memberSinceElement = document.getElementById('memberSince');
        if (memberSinceElement) {
            memberSinceElement.textContent = formattedDate;
        }
    }
    
    // Update form fields
    document.getElementById('fullName').value = user.full_name;
    document.getElementById('email').value = user.email;
    document.getElementById('memberIdDisplay').value = user.member_id;
    document.getElementById('societyDisplay').value = user.society || 'Unassigned';
    
    // Sidebar removed - skip avatar update
    
    // Save to localStorage
    localStorage.setItem('user_data', JSON.stringify(user));
}

function displayDVAAccount(dvaData) {
    const loadingSection = document.getElementById('dvaLoadingSection');
    const activateSection = document.getElementById('dvaActivateSection');
    const detailsSection = document.getElementById('dvaAccountDetails');
    
    // Hide loading
    if (loadingSection) loadingSection.style.display = 'none';
    
    if (dvaData.status === 'active' && dvaData.account) {
        // Show account details
        document.getElementById('dvaAccountNumber').textContent = dvaData.account.account_number;
        document.getElementById('dvaBankName').textContent = dvaData.account.bank_name;
        document.getElementById('dvaAccountName').textContent = dvaData.account.account_name;
        document.getElementById('dvaSubtitle').textContent = 'Active • Ready to receive transfers';
        
        if (activateSection) activateSection.style.display = 'none';
        if (detailsSection) detailsSection.style.display = 'block';
    } else {
        // Show activate button
        if (detailsSection) detailsSection.style.display = 'none';
        if (activateSection) activateSection.style.display = 'block';
        document.getElementById('dvaSubtitle').textContent = 'Not activated yet';
    }
}

function copyToClipboard(text, label = 'Text') {
    navigator.clipboard.writeText(text).then(() => {
        showTemporaryMessage(`${label} copied!`);
    }).catch(() => {
        alert(`${label}: ${text}`);
    });
}

function showTemporaryMessage(message, duration = 3000) {
    const msgDiv = document.createElement('div');
    msgDiv.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 15px 25px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 10000;
        font-size: 14px;
    `;
    msgDiv.textContent = message;
    document.body.appendChild(msgDiv);
    
    setTimeout(() => {
        msgDiv.style.opacity = '0';
        msgDiv.style.transition = 'opacity 0.3s';
        setTimeout(() => msgDiv.remove(), 300);
    }, duration);
}

// Make globally available
window.copyToClipboard = copyToClipboard;

// ============================
// Event Handlers
// ============================
async function activateDVA() {
    const btnText = document.getElementById('activateBtnText');
    const btnSpinner = document.getElementById('activateBtnSpinner');
    
    btnText.style.display = 'none';
    btnSpinner.style.display = 'inline-flex';
    
    try {
        const result = await activateDVAAccount();
        
        if (result.status === 'activated' || result.status === 'already_active') {
            displayDVAAccount(result);
            showTemporaryMessage('✅ Bank transfer activated!', 5000);
        }
    } catch (error) {
        alert(error.message);
    } finally {
        btnText.style.display = 'inline';
        btnSpinner.style.display = 'none';
    }
}

// Make globally available
window.activateDVA = activateDVA;

function handleChangePassword(event) {
    event.preventDefault();
    hideError('passwordError');

    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (!currentPassword || !newPassword || !confirmPassword) {
        showError('passwordError', 'Please fill in all fields');
        return;
    }

    if (newPassword.length < 6) {
        showError('passwordError', 'New password must be at least 6 characters');
        return;
    }

    if (newPassword !== confirmPassword) {
        showError('passwordError', 'New passwords do not match');
        return;
    }

    showLoading();

    changePassword({
        current_password: currentPassword,
        new_password: newPassword
    })
        .then(() => {
            // Reset form
            document.getElementById('changePasswordForm').reset();
            hideError('passwordError');
            // Success - form cleared, no alert needed
        })
        .catch(error => {
            showError('passwordError', error.message);
        })
        .finally(() => {
            hideLoading();
        });
}

// ============================
// Initialization
// ============================
async function init() {
    if (!getAuthToken()) {
        redirectToLogin();
        return;
    }

    // Setup form handlers
    const changePasswordForm = document.getElementById('changePasswordForm');
    const logoutBtn = document.getElementById('logoutBtn');

    if (changePasswordForm) changePasswordForm.addEventListener('submit', handleChangePassword);
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to logout?')) {
                clearAuthToken();
                redirectToLogin();
            }
        });
    }

    // Update current date
    const dateElement = document.getElementById('currentDate');
    if (dateElement) {
        const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
        dateElement.textContent = new Date().toLocaleDateString('en-US', options);
    }

    // Load user profile
    showLoading();
    try {
        const user = await fetchUserProfile();
        if (user) {
            displayUserProfile(user);
        }
        
        // Load DVA account info
        try {
            const dvaData = await fetchDVAAccount();
            displayDVAAccount(dvaData);
        } catch (error) {
            console.error('Error loading DVA:', error);
            // Hide loading, show activate button as fallback
            const loadingSection = document.getElementById('dvaLoadingSection');
            const activateSection = document.getElementById('dvaActivateSection');
            if (loadingSection) loadingSection.style.display = 'none';
            if (activateSection) activateSection.style.display = 'block';
        }
    } catch (error) {
        console.error('Error loading profile:', error);
        showError('profileError', 'Failed to load profile data');
    } finally {
        hideLoading();
    }
}

// ============================
// Entry Point
// ============================
document.addEventListener('DOMContentLoaded', init);

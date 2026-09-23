// ============================
// Configuration
// ============================
const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';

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

// ============================
// UI Update Functions
// ============================
function displayUserProfile(user) {
    // Update sidebar
    document.getElementById('sidebarUserName').textContent = user.full_name;
    document.getElementById('sidebarMemberId').textContent = `ID: ${user.member_id}`;
    
    // Update profile header
    const initials = getInitials(user.full_name);
    document.getElementById('profileAvatar').textContent = initials;
    document.getElementById('profileFullName').textContent = user.full_name;
    document.getElementById('profileEmail').textContent = user.email;
    document.getElementById('profileMemberId').textContent = user.member_id;
    document.getElementById('profileSocietyHeader').textContent = user.society || 'Unassigned';
    
    // Update form fields
    document.getElementById('fullName').value = user.full_name;
    document.getElementById('email').value = user.email;
    document.getElementById('memberIdDisplay').value = user.member_id;
    document.getElementById('societyDisplay').value = user.society || 'Unassigned';
    
    // Update avatar in sidebar
    const sidebarAvatar = document.querySelector('.user-avatar');
    if (sidebarAvatar) {
        sidebarAvatar.textContent = initials;
    }
    
    // Save to localStorage
    localStorage.setItem('user_data', JSON.stringify(user));
}

// ============================
// Event Handlers
// ============================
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
    setupMobileMenu();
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
    } catch (error) {
        console.error('Error loading profile:', error);
        showError('profileError', 'Failed to load profile data');
    } finally {
        hideLoading();
    }
}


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

// ============================
// Entry Point
// ============================
document.addEventListener('DOMContentLoaded', init);

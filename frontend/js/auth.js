// ============================
// Configuration  
// ============================
const API_BASE_URL =
    window.location.hostname === 'localhost' && window.location.protocol === 'https:'
        ? 'https://web-production-e6c917c1.up.railway.app/api'  // Android app
        : window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://127.0.0.1:8000/api'  // Web development
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`  // Railway production
        : window.location.origin + '/api';  // Other

console.log('🔧 API_BASE_URL:', API_BASE_URL);
console.log('🌐 Protocol:', window.location.protocol);
console.log('🏠 Hostname:', window.location.hostname);

// ============================
// Utility Functions
// ============================
function getAuthToken() {
    return localStorage.getItem('access_token');
}

function setAuthToken(token) {
    localStorage.setItem('access_token', token);
}

function clearAuthToken() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_data');
}

function isAuthenticated() {
    return !!getAuthToken();
}

function showError(message) {
    const errorElement = document.getElementById('formError');
    if (errorElement) {
        errorElement.textContent = message;
        errorElement.classList.add('show');
    }
}

function hideError() {
    const errorElement = document.getElementById('formError');
    if (errorElement) {
        errorElement.classList.remove('show');
    }
}

function setButtonLoading(loading) {
    const btn = document.getElementById('loginBtn');
    const btnText = document.getElementById('btnText');
    const btnSpinner = document.getElementById('btnSpinner');
    
    if (loading) {
        btn.disabled = true;
        btnText.style.display = 'none';
        btnSpinner.style.display = 'inline-block';
    } else {
        btn.disabled = false;
        btnText.style.display = 'inline';
        btnSpinner.style.display = 'none';
    }
}

// ============================
// API Functions
// ============================
async function loginUser(email, password) {
    try {
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || 'Login failed');
        }

        return data;

    } catch (error) {
        throw error;
    }
}

// ============================
// Event Handlers
// ============================
async function handleLogin(event) {
    event.preventDefault();
    hideError();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!email || !password) {
        showError('Please fill in all fields');
        return;
    }

    try {
        setButtonLoading(true);

        const data = await loginUser(email, password);

        // Store token and user data
        setAuthToken(data.access_token);
        localStorage.setItem('user_data', JSON.stringify(data.user));

        // Redirect to dashboard
        window.location.href = '/dashboard';

    } catch (error) {
        console.error('Login error:', error);
        showError(error.message || 'Invalid email or password');
    } finally {
        setButtonLoading(false);
    }
}

// ============================
// Initialization
// ============================
function initLoginPage() {
    // Redirect if already authenticated
    if (isAuthenticated()) {
        window.location.href = '/dashboard';
        return;
    }

    // Setup form listener
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
}

// ============================
// Entry Point
// ============================
document.addEventListener('DOMContentLoaded', initLoginPage);

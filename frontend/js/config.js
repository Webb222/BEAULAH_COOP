// API Configuration
// Detects Android (Capacitor) vs Web environment
const API_BASE_URL =
    (window.location.hostname === 'localhost' && window.location.protocol === 'https:')
        ? 'https://web-production-e6c917c1.up.railway.app/api'  // Android app (Capacitor)
        : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? 'http://127.0.0.1:5000/api'  // Web localhost dev
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`  // Railway production
        : window.location.origin + '/api';  // Fallback

const PAYSTACK_PUBLIC_KEY = 'pk_test_f37e3630454917f07f93f6210db852e26de1e484';

// Export for use in other scripts
window.API_BASE_URL = API_BASE_URL;
window.PAYSTACK_PUBLIC_KEY = PAYSTACK_PUBLIC_KEY;

console.log('🔧 Config loaded - API_BASE_URL:', API_BASE_URL);

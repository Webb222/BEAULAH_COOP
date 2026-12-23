// API Configuration
// Detects Android (Capacitor) vs Web environment
const isCapacitor = window.location.protocol === 'capacitor:' || 
                    (window.location.protocol === 'https:' && window.location.hostname === 'localhost');

const API_BASE_URL = isCapacitor
    ? 'https://web-production-e6c917c1.up.railway.app/api'  // Android app (Capacitor) - use Railway
    : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://127.0.0.1:5000/api'  // Web localhost dev
    : window.location.hostname.includes('railway.app')
    ? `https://${window.location.hostname}/api`  // Railway production
    : window.location.origin + '/api';  // Fallback

const PAYSTACK_PUBLIC_KEY = 'pk_live_b9895c8a6bb330690f2bb2670a8df8718c6a6317';

// Export for use in other scripts
window.API_BASE_URL = API_BASE_URL;
window.PAYSTACK_PUBLIC_KEY = PAYSTACK_PUBLIC_KEY;

console.log('🔧 Config loaded');
console.log('   - Is Capacitor:', isCapacitor);
console.log('   - Protocol:', window.location.protocol);
console.log('   - Hostname:', window.location.hostname);
console.log('   - API_BASE_URL:', API_BASE_URL);

// API Configuration
// Detects Android (Capacitor) vs Web environment
const isCapacitor = window.Capacitor !== undefined || 
                    window.location.protocol === 'capacitor:' || 
                    (window.location.protocol === 'https:' && window.location.hostname === 'localhost');

// IMPORTANT: Declare as var (not const) so it's globally accessible from other scripts
var API_BASE_URL = isCapacitor
    ? 'https://web-production-963eceac.up.railway.app/api'  // Android app (Capacitor) - use Railway
    : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://127.0.0.1:5000/api'  // Web localhost dev
    : window.location.hostname.includes('railway.app')
    ? `https://${window.location.hostname}/api`  // Railway production
    : window.location.origin + '/api';  // Fallback

var PAYSTACK_PUBLIC_KEY = 'pk_live_b9895c8a6bb330690f2bb2670a8df8718c6a6317';

// Also export to window object for maximum compatibility
window.API_BASE_URL = API_BASE_URL;
window.PAYSTACK_PUBLIC_KEY = PAYSTACK_PUBLIC_KEY;

console.log('🔧 Config loaded');
console.log('   - window.Capacitor:', window.Capacitor);
console.log('   - Is Capacitor:', isCapacitor);
console.log('   - Protocol:', window.location.protocol);
console.log('   - Hostname:', window.location.hostname);
console.log('   - API_BASE_URL:', API_BASE_URL);
console.log('   - PAYSTACK_PUBLIC_KEY:', PAYSTACK_PUBLIC_KEY);

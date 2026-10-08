// API Configuration
// Change this to your ngrok URL when using ngrok
// API Configuration
const API_BASE_URL =
    window.location.protocol === 'capacitor:'
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://127.0.0.1:8000/api'
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`
        : window.location.origin + '/api';

const PAYSTACK_PUBLIC_KEY = 'pk_test_f37e3630454917f07f93f6210db852e26de1e484';

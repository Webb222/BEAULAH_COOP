// API Configuration
// Change this to your ngrok URL when using ngrok
// API Configuration
const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';`n`n// Remove trailing slash if present`nAPI_BASE_URL = API_BASE_URL.replace(/\/$/, '');

const PAYSTACK_PUBLIC_KEY = 'pk_test_f37e3630454917f07f93f6210db852e26de1e484';

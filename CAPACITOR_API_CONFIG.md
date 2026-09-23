# Capacitor Mobile App API Configuration

## Overview
All JavaScript files have been updated to support **Capacitor mobile app deployment** and **HTTPS localhost** (ngrok/tunneling). The app automatically detects the environment and uses the appropriate API endpoint.

## What Changed

### API Base URL Logic
```javascript
const API_BASE_URL =
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
     window.location.hostname === 'localhost')
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.origin + '/api';
```

### How It Works

| Scenario | Protocol | Hostname | API Used |
|----------|----------|----------|----------|
| **Local HTTP** | `http:` | `localhost` or `127.0.0.1` | `http://localhost:8000/api` |
| **HTTPS Localhost** | `https:` | `localhost` | `https://beaulahcoop-production.up.railway.app/api` ✅ |
| **ngrok/Tunnel** | `https:` | `*.ngrok.io` | Uses tunnel URL + `/api` |
| **Production Web** | `https:` | `beaulahcoop-production.up.railway.app` | `https://beaulahcoop-production.up.railway.app/api` |
| **Capacitor Mobile** | `capacitor:` | N/A | `https://beaulahcoop-production.up.railway.app/api` ✅ |

## Use Cases

### 1. Regular Local Development (HTTP)
```bash
cd backend
python -m uvicorn main:app --reload --port 8000

# Access at: http://localhost:8000
# API calls: http://localhost:8000/api ✅
```

### 2. HTTPS Localhost (Testing SSL/Mobile Features)
```bash
# Using a local SSL certificate or proxy
# Access at: https://localhost:8000

# API calls: https://beaulahcoop-production.up.railway.app/api ✅
# (Uses production API because HTTPS + localhost detected)
```

### 3. ngrok Tunneling (External Access)
```bash
ngrok http 8000

# Access at: https://abc123.ngrok.io
# API calls: https://abc123.ngrok.io/api ✅
# (Uses tunnel's own backend)
```

### 4. Production Web
```
# Access at: https://beaulahcoop-production.up.railway.app
# API calls: https://beaulahcoop-production.up.railway.app/api ✅
```

### 5. Capacitor Mobile App
```bash
npx cap sync
npx cap open android  # or ios

# API calls: https://beaulahcoop-production.up.railway.app/api ✅
# (Always uses production API)
```

## Updated Files (15 total)

### User-Facing Pages
1. ✅ `frontend/js/config.js` - Main configuration
2. ✅ `frontend/js/auth.js` - Login/Register
3. ✅ `frontend/js/dashboard.js` - Dashboard
4. ✅ `frontend/js/deposits.js` - Deposits module
5. ✅ `frontend/js/loans.js` - Loans module
6. ✅ `frontend/js/profile.js` - User profile
7. ✅ `frontend/js/savings.js` - Savings module
8. ✅ `frontend/js/shares.js` - Chair Money (Shares) module

### Admin Pages
9. ✅ `frontend/js/admin.js` - Admin overview
10. ✅ `frontend/js/admin-bulk-import.js` - CSV bulk import
11. ✅ `frontend/js/admin-dashboard.js` - Admin dashboard
12. ✅ `frontend/js/admin-members.js` - Transaction cards
13. ✅ `frontend/js/admin-requests.js` - Loan/withdrawal requests
14. ✅ `frontend/js/admin-shares-deduction.js` - Shares deduction
15. ✅ `frontend/js/admin-transactions.js` - All transactions

## Testing

### Web Browser (Development)
```bash
# Start local server
cd backend
python -m uvicorn main:app --reload --port 8000

# Access at: http://localhost:8000
# API calls will use: http://localhost:8000/api
```

### Web Browser (Production)
```
# Access at: https://beaulahcoop-production.up.railway.app
# API calls will use: https://beaulahcoop-production.up.railway.app/api
```

### Capacitor Mobile App
```bash
# Build for mobile
npx cap sync

# API calls will ALWAYS use: https://beaulahcoop-production.up.railway.app/api
```

## Benefits

1. **No manual configuration needed** - App auto-detects environment
2. **Single codebase** - Same code works for web and mobile
3. **Easy local testing** - Developers can test locally without changing config
4. **Production ready** - Mobile app automatically uses production API

## Paystack Integration

The Paystack public key is also configured in relevant files:
```javascript
const PAYSTACK_PUBLIC_KEY = 'pk_test_f37e3630454917f07f93f6210db852e26de1e484';
```

Used in:
- `deposits.js`
- `loans.js`
- `savings.js`
- `shares.js`

## Next Steps for Mobile Deployment

1. **Install Capacitor**:
   ```bash
   npm install @capacitor/core @capacitor/cli
   npm install @capacitor/android @capacitor/ios
   ```

2. **Initialize Capacitor**:
   ```bash
   npx cap init
   ```

3. **Add platforms**:
   ```bash
   npx cap add android
   npx cap add ios
   ```

4. **Build and sync**:
   ```bash
   # Build frontend
   # No build step needed - using vanilla HTML/CSS/JS
   
   # Sync with mobile projects
   npx cap sync
   ```

5. **Open in native IDE**:
   ```bash
   # Android Studio
   npx cap open android
   
   # Xcode
   npx cap open ios
   ```

## Important Notes

- ⚠️ The production API URL is hardcoded: `https://beaulahcoop-production.up.railway.app`
- ⚠️ If you change your production domain, update this URL in all 15 files
- ✅ Local development continues to work without any changes
- ✅ Web deployment continues to work without any changes

## Verification

To verify the configuration is working:
```javascript
// Open browser console and type:
console.log('API Base URL:', API_BASE_URL);

// Should show:
// - Local: "http://localhost:8000/api"
// - Production web: "https://beaulahcoop-production.up.railway.app/api"
// - Capacitor mobile: "https://beaulahcoop-production.up.railway.app/api"
```

---

**Date Updated**: 2026-09-20  
**Status**: ✅ Ready for Capacitor deployment

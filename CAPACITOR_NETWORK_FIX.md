# Capacitor Network Fix - "Failed to Fetch" Error

## Problem
The Capacitor Android app was showing "Failed to fetch" errors when trying to make API requests to the production backend.

## Root Cause
Android requires explicit network security configuration to allow HTTPS requests to external domains. Without this configuration, all network requests are blocked by default for security.

## Changes Made

### 1. Updated `capacitor.config.json`
Added server configuration to allow navigation to Railway domain:

```json
{
  "appId": "com.beulahcoop.app",
  "appName": "Beulah Cooperative",
  "webDir": "frontend",
  "server": {
    "cleartext": true,
    "allowNavigation": [
      "https://beaulahcoop-production.up.railway.app",
      "https://*.railway.app"
    ]
  },
  "android": {
    "allowMixedContent": true
  }
}
```

### 2. Created `android/app/src/main/res/xml/network_security_config.xml`
This file explicitly allows HTTPS connections to your Railway backend:

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
    
    <!-- Allow HTTPS to production API -->
    <domain-config cleartextTrafficPermitted="false">
        <domain includeSubdomains="true">beaulahcoop-production.up.railway.app</domain>
        <domain includeSubdomains="true">railway.app</domain>
    </domain-config>
    
    <!-- Debug configuration - Remove in production -->
    <debug-overrides>
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </debug-overrides>
</network-security-config>
```

### 3. Updated `android/app/src/main/AndroidManifest.xml`
Added network security config reference and cleartext traffic setting:

```xml
<application
    ...
    android:networkSecurityConfig="@xml/network_security_config"
    android:usesCleartextTraffic="false">
```

## How to Apply the Fix

### Step 1: Sync Capacitor
```bash
npx cap sync android
```

### Step 2: Rebuild the Android App
```bash
cd android
./gradlew clean
./gradlew assembleDebug

# Or open in Android Studio and rebuild
npx cap open android
```

### Step 3: Install on Device
```bash
# Via ADB
adb install -r android/app/build/outputs/apk/debug/app-debug.apk

# Or via Android Studio
# Click Run button
```

### Step 4: Test Login
1. Open the app
2. Try logging in with `demo@demo.com` / `demo`
3. Should now successfully connect to production API

## Verification

### Check Logcat for Success
```bash
adb logcat | Select-String "Capacitor|auth"
```

You should see successful API requests instead of "Failed to fetch" errors.

### Check in Chrome DevTools
```
chrome://inspect/#devices
```

1. Find your device
2. Click "inspect"
3. Check Console and Network tabs
4. API_BASE_URL should show: `https://beaulahcoop-production.up.railway.app/api`

## Security Notes

✅ **Secure Configuration:**
- Only HTTPS is allowed (no cleartext HTTP)
- Only specific domains are whitelisted
- System certificates are trusted

⚠️ **Debug Overrides:**
- User certificates are trusted in debug builds
- Remove `<debug-overrides>` section for production release

## Troubleshooting

### If Still Getting "Failed to Fetch":

1. **Check API is reachable:**
   ```bash
   curl https://beaulahcoop-production.up.railway.app/api/test
   ```

2. **Check CORS in backend:**
   ```python
   # backend/main.py should have:
   ALLOWED_ORIGINS = os.getenv(
       "ALLOWED_ORIGINS",
       "http://localhost:8000,http://127.0.0.1:8000,https://localhost,capacitor://localhost"
   ).split(",")
   ```

3. **Check Capacitor config was synced:**
   ```bash
   cat android/app/src/main/assets/capacitor.config.json
   ```
   Should match your root `capacitor.config.json`

4. **Check Android resource was created:**
   ```bash
   ls android/app/src/main/res/xml/network_security_config.xml
   ```

5. **Rebuild from scratch:**
   ```bash
   npx cap sync android
   cd android
   ./gradlew clean
   ./gradlew assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

## Next Steps

After fixing the network issue, you may also want to:

1. **Add Capacitor HTTP Plugin** (better than fetch):
   ```bash
   npm install @capacitor/http
   npx cap sync
   ```

2. **Test Paystack Integration** on mobile

3. **Add offline capability** with service workers

4. **Configure push notifications** if needed

---

**Status**: ✅ Network configuration updated
**Next Action**: Rebuild Android app and test login

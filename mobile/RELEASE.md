# Master-Timetable Mobile — Build & Release Checklist

## 1. Backend Deployment (Shared cPanel)
- Deploy Laravel changes (`laravel/sanctum`, `routes/api.php`, `app/Http/Controllers/Api/V1/*`, `app/Services/ExpoPushService.php`, `app/Http/Middleware/EnsureApiAccountStatus.php`, `app/Models/DeviceToken.php`).
- **Migrations (approval required before running on production):**
  - `personal_access_tokens` (Laravel Sanctum)
  - `device_tokens` (Expo Push tokens)
- Run after approval:
  ```bash
  composer install --no-dev --optimize-autoloader
  php artisan migrate --force
  php artisan optimize
  ```
- Confirm HTTPS is active on your domain and `https://<your-domain>/api/v1/departments` returns JSON.
- Verify all API tests locally before deploying:
  ```powershell
  php artisan test --filter=Api
  ```

## 2. Configure EAS Project (One-Time)
```powershell
npm install -g eas-cli
eas login
cd D:\ATASC\master-timetable\mobile
eas init
```
Update `EXPO_PUBLIC_API_URL` in [eas.json](eas.json) for both `preview` and `production` with your real HTTPS domain.

## 3. Build Android & iOS
- **Internal Android APK (direct install for testing):**
  ```powershell
  eas build --platform android --profile preview
  ```
- **Production Play Store Bundle (`.aab`):**
  ```powershell
  eas build --platform android --profile production
  ```
- **Production iOS Build (`.ipa` for TestFlight / App Store):**
  ```powershell
  eas build --platform ios --profile production
  ```
- **Store submission:**
  ```powershell
  eas submit --platform android --profile production
  eas submit --platform ios --profile production
  ```

## 4. Push Notification Credentials
- **Android:** Upload your Firebase FCM v1 service account key in the Expo dashboard (`Credentials → Android → FCM v1`).
- **iOS:** Let `eas build` manage your APNs Push Key automatically (requires Apple Developer account).
- Verify `device_tokens` populates after signing in on a real device.

## 5. Pre-Release QA Checklist
- [ ] Login with Department + Employee ID + Password (and TOTP 2FA if enabled)
- [ ] Mandatory password change flow (`must_change_password`)
- [ ] Role gating tested across `staff`, `hod`, `principal`, and `admin`
- [ ] Offline mode: Timetable & Dashboard remain viewable with airplane mode ON
- [ ] Leave apply + HOD / Principal approval + rejection
- [ ] Notice read tracking & optimistic badge update
- [ ] Biometric App Lock toggle & Face ID / Fingerprint unlock on launch
- [ ] Camera permission & QR code verification (valid employee + unknown code)
- [ ] Push notification delivery & logout token revocation
- [ ] Admin Staff status toggle immediately revokes deactivated user's token

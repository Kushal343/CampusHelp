# CampusHelp for Android

Native Java client for campus requests, private handoffs, messaging, invitations, safety reports and GPS check-ins. The app uses Credential Manager for Google sign-in, Android LocationManager for an explicit one-shot check-in, and Firebase Cloud Messaging for optional high-priority data messages. No WebView or Chrome is required for the core workflow.

The project uses the existing HTTPS API and server-verified BITS identity. A GPS fix never authorizes campus access. A fresh fix matches campus pickup landmarks up to 200 m away, requires accuracy within 100 m and expires after 15 minutes. Trip availability and manual check-ins are separate. The scheduler also considers categories, quiet hours, blocks, prior invitations and rate limits. It may select only a subset of eligible volunteers.

## Rebuild

Use JDK 17, Android SDK Platform 36 and build tools 35.0.0. Open this folder as the project in Android Studio or run the included Gradle wrapper. On the original laptop, run the following from the repository root in PowerShell.

```powershell
$env:JAVA_HOME = (Get-ChildItem .cache/droid/jdk-17* -Directory | Select-Object -First 1).FullName
$env:ANDROID_HOME = (Resolve-Path .cache/droid/sdk).Path
$env:GRADLE_USER_HOME = "$pwd\.cache\g"
& ./android/build.ps1
```

The release signing identity is local to android/private. Keep an encrypted backup of the keystore and its password separately. Never upload the private directory to GitHub, Vercel, a support ticket or a chat. Without this key the release build is unsigned. The APK supports direct updates from CampusHelp 1.0. If Google Play uses a different app signing key, direct installs cannot be updated in place from that channel.

## Production configuration

1. Firebase is linked to campushelp-bits (336089539269). The Android app ID is 1:336089539269:android:d6a681dd82f9c1494d46ac.
2. Register Android package `app.campushelp.bits`. The current release SHA-1 is `2D:7A:3D:EF:1C:8E:4D:36:3C:21:40:1E:2F:79:62:58:1E:17:18:D7`. SHA-256 is `52:E5:18:AC:8B:78:42:05:AB:49:11:F3:43:F0:E5:F4:CB:70:B0:8D:ED:A7:8E:5E:4B:71:C4:5D:F1:CB:94:51`. Register the Play app signing certificate too. Check that an Android OAuth client exists for each distributor's package and certificate. The web client ID comes from the production state endpoint.
3. Use the authenticated Firebase CLI to retrieve the Android SDK config, storing it in the ignored android/google-services.json. Rebuild. A build without that file supports offline exploration but cannot register FCM.
4. Vercel production uses Google Workload Identity Federation. No private key is needed. The campushelp-vercel pool accepts only the production project via the production provider. The campushelp-push service account uses a custom role containing only cloudmessaging.messages.create. Keep project IDs, issuer and audience aligned if renaming. Remove the workload identity binding to revoke production access. Local JWT configuration is optional for separate development environments only.
5. Before distributing, verify both the app and the server report messaging configured. Use Android 13+ and a second supported Android version with Google Play services. Test the signed Play build as well as the APK.

## Acceptance test

- Tap Explore sample requests offline. No student data, GPS or server write is needed. Verify board, details, form and exit. This preview does not simulate successful account actions.
- Sign in with two real test accounts on the same campus. Verify that a non-campus identity is rejected. Test sign-out, expired sessions and first-time profile creation.
- On the first device, use Alerts to check in, select Available and save the matching category. Allow notifications and send a test. Confirm delivery while open and after closing the activity.
- During campus invitation hours post an eligible request on the second phone. Tap the first device's alert, accept, send a message and finish the code-verified handoff. Repeat with a distant pickup, an expired fix, a different campus and a blocked helper. Respect invitation limits between tests.
- Test denial of precise GPS, no location fix, disabled notifications, account switching, token rotation and clearing the last check-in. Check the privacy and account deletion links.
- Run the repository's node --test tests/unit/*.test.mjs tests/integration/*.test.mjs before backend updates. Integration tests mock FCM transport and cannot prove real phone delivery.

Only the request and alert workflows have been ported. Web-only features include marketplace, group trips, academic boards and campus-life posts.

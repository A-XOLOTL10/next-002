# Running the DevEvent Scanner app with Expo

A step-by-step guide to seeing the app working on your own phone, testing it against your own
computer, and building the installable app for the download page. No previous Expo experience
needed.

## What Expo is, in two minutes

The app in `mobile/` is written in **React Native**: React components that become a real Android
or iPhone app. **Expo** is the toolkit around it:

- **Metro** (started by `npx expo start`) bundles the JavaScript and serves it to your phone over
  Wi-Fi. Save a file and the phone updates in a second or two.
- **Expo Go** is a free app from the Play Store / App Store that can run any Expo project during
  development. It's the quickest way to try the app: nothing to build or install.
- A **build** (made in the cloud by **EAS**, Expo Application Services) is the real installable app:
  an `.apk` for Android or an iPhone app for TestFlight / the App Store. That's what goes on the
  website's download page.

The app talks to the website's `/api/scanner/...` routes. By default it uses the live site
(`https://next-002.vercel.app`); while learning, point it at the website running on your computer.

## 1. One-time setup

1. **On your phone:** install **Expo Go** (Play Store or App Store). This project uses **Expo SDK 58**;
   the store's Expo Go runs the newest SDK. If Expo Go later says the project's SDK isn't supported,
   use a build instead (section 6).
2. **On your computer** (Node 22 is already installed for the website):
   ```bash
   cd mobile
   npm install
   ```
3. Put your phone and computer on the **same Wi-Fi**.
4. Give your phone a **screen lock** (PIN, pattern, fingerprint or face). The app only lets accounts
   sign in on a phone that locks.

## 2. Run the website on your computer, with practice data

Use a separate practice database so nothing touches your real events. In the project folder:

**Git Bash**
```bash
MONGODB_DB=devevent_practice SMTP_HOST= SMTP_USER= SMTP_PASS= npm run dev
```

**PowerShell**
```powershell
$env:MONGODB_DB="devevent_practice"; $env:SMTP_HOST=""; $env:SMTP_USER=""; $env:SMTP_PASS=""; npm run dev
```

With email turned off, every code and link that would be emailed is printed in this terminal
instead (and the app shows sign-in codes on screen). If Windows asks whether Node.js may use the
network, allow **private networks**: that's how your phone reaches it.

Then, in your browser at http://localhost:3000:

1. **Sign in** at `/host/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env.local`. In a new
   database this creates the super admin. The sign-in code is printed in the terminal.
2. **Set up the authenticator** when asked (Google Authenticator or similar on your phone).
3. **Create and publish an event**: Console → Events → Create event (fill everything, one image),
   then publish. The development publish PIN is `1234`.
4. **Book a ticket**: open the event page, book with any email, open the confirmation link printed
   in the terminal, and confirm. **Leave the ticket QR code on the screen**: you'll scan it.
5. Optional: on the event's bookings page, open **VIP guests & door tags**, set the tags, and add
   an email as VIP to get a VIP ticket too. Its ticket ID (`DEV-...`) is printed in the terminal:
   type it into the app instead of scanning.

## 3. Find your computer's address

The phone needs your computer's address on the Wi-Fi network, not `localhost`.

- **Windows:** run `ipconfig` and look for **IPv4 Address** under your Wi-Fi adapter, e.g. `192.168.1.20`.
- **Mac:** System Settings → Wi-Fi → Details → IP address.

Check it from your phone's browser: `http://192.168.1.20:3000` should show DevEvent. If it doesn't,
see Troubleshooting.

## 4. Start the app

In a second terminal:

**Git Bash**
```bash
cd mobile
EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 npx expo start
```

**PowerShell**
```powershell
cd mobile
$env:EXPO_PUBLIC_API_URL="http://192.168.1.20:3000"; npx expo start
```

A QR code appears in the terminal.

- **Android:** open Expo Go → "Scan QR code".
- **iPhone:** open the Camera app, point at the QR code, tap the banner.

The app loads in a few seconds. Useful keys in that terminal: **r** reloads the app, **j** opens the
debugger, **Ctrl+C** stops. `console.log` output from the app appears in the terminal too.
`EXPO_PUBLIC_API_URL` is read when Metro starts: after changing it, stop and start again with
`npx expo start --clear`.

> The app only allows plain `http://` addresses while developing. Builds always use `https://`.

## 5. Try every role

**Admin (your phone)**
1. Tap **I'm an admin or host → Sign in**. Enter the admin email and password.
2. Enter your authenticator code, then the emailed code (shown on screen and in the website's
   terminal, because email is off).
3. Confirm with your fingerprint, face or passcode. You're on **Check-in**.
   (In Expo Go on iPhone, Face ID isn't available, so it asks for the passcode instead; builds use Face ID.)
4. Scan the ticket QR on your computer screen: **REGULAR** (teal) or **VIP** (gold), with the tag.
5. Tap **Admit**. Scan it again: **ALREADY USED**.
6. Type a ticket ID instead (the `DEV-...` under the QR code) and tap **Find**.

**Door staff (a second phone, or the same phone after signing out)**
1. Admin phone: **Menu → Give a staff member a pass**, enter a name, confirm with your lock.
   Or on the website: Console → Mobile app → "Give door staff a pass".
2. Second phone, in Expo Go with the same QR from step 4: **I'm door staff → Scan staff pass**,
   and scan the pass.
3. It can only check in that event, and shows emails as `a***@example.com`.
4. Website → Console → Mobile app → **Unlink** that staff phone: its next scan sends it back to setup.

**Host**
1. Website: sign up at `/host/signup` (the confirmation link is printed in the terminal), finish
   **Verification**, and approve the host from the admin console. As the host, create an event and
   send it for review; approve it in the console (PIN `1234`).
2. App: **Sign in** with the host's email and password, then the emailed code.
   Only the host's own events appear.

**Errors**
1. Turn on airplane mode and scan: the app says it has no connection.
2. Turn airplane mode off and scan again.
3. Website → Console → Mobile app → **App errors** now lists a `network` error under "Ticket look-up".

The full list of things to check by hand is the **M** table in [TEST_CASES.md](TEST_CASES.md).

## 6. Build the installable app (for the download page)

Builds happen in Expo's cloud, so you don't need Android Studio or a Mac.

1. Create a free account at https://expo.dev/signup.
2. In `mobile/`:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init          # links the app to your Expo account (first time only)
   ```
3. **Android APK** (installable directly, good for door staff):
   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```
   The `preview` profile in `mobile/eas.json` makes an `.apk` that talks to `https://next-002.vercel.app`.
   When it finishes (10 to 20 minutes), the terminal and expo.dev show a download link.
4. **Put it on the website's download page:**
   - Download the `.apk` and upload it somewhere permanent, e.g. a GitHub Release on your repository
     (Releases → Draft a new release → attach the file). Copy the file's link.
   - In Vercel → Settings → Environment Variables, add **`SCANNER_ANDROID_URL`** = that link.
   - Redeploy. The **Download for Android** button on `/scanner-app` now works.
5. **iPhone:** needs an Apple Developer account (99 USD a year).
   ```bash
   npx eas-cli@latest build --platform ios --profile production
   npx eas-cli@latest submit --platform ios
   ```
   Then in App Store Connect → TestFlight, create a public link and set **`SCANNER_IOS_URL`** in
   Vercel the same way.

Each new release: raise `"version"` in `mobile/app.json`, build again, replace the file. The
version is sent with error reports, so the App errors page shows which version had a problem.

**Before you build, deploy the website first.** The app needs the website's current
`/api/scanner/...` routes.

## 7. Where things are

| You want to change | File |
|---|---|
| Screens (one file each: setup, sign-in, scan, menu, …) | `mobile/src/app/` |
| Calls to the website | `mobile/src/lib/api.ts` |
| Sign-in state, lock, selected event | `mobile/src/lib/session.tsx` |
| Error reporting | `mobile/src/lib/error-report.ts` |
| Colours | `mobile/src/theme.ts` |
| App name, icon, permissions text | `mobile/app.json` |
| The website side of the app | `lib/scanner.ts`, `lib/scanner-signin.ts`, `app/api/scanner/` |

After changing app code: `npm run typecheck` in `mobile/`, and `npm test` in the project folder.

## Troubleshooting

| What you see | Why, and the fix |
|---|---|
| Expo Go can't open the project / stays on "Loading" | Phone and computer on different networks, or Wi-Fi blocks devices from talking to each other (common on office and hotel Wi-Fi). Use the same home Wi-Fi or a phone hotspot, or run `npx expo start --tunnel`. |
| "No connection to the server" in the app | The phone can't reach the website. Open `http://<your IP>:3000` in the phone's browser. If that fails: wrong IP, Windows Firewall (allow Node.js on private networks), or the website isn't running. If it works, restart Expo with `--clear` after setting `EXPO_PUBLIC_API_URL`. |
| "Set a screen lock on this phone first" | Add a PIN/fingerprint/face in the phone's settings, then try again. |
| "No emailed code available" / waiting for an email that never comes | Email is off in practice mode: the code is on the app screen and in the website terminal. |
| "That email and password don't match an account" with the right password | The account was made with Google or GitHub: add a password in the website's Settings first. |
| "The scanner app is for verified hosts" | Approve the host's verification in the admin console. |
| The camera stays black | Allow the camera for Expo Go in the phone's settings; close other camera apps. |
| "Project is incompatible with this version of Expo Go" | Your Expo Go is for a different SDK. Use a build (section 6). |
| A red error screen while developing | Read the message (it names the file and line), fix, save: the app reloads. Unexpected errors are also listed on the App errors page. |

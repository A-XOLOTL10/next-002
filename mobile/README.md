# DevEvent Scanner (mobile app)

The door app for DevEvent. It scans ticket QR codes (or a typed `DEV-XXXXXXXXXX` ticket ID),
shows at once whether the guest is **VIP** or **Regular** and which tag to hand them (from the
event's door tags), and admits the ticket. Bookings still happen only on the website.

Built with Expo SDK 58 (React Native 0.88, Expo Router). It talks to the website's
`/api/scanner/*` routes (`lib/scanner.ts` and `lib/scanner-signin.ts` there).

- **First time? Learning Expo?** Follow [docs/MOBILE_SETUP.md](../docs/MOBILE_SETUP.md): run it on your phone with Expo Go, against the website on your computer, and build the APK for the download page.
- **Tests:** [docs/TESTING.md](../docs/TESTING.md) and the case list in [docs/TEST_CASES.md](../docs/TEST_CASES.md).

## Quick start

```bash
cd mobile
npm install
EXPO_PUBLIC_API_URL=http://<your computer's IP>:3000 npx expo start   # then scan the QR with Expo Go
npm run typecheck
```

Without `EXPO_PUBLIC_API_URL` it uses the live site. Builds (`eas.json`) always use `https://next-002.vercel.app`.

## Who uses it, and how they get in

| | Admin | Host | Door staff |
|---|---|---|---|
| Gets in by | **Sign in**: email + password + authenticator code, plus an emailed code on a new phone. Or a link code from Console → Mobile app | **Sign in**: email + password + authenticator code if set up, otherwise an emailed code every time | Scanning a staff pass an admin or host shows them (one use, 10 minutes) |
| Can | Any live event; staff passes; sign staff phones out | Their own events; staff passes for them | One event, until the pass runs out |
| Guest emails | In full | In full (their own guests) | Partly hidden (`j***@gmail.com`) |
| Lasts | 30 days | 30 days | Until the event ends (+2 h), or 4/8/12 hours; at most 72 hours |
| Locked by | The phone's fingerprint, face or passcode (on opening, after 1 minute away, before making a pass) | Same | Nothing to lock: it can only scan |

### Security rules

- **Same two-step verification as the website**, for every account: the code check is shared
  (`checkSecondFactor` in `lib/auth.ts`). Five wrong codes void the sign-in; a sign-in can only be
  finished on the phone that started it; the account owner (and the super admin, for admins) is
  emailed when a phone signs in.
- **No account settings in the app.** Passwords and two-step verification are only changed on the
  website. A staff phone has no account at all.
- **Account phones are never staff phones.** A phone signed in to an account is refused a staff pass.
- **Cut off instantly.** Unlink any phone on the website (hosts: Settings; admins: Console → Mobile
  app) or from an account phone. Suspending an admin or host, or a host losing verification, stops
  their phone and every staff pass they made.
- **The tier comes from the server.** VIP and regular QR codes look the same; each ticket can be
  admitted once, even if two phones scan it at the same moment.
- Tokens live in the phone's keychain/keystore, never in backups. Every sign-in, pass, admit and
  sign-out is in the website's activity log.

## Error reports

Lost connections, timeouts, server errors, a camera that won't start and crashes are sent to
`/api/scanner/errors` (`src/lib/error-report.ts`), at most once a minute per kind of error, and
kept until the phone is back online. A crash that closes the app is saved and sent on the next
start. The website counts them per feature with personal details removed: Console → Mobile app →
**App errors**. Wrong codes, expired passes and other expected answers aren't errors and aren't sent.

## Build for phones

```bash
npx eas-cli@latest build --platform android --profile preview   # an .apk for the download page
npx eas-cli@latest build --platform ios --profile production
```

Then set `SCANNER_ANDROID_URL` / `SCANNER_IOS_URL` in Vercel so the website's `/scanner-app` page
links to them (details in docs/MOBILE_SETUP.md).

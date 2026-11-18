# DevEvent test cases: website, scanner app, and how they connect

Every case has an ID. **Automated** cases run with the commands in [TESTING.md](TESTING.md); the
ID appears in the test's name, so a failing test points straight to its row here. **Manual** cases
need a real phone (camera, fingerprint/face, losing signal) and are checked by hand before a release.

| Prefix | What | Where | How it runs |
|---|---|---|---|
| W-U | Website logic | `tests/unit/` | `npm test` (no server needed) |
| M-U | App logic | `mobile/tests/` | `npm test` (no server needed) |
| I | App ↔ website connection (the app's real HTTP calls) | `tests/integration/scanner-api.test.ts` | `npm run test:integration` |
| W | Website pages in a browser | `tests/integration/web.test.ts` | `npm run test:integration` |
| M | The app on a phone | this page | by hand, with Expo (see [MOBILE_SETUP.md](MOBILE_SETUP.md)) |

## How the app and the website connect

```
Phone (DevEvent Scanner)                         Website (Next.js on Vercel)                 MongoDB
──────────────────────────                       ──────────────────────────────              ───────
sign in: email + password ──POST /api/scanner/signin──────> password + rate limits ──────> users
code(s) ──────────────────POST /api/scanner/signin/verify─> authenticator / emailed code
                          <── token (kept in the keychain) ── creates the phone ─────────> scannerdevices
scan a staff pass ────────POST /api/scanner/setup─────────> one-time pass ───────────────> onetimetokens
open app ─────────────────GET  /api/scanner/me────────────> events + counts ─────────────> events, bookings
scan a ticket ────────────POST /api/scanner/lookup────────> VIP/regular, tag, state
press Admit ──────────────POST /api/scanner/admit─────────> one atomic check-in ─────────> bookings
make a staff pass ────────POST /api/scanner/passes
staff phones ─────────────GET/DELETE /api/scanner/devices
something failed ─────────POST /api/scanner/errors────────> counted, personal details removed > apperrors
```

Every call after sign-in carries `Authorization: Bearer <token>`. The website shows the same data:
the Mobile app page (phones, passes), the App errors page, bookings and check-in, the activity log.

## Automated: website logic (W-U)

| ID | Case | Expected |
|---|---|---|
| W-U1 | Ticket ID from a QR link, an old `?ticket=` link, a typed ID, an encoded link; junk text | The `DEV-XXXXXXXXXX` ID; junk is rejected |
| W-U2 | Guest email shown to door staff | Only the first letter and the domain (`a***@company.com`) |
| W-U3 | App error messages containing emails, ticket IDs, setup codes, tokens, phone numbers | All replaced (`[email]`, `[ticket]`, …), trimmed to 300 characters |
| W-U4 | Unknown feature names or error codes in a report | Filed as `other` / `unknown` |
| W-U5 | Source ZIP: several files, folders, UTF-8 names, empty file, backslashes | Unzips to exactly the same files and bytes |
| W-U6 | Authenticator codes: current, ±1 step, ±3 steps, reused step, not 6 digits | Current and ±1 accepted; the rest refused |
| W-U7 | Passwords, encrypted authenticator secrets, backup code typing | Only the right password verifies; tampered secrets fail; codes normalised |
| W-U8 | Site address with a trailing slash; localhost on Vercel; localhost locally | Clean address; real domain on Vercel; localhost kept on your computer |
| W-U9 | Activity log days | Lagos calendar days; "Today" starts at Lagos midnight; custom ranges include the last day |

## Automated: app logic (M-U)

| ID | Case | Expected |
|---|---|---|
| M-U1 | Camera reads a ticket link, an old link, a bare ID, a link code, a staff pass, a Wi-Fi code | Ticket / setup (admin or staff) / unknown, correctly |
| M-U2 | Typed ticket IDs with spaces, lower case, missing `DEV-` | Normalised to `DEV-XXXXXXXXXX` |
| M-U3 | Which feature each API call belongs to | Matches the website's own mapping exactly |
| M-U4 | Which failures are reported | Lost connection and 5xx only; wrong code, expired pass, rate limit are not |

## Automated: app ↔ website (I)

| ID | Case | Expected |
|---|---|---|
| I-01 | Sign in with a wrong password | 401, the same message whether or not the account exists |
| I-02 | Admin on a phone used before | Password, then the authenticator code only; admin phone |
| I-03 | Admin on a new phone | Authenticator code **and** emailed code; the phone is remembered |
| I-04 | Five wrong codes | "N tries left" each time, then the sign-in is void (429) |
| I-05 | Finishing a sign-in on another phone | Refused (400) |
| I-06 | Host without an authenticator | Emailed code as the second step; host phone |
| I-07 | Host not verified yet | Refused (403) |
| I-10 | Admin phone's events | Every live event, with door tags and ticket / VIP counts |
| I-11 | Host phone's events | Only the host's own |
| I-12 | Scan a regular ticket's QR link (admin) | Valid, regular, its tag, full email |
| I-13 | Scan a VIP ticket | Valid, VIP, the VIP tag |
| I-14 | Admit twice | Admitted, then "already used" with who let them in; recorded as an admin phone |
| I-15 | Unconfirmed booking, unknown ID, non-ticket code | Unconfirmed / not found / not found |
| I-16 | Ticket for another event (admin) | Wrong event, naming that event |
| I-17 | Host admits own guest; tries another host's event | Admitted (recorded as a host phone); wrong event |
| I-18 | No token, made-up token | 401 |
| I-20 | Host makes a staff pass for own / another host's event | Allowed / refused |
| I-21 | Account phone scans a staff pass | Refused (409), and the pass still works for someone else |
| I-22 | Staff phone scans the pass; anyone scans it again | Staff phone for that event; second use refused (410) |
| I-23 | What a staff phone can do | One event, masked emails, no passes (403), no phone list (403), other events refused |
| I-24 | Host signs a staff phone out | That phone gets 401 straight away |
| I-25 | Admin link code from the website | Sets up an admin phone once; reuse refused |
| I-26 | Host suspended | Their phone and every staff phone they issued stop (401) |
| I-27 | Phone signs itself out | Its token stops working |
| I-30 | App reports the same error twice, with an email and ticket ID in it | One row, count 2, details removed |
| I-31 | Empty report; unknown feature | 400; filed as `other` |

## Automated: website in a browser (W)

| ID | Case | Expected |
|---|---|---|
| W-01 | Scanner app page, signed out | Public; download buttons and instructions; source ZIP sends you to sign in |
| W-02 | Login page with `?error=refused&message=…` in the address | Fixed text only; the address's message never appears |
| W-03 | Admin website sign-in | Password, authenticator code, console |
| W-04 | "Back" on an event opened from a link | Goes to the events list, never off the site |
| W-05 | Door tags and VIP list | Saved; added guests get confirmed VIP tickets; a booked guest becomes VIP |
| W-06 | Website check-in of a VIP ticket | Shows VIP and "Give: Gold lanyard" |
| W-07 | Mobile app page link code | Wrong authenticator code refused; right one shows the QR |
| W-08 | App errors page | Shows reported errors under their feature, with the sample message |
| W-09 | Source ZIP, signed in | A ZIP with the app's files and no `node_modules` |
| W-10 | Host Settings | Scanner app section; makes a staff pass QR for the host's event |

## Manual: the app on a phone (M)

Use a test event on your local server ([MOBILE_SETUP.md](MOBILE_SETUP.md) shows how). ✅ when it behaves as expected.

| ID | Steps | Expected |
|---|---|---|
| M-01 | First open | Setup screen: "I'm door staff" and "I'm an admin or host" |
| M-02 | Sign in as an admin on a phone with no screen lock | Refused: "Set a screen lock … first" |
| M-03 | Sign in as an admin (new phone) | Password → authenticator code → emailed code → fingerprint/face/passcode prompt → Check-in screen; you get a "phone signed in" email |
| M-04 | Cancel the fingerprint/face prompt at the end of sign-in | "Signing in was cancelled", and the phone doesn't appear on the website |
| M-05 | Sign in as a host without an authenticator | Password → emailed code → Check-in, own events only |
| M-06 | Allow / deny the camera | Allowed: live camera. Denied: "Allow camera" / "Open settings" button |
| M-07 | Scan a regular ticket on screen or paper | Teal REGULAR band, tag, email; a success buzz |
| M-08 | Press Admit | ADMITTED; counts go up; ready for the next guest in ~2.5 s |
| M-09 | Scan the same ticket again | Red ALREADY USED, when and by whom; an error buzz |
| M-10 | Scan a VIP ticket | Gold VIP band, "Give: Gold lanyard", "Admit VIP" button |
| M-11 | Type a ticket ID with spaces in lower case | Found the same as scanning |
| M-12 | Scan a ticket for another event | Red WRONG EVENT (admins see which event) |
| M-13 | Scan a Wi-Fi or shop QR code | "That QR code isn't a DevEvent ticket." |
| M-14 | Admin: Change event | List of live events; the choice sticks |
| M-15 | Menu → Give a staff member a pass | Fingerprint/face prompt, then a QR that counts down from 10 minutes |
| M-16 | Second phone: "I'm door staff" → scan that pass | Staff phone for that event; no account options in its menu |
| M-17 | Try the same pass on a third phone | "expired or already used" |
| M-18 | Close the app completely and open it again | Account phones ask to unlock first; staff phones go straight to Check-in |
| M-19 | Website: unlink the staff phone, then scan on it | Back to setup with "This phone isn't linked any more" |
| M-20 | Leave an account phone in the background > 1 minute | Locked; unlock needs fingerprint/face/passcode |
| M-21 | Airplane mode, then scan | "No connection to the server…"; after reconnecting, the App errors page shows a `network` row |
| M-22 | Very slow connection (> 15 s) | Gives up with the same message; `timeout` in App errors |
| M-23 | Menu on a staff phone | Shows the event, who issued it, expiry; only "Reset this phone" |
| M-24 | Menu → Sign this phone out | Back to setup; the phone disappears from the website list |
| M-25 | Website: suspend the host who signed in | Their phone and their staff phones go back to setup at the next scan |

## Manual: website (W-M)

| ID | Steps | Expected |
|---|---|---|
| W-M1 | Footer → Scanner app | Download page; Android/iPhone buttons show "Coming soon" until their links are set |
| W-M2 | Set `SCANNER_ANDROID_URL` in Vercel and redeploy | "Download for Android" downloads the APK |
| W-M3 | Admin: Console → Mobile app → App errors with no errors | "No errors reported." |
| W-M4 | Google/GitHub sign-in for a suspended account | Login page says the account is suspended (fixed text) |

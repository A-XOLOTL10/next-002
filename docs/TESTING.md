# Running the tests

The cases themselves (what each test checks, plus the by-hand checks on a phone) are listed in
[TEST_CASES.md](TEST_CASES.md). This page is how to run them.

## 1. Unit tests: no server, no database (about 15 seconds)

```bash
npm test
```

Runs `tests/unit/` (website logic) and `mobile/tests/` (app logic) with Vitest. Run it before
every commit. `npm run test:watch` re-runs them as you edit.

## 2. Integration tests: the app's API and the website, end to end (about 3 to 4 minutes)

These start from an empty **test database called `devevent_e2e`**: they never read or change your
real data. They need a development server that uses that database, with email turned off (the
server then hands the sign-in codes to the tests instead of emailing them).

**Terminal 1**, start the server (Git Bash):

```bash
MONGODB_DB=devevent_e2e SMTP_HOST= SMTP_USER= SMTP_PASS= GEMINI_API_KEY= NEXT_PUBLIC_BASE_URL=http://localhost:3000 npm run dev
```

PowerShell instead:

```powershell
$env:MONGODB_DB="devevent_e2e"; $env:SMTP_HOST=""; $env:SMTP_USER=""; $env:SMTP_PASS=""; $env:GEMINI_API_KEY=""; $env:NEXT_PUBLIC_BASE_URL="http://localhost:3000"; npm run dev
```

**Terminal 2**, once it says Ready:

```bash
npm run test:integration
```

- `tests/integration/scanner-api.test.ts` makes the same calls the phone app makes (sign-in with
  two-step verification, scanning, VIP, staff passes, signing phones out, error reports).
- `tests/integration/web.test.ts` drives the website in your installed **Google Chrome** (headless)
  through `playwright-core`. If Chrome is somewhere unusual, set `CHROME_PATH` to its full path. Without
  Chrome, these 10 tests are skipped and the rest still run.
- A different server address: `E2E_BASE_URL=http://localhost:3001 npm run test:integration`.

### If they fail before testing anything

| Message | Fix |
|---|---|
| `No server at http://localhost:3000` | Start the server (terminal 1) and wait for "Ready". |
| `isn't using the "devevent_e2e" database` | You started the server without `MONGODB_DB=devevent_e2e`. Stop it and start it with the command above. |
| `No emailed code available` | The server has email configured: start it with `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` empty. |
| `MONGODB_URI is missing` | Run the tests from the project folder (next to `.env.local`). |

## 3. Checks for the app's code

From `mobile/` (after `npm install` there):

```bash
npm run typecheck
```

## 4. The app on a real phone

The camera, fingerprint/face lock and lost connections can only be checked on a phone: follow
[MOBILE_SETUP.md](MOBILE_SETUP.md), then the **M** cases in [TEST_CASES.md](TEST_CASES.md).

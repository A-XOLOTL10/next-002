import { existsSync } from "node:fs"
import { randomBytes } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core"
import type { Types } from "mongoose"
import { freshTotp } from "../support/totp"
import { readZip } from "../support/unzip"
import { BASE_URL, api, assertServerUsesTestDb, closeTestDb, db, openTestDb, seedBooking, seedEvent, seedHostProfile, seedUser, type TestAccount } from "../support/seed"

// The website, in a real browser (your installed Chrome, driven by playwright-core): the pages
// hosts and admins use around the scanner app. Case IDs match docs/TEST_CASES.md.

const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((path): path is string => Boolean(path) && existsSync(path!))

describe.skipIf(!CHROME)("website (browser)", () => {
  let browser: Browser
  let adminContext: BrowserContext
  let page: Page
  let admin: TestAccount
  let host: TestAccount
  let event: Types.ObjectId
  const deviceCookie = randomBytes(24).toString("base64url")

  beforeAll(async () => {
    await openTestDb()
    await assertServerUsesTestDb()
    admin = await seedUser({ role: "super_admin", email: "e2e-web-admin@example.com", knownDevice: deviceCookie })
    host = await seedUser({ role: "host", email: "e2e-web-host@example.com", totp: false })
    await seedHostProfile(host.id, "approved")
    event = await seedEvent({ title: "E2E Web Event", slug: "e2e-web-event", ownerId: host.id })
    await seedBooking(event, "booked-guest@example.com")

    browser = await chromium.launch({ executablePath: CHROME, headless: true })
    adminContext = await browser.newContext()
    adminContext.setDefaultTimeout(60_000)
    // The browser the admin "used before", so sign-in asks for the authenticator code only.
    await adminContext.addCookies([{ name: "dev_device", value: deviceCookie, url: BASE_URL }])
    page = await adminContext.newPage()
  })

  afterAll(async () => {
    await browser?.close()
    await closeTestDb()
  })

  it("W-01 the Scanner app page is public, with downloads and instructions", async () => {
    const visitor = await browser.newPage()
    await visitor.goto(`${BASE_URL}/scanner-app`)
    await expect(visitor.getByRole("heading", { name: "DevEvent Scanner" }).isVisible()).resolves.toBe(true)
    expect(await visitor.getByText("Download for Android").count()).toBeGreaterThan(0)
    expect(await visitor.getByText("At the door").count()).toBeGreaterThan(0)
    // The source download needs an account: signed out, it goes to sign-in.
    await visitor.getByText("App source code (.zip)").click()
    await visitor.waitForURL(/\/host\/login/)
    await visitor.close()
  })

  it("W-02 the login page shows only fixed messages, never text from the address", async () => {
    await page.goto(`${BASE_URL}/host/login?error=refused&message=${encodeURIComponent("Call +234 800 000 0000 to unlock")}`)
    expect(await page.getByText("We couldn't sign you in. Please try again.").count()).toBe(1)
    expect(await page.getByText("Call +234").count()).toBe(0)
  })

  it("W-03 an admin signs in with password and authenticator code", async () => {
    await page.goto(`${BASE_URL}/host/login`)
    await page.fill("#login-email", admin.email)
    await page.fill("#login-password", admin.password)
    await page.getByRole("button", { name: "Sign in" }).click()
    await page.waitForURL("**/host/login/verify")
    await page.fill("input[name=code]", await freshTotp(admin.secret!))
    await page.getByRole("button", { name: "Continue" }).click()
    await page.waitForURL((url) => url.pathname === "/host/console")
  })

  it("W-04 Back goes to the section page when an event was opened from a link", async () => {
    const fresh = await adminContext.newPage()
    await fresh.goto(`${BASE_URL}/events/e2e-web-event`)
    await fresh.getByRole("button", { name: "Back" }).click()
    await fresh.waitForURL((url) => url.pathname === "/events")
    await fresh.close()
  })

  it("W-05 door tags and the VIP list: added guests get VIP tickets", async () => {
    await page.goto(`${BASE_URL}/host/console/events/e2e-web-event/guests`)
    await page.fill("input[name=regular]", "Blue wristband")
    await page.fill("input[name=vip]", "Gold lanyard")
    await page.getByRole("button", { name: "Save door tags" }).click()
    await page.getByText("Saved. Door staff").waitFor()
    await page.fill("#emails", "web-vip@example.com, booked-guest@example.com")
    await page.getByRole("button", { name: "Add and send tickets" }).click()
    await page.getByText("2 VIP guest(s) added").waitFor()
    const invited = await db().collection("bookings").findOne({ eventId: event, email: "web-vip@example.com" })
    const upgraded = await db().collection("bookings").findOne({ eventId: event, email: "booked-guest@example.com" })
    expect(invited).toMatchObject({ status: "confirmed", tier: "vip", source: "vip_invite" })
    expect(upgraded).toMatchObject({ tier: "vip", source: "booking" })

    // W-06 website check-in shows VIP and what to hand over
    await page.goto(`${BASE_URL}/host/check-in?ticket=${invited!.ticketId}`)
    await page.getByText("Give: Gold lanyard").waitFor()
  })

  it("W-07 Mobile app page: a wrong authenticator code is refused, a right one shows the link QR", async () => {
    await page.goto(`${BASE_URL}/host/console/devices`)
    await page.fill("input[name=code]", "000000")
    await page.getByRole("button", { name: "Show link code" }).click()
    await page.getByText("That authenticator code isn't right.").waitFor()
    await page.fill("input[name=code]", await freshTotp(admin.secret!))
    await page.getByRole("button", { name: "Show link code" }).click()
    await page.locator("img[alt='Setup QR code for the DevEvent Scanner app']").waitFor()
  })

  it("W-08 App errors page shows reported app errors by feature", async () => {
    await api("/api/scanner/errors", { method: "POST", body: { platform: "android", appVersion: "1.0.0", errors: [{ feature: "scan", code: "network", message: "Network request failed" }] } })
    await page.goto(`${BASE_URL}/host/console/devices/errors`)
    await page.getByRole("cell", { name: "Ticket look-up" }).waitFor()
    expect(await page.getByText("Network request failed").count()).toBeGreaterThan(0)
  })

  it("W-09 a signed-in account downloads the app source as a ZIP, without installed packages", async () => {
    const res = await page.request.get(`${BASE_URL}/api/scanner-app/source`)
    expect(res.status()).toBe(200)
    expect(res.headers()["content-type"]).toBe("application/zip")
    const files = [...readZip(await res.body()).keys()]
    expect(files).toContain("devevent-scanner/package.json")
    expect(files).toContain("devevent-scanner/src/app/scan.tsx")
    expect(files.some((f) => f.includes("node_modules"))).toBe(false)
  })

  it("W-10 a host's Settings page has the Scanner app section and makes staff passes for their events", async () => {
    const hostContext = await browser.newContext()
    hostContext.setDefaultTimeout(60_000)
    const hostPage = await hostContext.newPage()
    await hostPage.goto(`${BASE_URL}/host/login`)
    await hostPage.fill("#login-email", host.email)
    await hostPage.fill("#login-password", host.password)
    await hostPage.getByRole("button", { name: "Sign in" }).click()
    await hostPage.waitForURL((url) => url.pathname === "/host")
    await hostPage.goto(`${BASE_URL}/host/settings`)
    await hostPage.getByRole("heading", { name: "Scanner app" }).waitFor()
    await hostPage.fill("input[name=label]", "Gate A")
    await hostPage.getByRole("button", { name: "Make staff pass" }).click()
    await hostPage.locator("img[alt='Setup QR code for the DevEvent Scanner app']").waitFor()
    await hostContext.close()
  })
})

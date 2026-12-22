import { randomBytes } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { Types } from "mongoose"
import { sha256 } from "@/lib/crypto"
import { freshTotp } from "../support/totp"
import {
  api,
  appSignIn,
  assertServerUsesTestDb,
  closeTestDb,
  db,
  newPhone,
  openTestDb,
  seedBooking,
  seedEvent,
  seedHostProfile,
  seedUser,
  type TestAccount,
} from "../support/seed"

// How the scanner app and the website connect: these tests make exactly the HTTP calls the app
// makes (mobile/src/lib/api.ts) against a running development server on the test database, and
// check what the website's database ends up holding. Case IDs match docs/TEST_CASES.md.

let admin: TestAccount
let host: TestAccount
let otherHost: TestAccount
let pendingHost: TestAccount
let adminEvent: Types.ObjectId
let hostEvent: Types.ObjectId
let otherHostEvent: Types.ObjectId
const tickets: Record<string, string> = {}
const knownAdminPhone = newPhone()

beforeAll(async () => {
  await openTestDb()
  await assertServerUsesTestDb()

  admin = await seedUser({ role: "super_admin", email: "e2e-admin@example.com", knownInstall: knownAdminPhone.installId })
  host = await seedUser({ role: "host", email: "e2e-host@example.com", totp: false })
  otherHost = await seedUser({ role: "host", email: "e2e-other-host@example.com", totp: false })
  pendingHost = await seedUser({ role: "host", email: "e2e-pending-host@example.com", totp: false })
  await seedHostProfile(host.id, "approved")
  await seedHostProfile(otherHost.id, "approved")
  await seedHostProfile(pendingHost.id, "pending_review")

  adminEvent = await seedEvent({ title: "E2E Admin Conference", slug: "e2e-admin-conference", doorTags: { regular: "Blue wristband", vip: "Gold lanyard" } })
  hostEvent = await seedEvent({ title: "E2E Host Meetup", slug: "e2e-host-meetup", ownerId: host.id })
  otherHostEvent = await seedEvent({ title: "E2E Other Host Meetup", slug: "e2e-other-host-meetup", ownerId: otherHost.id })
  tickets.regular = await seedBooking(adminEvent, "regular-guest@example.com")
  tickets.vip = await seedBooking(adminEvent, "vip-guest@example.com", { tier: "vip" })
  tickets.pending = await seedBooking(adminEvent, "pending-guest@example.com", { status: "pending" })
  tickets.hostGuest = await seedBooking(hostEvent, "host-guest@example.com")
  tickets.otherHostGuest = await seedBooking(otherHostEvent, "other-guest@example.com")
})

afterAll(closeTestDb)

describe("account sign-in in the app (same two steps as the website)", () => {
  it("I-01 refuses a wrong password, without saying whether the account exists", async () => {
    const r = await api("/api/scanner/signin", { method: "POST", body: { email: admin.email, password: "wrong-password-123", ...newPhone() } })
    expect(r.status).toBe(401)
    expect(r.body.message).toMatch(/don't match an account/)
  })

  it("I-02 admin on a phone used before: password, then only the authenticator code", async () => {
    const signedIn = await appSignIn(admin, knownAdminPhone)
    expect(signedIn.steps).toEqual(["totp"])
    expect(signedIn.device).toMatchObject({ kind: "admin", name: expect.any(String) })
  })

  it("I-03 admin on a new phone: authenticator code AND a code by email", async () => {
    const signedIn = await appSignIn(admin)
    expect(signedIn.steps).toEqual(["totp", "email"])
    // That phone is remembered for next time.
    const user = await db().collection("users").findOne({ _id: admin.id })
    expect(user?.knownDevices).toContain(sha256(signedIn.phone.installId))
  })

  it("I-04 a wrong code is refused and counts down; after 5 the sign-in is void", async () => {
    const phone = newPhone()
    const start = await api("/api/scanner/signin", { method: "POST", body: { email: admin.email, password: admin.password, ...phone } })
    expect(start.status).toBe(200)
    for (let i = 1; i <= 5; i++) {
      const r = await api("/api/scanner/signin/verify", { method: "POST", body: { challenge: start.body.challenge, code: "000000", installId: phone.installId } })
      expect(r.status).toBe(401)
      expect(r.body.message).toContain(`${5 - i} tries left`)
    }
    const after = await api("/api/scanner/signin/verify", { method: "POST", body: { challenge: start.body.challenge, code: "000000", installId: phone.installId } })
    expect(after.status).toBe(429)
  })

  it("I-05 a sign-in can only be finished on the phone that started it", async () => {
    const start = await api("/api/scanner/signin", { method: "POST", body: { email: admin.email, password: admin.password, ...knownAdminPhone } })
    const r = await api("/api/scanner/signin/verify", { method: "POST", body: { challenge: start.body.challenge, code: await freshTotp(admin.secret!), installId: newPhone().installId } })
    expect(r.status).toBe(400)
  })

  it("I-06 a host without an authenticator gets the emailed code as the second step", async () => {
    const signedIn = await appSignIn(host)
    expect(signedIn.steps).toEqual(["email"])
    expect(signedIn.device).toMatchObject({ kind: "host" })
  })

  it("I-07 a host who isn't verified yet can't use the app", async () => {
    const r = await api("/api/scanner/signin", { method: "POST", body: { email: pendingHost.email, password: pendingHost.password, ...newPhone() } })
    expect(r.status).toBe(403)
    expect(r.body.message).toMatch(/verified hosts/)
  })
})

describe("checking tickets in", () => {
  let adminToken: string
  let hostToken: string

  beforeAll(async () => {
    adminToken = (await appSignIn(admin, knownAdminPhone)).token
    hostToken = (await appSignIn(host)).token
  })

  it("I-10 an admin phone sees every live event, with door tags and counts", async () => {
    const r = await api("/api/scanner/me", { token: adminToken })
    expect(r.status).toBe(200)
    const events = r.body.events as { id: string; tags: object; stats: { tickets: number; vip: number } }[]
    expect(events.map((e) => e.id)).toEqual(expect.arrayContaining([adminEvent.toString(), hostEvent.toString(), otherHostEvent.toString()]))
    const conference = events.find((e) => e.id === adminEvent.toString())!
    expect(conference.tags).toEqual({ regular: "Blue wristband", vip: "Gold lanyard" })
    expect(conference.stats).toMatchObject({ tickets: 2, vip: 1 })
  })

  it("I-11 a host phone sees only the host's own events", async () => {
    const r = await api("/api/scanner/me", { token: hostToken })
    expect((r.body.events as { id: string }[]).map((e) => e.id)).toEqual([hostEvent.toString()])
  })

  it("I-12 scanning a regular ticket's QR link: valid, regular, its tag, full email for an admin", async () => {
    const r = await api("/api/scanner/lookup", { token: adminToken, method: "POST", body: { eventId: adminEvent.toString(), code: `https://next-002.vercel.app/t/${tickets.regular}` } })
    expect(r.body).toMatchObject({ state: "valid", tier: "regular", tag: "Blue wristband", email: "regular-guest@example.com" })
  })

  it("I-13 a VIP ticket shows as VIP with the VIP tag", async () => {
    const r = await api("/api/scanner/lookup", { token: adminToken, method: "POST", body: { eventId: adminEvent.toString(), code: tickets.vip } })
    expect(r.body).toMatchObject({ state: "valid", tier: "vip", tag: "Gold lanyard" })
  })

  it("I-14 admitting works once; the second scan says already used, and by whom", async () => {
    const first = await api("/api/scanner/admit", { token: adminToken, method: "POST", body: { eventId: adminEvent.toString(), code: tickets.regular } })
    expect(first.body.state).toBe("admitted")
    const again = await api("/api/scanner/admit", { token: adminToken, method: "POST", body: { eventId: adminEvent.toString(), code: tickets.regular } })
    expect(again.body).toMatchObject({ state: "used", checkedInBy: expect.stringContaining("E2E") })
    const booking = await db().collection("bookings").findOne({ ticketId: tickets.regular })
    expect(booking?.checkedInBy).toMatchObject({ kind: "admin_device" })
  })

  it("I-15 unconfirmed, unknown and non-ticket codes are refused", async () => {
    const lookup = (code: string) => api("/api/scanner/lookup", { token: adminToken, method: "POST", body: { eventId: adminEvent.toString(), code } })
    expect((await lookup(tickets.pending)).body.state).toBe("unconfirmed")
    expect((await lookup("DEV-AAAAAAAAAA")).body.state).toBe("not_found")
    expect((await lookup("WIFI:S:venue;;")).body.state).toBe("not_found")
  })

  it("I-16 a ticket for another event: admins are told which event", async () => {
    const r = await api("/api/scanner/lookup", { token: adminToken, method: "POST", body: { eventId: adminEvent.toString(), code: tickets.hostGuest } })
    expect(r.body.state).toBe("wrong_event")
    expect(r.body.message).toContain("E2E Host Meetup")
  })

  it("I-17 a host can check in their own event, but not another host's", async () => {
    const own = await api("/api/scanner/admit", { token: hostToken, method: "POST", body: { eventId: hostEvent.toString(), code: tickets.hostGuest } })
    expect(own.body).toMatchObject({ state: "admitted", email: "host-guest@example.com" })
    const others = await api("/api/scanner/lookup", { token: hostToken, method: "POST", body: { eventId: otherHostEvent.toString(), code: tickets.otherHostGuest } })
    expect(others.body.state).toBe("wrong_event")
    const booking = await db().collection("bookings").findOne({ ticketId: tickets.hostGuest })
    expect(booking?.checkedInBy).toMatchObject({ kind: "host_device" })
  })

  it("I-18 a phone without a valid token is refused", async () => {
    expect((await api("/api/scanner/me")).status).toBe(401)
    expect((await api("/api/scanner/me", { token: randomBytes(32).toString("base64url") })).status).toBe(401)
  })
})

describe("staff passes and staff phones", () => {
  let adminToken: string
  let hostToken: string
  let hostPhone: ReturnType<typeof newPhone>
  let staffToken: string

  beforeAll(async () => {
    adminToken = (await appSignIn(admin, knownAdminPhone)).token
    const signedIn = await appSignIn(host)
    hostToken = signedIn.token
    hostPhone = signedIn.phone
  })

  it("I-20 a host can make a staff pass for their own event only", async () => {
    const own = await api("/api/scanner/passes", { token: hostToken, method: "POST", body: { eventId: hostEvent.toString(), label: "Gate A, Tunde", hours: 0 } })
    expect(own.status).toBe(200)
    expect(own.body.payload).toMatch(/^DEVEVENT-STAFF:/)
    const others = await api("/api/scanner/passes", { token: hostToken, method: "POST", body: { eventId: otherHostEvent.toString(), label: "Sneaky", hours: 0 } })
    expect(others.status).toBe(400)

    // I-21 a phone signed in to an account can't take a staff pass (the pass isn't used up)
    const refused = await api("/api/scanner/setup", { method: "POST", body: { code: own.body.payload, ...hostPhone } })
    expect(refused.status).toBe(409)

    // I-22 a staff member's own phone takes it, once
    const staffPhone = newPhone()
    const staff = await api("/api/scanner/setup", { method: "POST", body: { code: own.body.payload, ...staffPhone } })
    expect(staff.status).toBe(200)
    expect(staff.body.device).toMatchObject({ kind: "staff", name: "Gate A, Tunde", eventTitle: "E2E Host Meetup" })
    staffToken = staff.body.token as string
    expect((await api("/api/scanner/setup", { method: "POST", body: { code: own.body.payload, ...newPhone() } })).status).toBe(410)
  })

  it("I-23 a staff phone sees one event, masked emails, and can't make passes or list phones", async () => {
    const me = await api("/api/scanner/me", { token: staffToken })
    expect((me.body.events as { id: string }[]).map((e) => e.id)).toEqual([hostEvent.toString()])
    const seen = await api("/api/scanner/lookup", { token: staffToken, method: "POST", body: { eventId: hostEvent.toString(), code: tickets.hostGuest } })
    expect(seen.body.email).toBe("h***@example.com")
    expect((await api("/api/scanner/passes", { token: staffToken, method: "POST", body: { eventId: hostEvent.toString(), label: "x", hours: 0 } })).status).toBe(403)
    expect((await api(`/api/scanner/devices?eventId=${hostEvent}`, { token: staffToken })).status).toBe(403)
    const elsewhere = await api("/api/scanner/lookup", { token: staffToken, method: "POST", body: { eventId: adminEvent.toString(), code: tickets.vip } })
    expect(elsewhere.body).toMatchObject({ state: "wrong_event", message: "This phone can't check in that event." })
  })

  it("I-24 the host lists their staff phones and signs one out; it stops working at once", async () => {
    const list = await api(`/api/scanner/devices?eventId=${hostEvent}`, { token: hostToken })
    const row = (list.body.devices as { id: string; name: string; canRevoke: boolean }[]).find((d) => d.name === "Gate A, Tunde")!
    expect(row.canRevoke).toBe(true)
    expect((await api(`/api/scanner/devices/${row.id}`, { token: hostToken, method: "DELETE" })).status).toBe(200)
    expect((await api("/api/scanner/me", { token: staffToken })).status).toBe(401)
  })

  it("I-25 an admin link code from the website sets up a phone once", async () => {
    const token = randomBytes(32).toString("base64url")
    await db().collection("onetimetokens").insertOne({ purpose: "device_link", tokenHash: sha256(token), userId: admin.id, attempts: 0, expiresAt: new Date(Date.now() + 300_000), createdAt: new Date() })
    const linked = await api("/api/scanner/setup", { method: "POST", body: { code: `DEVEVENT-LINK:${token}`, ...newPhone() } })
    expect(linked.status).toBe(200)
    expect(linked.body.device).toMatchObject({ kind: "admin" })
    expect((await api("/api/scanner/setup", { method: "POST", body: { code: `DEVEVENT-LINK:${token}`, ...newPhone() } })).status).toBe(410)
  })

  it("I-26 suspending a host cuts off their phone and every staff phone they issued", async () => {
    const pass = await api("/api/scanner/passes", { token: hostToken, method: "POST", body: { eventId: hostEvent.toString(), label: "Gate B", hours: 4 } })
    const staff = await api("/api/scanner/setup", { method: "POST", body: { code: pass.body.payload, ...newPhone() } })
    expect(staff.status).toBe(200)
    await db().collection("users").updateOne({ _id: host.id }, { $set: { status: "suspended" } })
    try {
      expect((await api("/api/scanner/me", { token: hostToken })).status).toBe(401)
      expect((await api("/api/scanner/me", { token: staff.body.token as string })).status).toBe(401)
    } finally {
      await db().collection("users").updateOne({ _id: host.id }, { $set: { status: "active" } })
    }
  })

  it("I-27 a phone signs itself out", async () => {
    expect((await api("/api/scanner/me", { token: adminToken, method: "DELETE" })).status).toBe(200)
    expect((await api("/api/scanner/me", { token: adminToken })).status).toBe(401)
  })
})

describe("app error log", () => {
  it("I-30 stores app errors by feature, without personal details, counting repeats", async () => {
    const report = { platform: "android", appVersion: "1.0.0", errors: [{ feature: "admit", code: "timeout", message: "admit DEV-7KQ2M9XA4P for ada@company.com timed out" }] }
    expect((await api("/api/scanner/errors", { method: "POST", body: report })).status).toBe(200)
    expect((await api("/api/scanner/errors", { method: "POST", body: report })).status).toBe(200)
    const row = await db().collection("apperrors").findOne({ feature: "admit", code: "timeout", source: "app" })
    expect(row).toMatchObject({ count: 2, platform: "android", appVersion: "1.0.0", message: "admit [ticket] for [email] timed out" })
  })

  it("I-31 rejects malformed reports and unknown features are filed as 'other'", async () => {
    expect((await api("/api/scanner/errors", { method: "POST", body: { errors: [] } })).status).toBe(400)
    await api("/api/scanner/errors", { method: "POST", body: { platform: "ios", appVersion: "1.0.0", errors: [{ feature: "drop_tables", code: "x" }] } })
    expect(await db().collection("apperrors").findOne({ feature: "other", platform: "ios" })).toBeTruthy()
  })
})

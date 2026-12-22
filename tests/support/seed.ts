import { randomInt, randomUUID } from "node:crypto"
import mongoose, { Types } from "mongoose"
import { encryptString, hashPassword, newTotpSecret, sha256 } from "@/lib/crypto"
import { freshTotp } from "./totp"

// Test data for the integration tests, written straight into the throwaway database
// "devevent_e2e" (never the real one), plus small helpers that call the server like the app does.

export const BASE_URL = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "")
export const TEST_DB = "devevent_e2e"

let conn: mongoose.Connection | null = null

export function db() {
  if (!conn?.db) throw new Error("Call openTestDb() first")
  return conn.db
}

/** Connects to the test database and empties it (keeping its indexes, which the server relies on). */
export async function openTestDb(): Promise<void> {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing: run the tests from the project folder, next to .env.local")
  conn = await mongoose.createConnection(process.env.MONGODB_URI, { dbName: TEST_DB, serverSelectionTimeoutMS: 15_000 }).asPromise()
  if (conn.db?.databaseName !== TEST_DB) throw new Error("Refusing to run: not the test database")
  for (const collection of await conn.db.collections()) await collection.deleteMany({})
}

export async function closeTestDb(): Promise<void> {
  await conn?.close()
  conn = null
}

/** Checks the server under test reads the same database, so tests can never touch real data. */
export async function assertServerUsesTestDb(): Promise<void> {
  const slug = `e2e-db-check-${Date.now()}`
  await db().collection("events").insertOne(eventDoc({ title: "E2E database check", slug }))
  let status = 0
  try {
    status = (await fetch(`${BASE_URL}/api/events/${slug}`)).status
  } catch {
    throw new Error(`No server at ${BASE_URL}. Start it as docs/TESTING.md describes.`)
  }
  if (status !== 200) throw new Error(`The server at ${BASE_URL} isn't using the "${TEST_DB}" database (start it with MONGODB_DB=${TEST_DB}).`)
}

// ---------------------------------------------------------------- records

const day = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10)

export function eventDoc({ title, slug, ownerId, doorTags }: { title: string; slug: string; ownerId?: Types.ObjectId; doorTags?: { regular: string; vip: string } }) {
  const date = day(1)
  const now = new Date()
  return {
    title, slug, description: "An integration test event.", overview: "Integration test event overview.",
    image: "https://res.cloudinary.com/demo/image/upload/sample.jpg", images: ["https://res.cloudinary.com/demo/image/upload/sample.jpg"], imageDisplay: "static",
    venue: "Test Hall", location: "Lagos, Nigeria", date, time: "10:00", endTime: "18:00", timezone: "Africa/Lagos", mode: "offline", category: "meetup",
    audience: "Developers", agenda: ["10:00 AM - 11:00 AM | Opening"], organizer: "E2E", tags: ["Test"], status: "published", source: "manual",
    importNotes: [], sponsors: [], ...(ownerId ? { ownerId } : {}), ...(doorTags ? { doorTags } : {}),
    startsAt: new Date(`${date}T10:00:00+01:00`), endsAt: new Date(`${date}T18:00:00+01:00`), hideAt: new Date(`${day(2)}T00:00:00+01:00`),
    publishedAt: now, createdAt: now, updatedAt: now,
  }
}

export async function seedEvent(input: Parameters<typeof eventDoc>[0]): Promise<Types.ObjectId> {
  return (await db().collection("events").insertOne(eventDoc(input))).insertedId as Types.ObjectId
}

const TICKET_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
export const newTicketId = () => `DEV-${Array.from({ length: 10 }, () => TICKET_ALPHABET[randomInt(TICKET_ALPHABET.length)]).join("")}`

export async function seedBooking(eventId: Types.ObjectId, email: string, { tier = "regular", status = "confirmed" }: { tier?: "regular" | "vip"; status?: "pending" | "confirmed" } = {}): Promise<string> {
  const ticketId = newTicketId()
  const now = new Date()
  await db().collection("bookings").insertOne({ eventId, email, ticketId, status, tier, source: "booking", ...(status === "confirmed" ? { confirmedAt: now } : {}), createdAt: now, updatedAt: now })
  return ticketId
}

export type TestAccount = { id: Types.ObjectId; email: string; password: string; secret?: string }

/** An account that can sign in. `knownInstall`: a phone (install ID) it has used before. `knownDevice`: a browser device cookie value. */
export async function seedUser({
  role,
  email,
  totp = role !== "host",
  knownInstall,
  knownDevice,
  status = "active",
}: { role: "super_admin" | "supra_admin" | "host"; email: string; totp?: boolean; knownInstall?: string; knownDevice?: string; status?: string }): Promise<TestAccount> {
  const password = `Amber-Quarry-Lantern-${randomInt(1e6)}`
  const secret = totp ? newTotpSecret() : undefined
  const now = new Date()
  const known = [knownInstall, knownDevice].filter((v): v is string => Boolean(v)).map(sha256)
  const { insertedId } = await db().collection("users").insertOne({
    email, name: `E2E ${role} ${email.split("@")[0]}`, role, status, passwordHash: await hashPassword(password), emailVerifiedAt: now,
    ...(secret ? { totpSecretEncrypted: encryptString(secret), totpEnabledAt: now } : {}),
    backupCodeHashes: [], knownDevices: known, knownCountries: [], providers: [], onboardedAt: now, createdAt: now, updatedAt: now,
  })
  return { id: insertedId as Types.ObjectId, email, password, secret }
}

export async function seedHostProfile(userId: Types.ObjectId, status: "approved" | "pending_review" | "suspended"): Promise<void> {
  const now = new Date()
  await db().collection("hostprofiles").insertOne({
    userId, accountType: "individual", status, contactName: "E2E Host", contactPhone: "+2348000000000", contactEmail: "host@example.com",
    organizations: [], companyDocumentIds: [], socials: [], contactLog: [], denialCount: 0, createdAt: now, updatedAt: now,
  })
}

// ---------------------------------------------------------------- calling the server like the app

export type ApiResult = { status: number; body: Record<string, unknown> & { message?: string } }

export async function api(path: string, { token, method = "GET", body }: { token?: string; method?: string; body?: unknown } = {}): Promise<ApiResult> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, body: (await res.json().catch(() => ({}))) as ApiResult["body"] }
}

export const newPhone = () => ({ installId: randomUUID(), deviceName: "Test Phone", platform: "android" })

/** The app's full account sign-in: password, then each code the server asks for. */
export async function appSignIn(account: TestAccount, phone = newPhone()): Promise<{ token: string; device: Record<string, unknown>; steps: string[]; phone: typeof phone }> {
  const start = await api("/api/scanner/signin", { method: "POST", body: { email: account.email, password: account.password, ...phone } })
  if (start.status !== 200) throw new Error(`sign-in failed (${start.status}): ${start.body.message}`)
  const steps: string[] = []
  let step = start.body.step as "totp" | "email"
  const devCode = start.body.devCode as string | undefined
  for (let i = 0; i < 3; i++) {
    steps.push(step)
    if (step === "email" && !devCode) throw new Error("No emailed code available: start the dev server with SMTP_HOST, SMTP_USER and SMTP_PASS empty (docs/TESTING.md).")
    const code = step === "totp" ? await freshTotp(account.secret!) : devCode!
    const result = await api("/api/scanner/signin/verify", { method: "POST", body: { challenge: start.body.challenge, code, installId: phone.installId } })
    if (result.status !== 200) throw new Error(`code step "${step}" failed (${result.status}): ${result.body.message}`)
    if (result.body.done) return { token: result.body.token as string, device: result.body.device as Record<string, unknown>, steps, phone }
    step = result.body.step as "totp" | "email"
  }
  throw new Error("sign-in never finished")
}

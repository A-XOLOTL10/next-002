import "server-only"
import connectDB from "@/lib/mongodb"
import User, { type IUser } from "@/database/user.model"
import OneTimeToken from "@/database/one-time-token.model"
import HostProfile from "@/database/host-profile.model"
import { isAdminRole } from "@/database/user.constants"
import { checkSecondFactor, type ChallengeStep } from "@/lib/auth"
import { randomCode, randomToken, sha256, verifyPassword } from "@/lib/crypto"
import { emailIsConfigured, sendLoginCode } from "@/lib/email"
import { LIMITS, clearAttempts, consumeAttempt } from "@/lib/rate-limit"
import { logAction } from "@/lib/audit"
import { describePlace, getRequestInfo } from "@/lib/request-info"
import { createAccountDevice, maskEmail, type DeviceSummary } from "@/lib/scanner"

// Signing in to the scanner app with an account (admins and verified hosts). The same two-step
// check as the website (lib/auth.ts), sharing its code check (checkSecondFactor):
//
//   email + password ─> authenticator code (whenever the account has one; admins always do)
//                    ─> emailed 6-digit code (on a phone this account hasn't used before;
//                       hosts without an authenticator get one on every sign-in)
//                    ─> account phone (lib/scanner.ts createAccountDevice)
//
// So every app sign-in needs a second factor. The pending sign-in is bound to the phone that
// started it, each attempt is claimed atomically before its code is checked (5 per sign-in),
// and only one request can finish it.

const CHALLENGE_MS = 10 * 60 * 1000
const MAX_TRIES = 5

type Meta = { steps: ChallengeStep[]; installHash: string; deviceName: string; platform: string }
type Fail = { ok: false; status: number; message: string }

export type SignInStart = { ok: true; challenge: string; step: ChallengeStep; emailHint: string; devCode?: string } | Fail
export type SignInStep = { ok: true; done: false; step: ChallengeStep; emailHint: string } | { ok: true; done: true; token: string; device: DeviceSummary } | Fail

const fail = (status: number, message: string): Fail => ({ ok: false, status, message })

/** Why this account can't use the app yet, or null when it can. */
async function appAccessProblem(user: Pick<IUser, "_id" | "role" | "totpEnabledAt">): Promise<string | null> {
  if (isAdminRole(user.role)) return user.totpEnabledAt ? null : "Set up your authenticator app on the website first (Console, then Security)."
  if (user.role !== "host") return "This account can't use the scanner app."
  const profile = await HostProfile.findOne({ userId: user._id }).select("status").lean()
  return profile?.status === "approved" ? null : "The scanner app is for verified hosts. Finish your host verification on the website first."
}

/** Step 1: email and password. Starts the second step and emails a code when one is needed. */
export async function startAppSignIn(
  input: { email: string; password: string; installId: string; deviceName: string; platform: string },
  ip: string,
): Promise<SignInStart> {
  const email = input.email.trim().toLowerCase()
  if (!email || !input.password) return fail(400, "Enter your email and password.")
  if (input.installId.length < 16 || input.installId.length > 100) return fail(400, "Update the app and try again.")

  await connectDB()
  // Counted before the password is checked, like the website, so parallel guesses can't slip through.
  const ipKey = `login:${ip}`
  const accountKey = `login-account:${email}`
  if (
    !(await consumeAttempt(ipKey, LIMITS.login, { failClosed: true })) ||
    !(await consumeAttempt(accountKey, LIMITS.loginAccount, { failClosed: true })) ||
    !(await consumeAttempt("login:all", LIMITS.loginAll, { failClosed: true }))
  ) {
    return fail(429, "Too many sign-in attempts. Please wait 15 minutes and try again.")
  }

  const user = await User.findOne({ email }).select("+passwordHash +knownDevices").lean()
  // verifyPassword does the same work for a missing account, so timing doesn't reveal which emails exist.
  const valid = await verifyPassword(input.password, user?.passwordHash)
  if (!user || !valid || user.status === "deleted") {
    await logAction({ category: "auth", action: "auth.login_failed", severity: "warning", summary: `Failed scanner app sign-in for ${email}`, target: { type: "user", id: user?._id.toString(), label: email } })
    return fail(401, "That email and password don't match an account. (Signed up with Google or GitHub? Add a password in Settings on the website first.)")
  }
  if (user.status === "suspended") return fail(403, "This account is suspended. Contact us if you think this is a mistake.")
  if (user.status === "invited") return fail(403, "Finish setting up your account from the invite email first.")
  if (!user.emailVerifiedAt) return fail(403, "Confirm your email address on the website first.")
  const problem = await appAccessProblem(user)
  if (problem) return fail(403, problem)
  await clearAttempts(ipKey, accountKey)

  const installHash = sha256(input.installId)
  const steps: ChallengeStep[] = []
  if (user.totpEnabledAt) steps.push("totp")
  // A new phone always gets the emailed code; without an authenticator, it's the second factor every time.
  if (!user.totpEnabledAt || !(user.knownDevices ?? []).includes(installHash)) steps.push("email")

  const deviceName = (input.deviceName || "Phone").trim().slice(0, 80)
  const platform = (input.platform || "").slice(0, 20)
  const code = steps.includes("email") ? randomCode() : null
  const handle = randomToken()
  await OneTimeToken.deleteMany({ userId: user._id, purpose: "device_signin" })
  await OneTimeToken.create({
    purpose: "device_signin",
    tokenHash: sha256(handle),
    userId: user._id,
    codeHash: code ? sha256(code) : undefined,
    meta: { steps, installHash, deviceName, platform } satisfies Meta,
    expiresAt: new Date(Date.now() + CHALLENGE_MS),
  })

  let devCode: string | undefined
  if (code) {
    if (emailIsConfigured()) {
      try {
        const info = await getRequestInfo()
        await sendLoginCode(user.email, { name: user.name, code, place: describePlace(info), device: `${deviceName} (DevEvent Scanner app)` })
      } catch (e) {
        console.error("Scanner app sign-in code email failed:", e)
        return fail(503, "We couldn't email your sign-in code. Please try again in a minute.")
      }
    } else if (process.env.NODE_ENV !== "production") {
      // Development without email: the code is shown in the app and the server log instead.
      console.warn(`[dev] SMTP isn't configured. Scanner app sign-in code for ${user.email}: ${code}`)
      devCode = code
    } else {
      // Fail closed: without email there's no way to check this sign-in.
      return fail(503, "We couldn't verify this sign-in. Please contact the site owner.")
    }
  }

  await logAction({
    actor: { id: user._id.toString(), email: user.email, name: user.name, role: user.role },
    category: "auth",
    action: "auth.app_challenge_started",
    summary: `${user.name} passed the password step in the scanner app on ${deviceName}; next: ${steps.join(" + ")}`,
  })
  return { ok: true, challenge: handle, step: steps[0], emailHint: maskEmail(user.email), devCode }
}

/** Step 2 (and 3): one code. Returns the next step, or the phone's token when every step passed. */
export async function finishAppSignIn(handle: string, code: string, installId: string, ip: string): Promise<SignInStep> {
  if (handle.length < 20 || handle.length > 100) return fail(410, "This sign-in has expired. Please sign in again.")
  await connectDB()
  const live = { tokenHash: sha256(handle), purpose: "device_signin" as const, expiresAt: { $gt: new Date() } }
  // Each check claims an attempt before the code is looked at, in one atomic update.
  const record = await OneTimeToken.findOneAndUpdate({ ...live, attempts: { $lt: MAX_TRIES } }, { $inc: { attempts: 1 } }, { returnDocument: "after" }).lean()
  if (!record) {
    const usedUp = await OneTimeToken.findOneAndDelete(live).lean()
    return usedUp ? fail(429, "Too many wrong codes. Please sign in again.") : fail(410, "This sign-in has expired. Please sign in again.")
  }
  const meta = record.meta as Meta | undefined
  if (!meta?.steps.length) return fail(410, "This sign-in has expired. Please sign in again.")
  // Bound to the phone that started it: a code can't finish someone else's sign-in on another phone.
  if (meta.installHash !== sha256(installId)) return fail(400, "Start signing in again on this phone.")

  const user = await User.findById(record.userId).select("+totpSecretEncrypted +totpLastUsedStep").lean()
  if (!user || user.status !== "active") return fail(410, "This sign-in has expired. Please sign in again.")
  const actor = { id: user._id.toString(), email: user.email, name: user.name, role: user.role }

  const step = meta.steps[0]
  if (!(await checkSecondFactor(user, step, code, record.codeHash))) {
    await logAction({ actor, category: "auth", action: "auth.app_challenge_failed", severity: "warning", summary: `Wrong ${step === "totp" ? "authenticator" : "emailed"} code in the scanner app for ${user.name}` })
    return fail(401, `That code isn't right. ${Math.max(0, MAX_TRIES - record.attempts)} tries left.`)
  }

  const remaining = meta.steps.slice(1)
  if (remaining.length > 0) {
    // Only advances if nobody else did; a passed step gives its attempt back.
    await OneTimeToken.updateOne({ _id: record._id, "meta.steps.0": step, "meta.steps.1": remaining[0] }, { $set: { "meta.steps": remaining }, $inc: { attempts: -1 } })
    return { ok: true, done: false, step: remaining[0], emailHint: maskEmail(user.email) }
  }

  // Exactly one request finishes the sign-in.
  const claimed = await OneTimeToken.findOneAndDelete({ _id: record._id, "meta.steps": [step] }).lean()
  if (!claimed) return fail(410, "This sign-in has expired. Please sign in again.")
  const problem = await appAccessProblem(user)
  if (problem) return fail(403, problem)

  const linked = await createAccountDevice(user, { installHash: meta.installHash, deviceName: meta.deviceName, platform: meta.platform }, ip, "password and two-step verification")
  return { ok: true, done: true, ...linked }
}

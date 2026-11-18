import type { NextRequest } from "next/server"
import { startAppSignIn } from "@/lib/scanner-signin"
import { readBody, scannerJson, serverFailure, text } from "@/lib/scanner-api"
import { clientIp } from "@/lib/rate-limit"

/**
 * POST /api/scanner/signin: step 1 of signing in to the app with an account (admins, verified hosts).
 * Body: { "email", "password", "installId", "deviceName", "platform" }
 * Returns { challenge, step: "totp" | "email", emailHint } for POST /api/scanner/signin/verify.
 */
export async function POST(req: NextRequest) {
  const body = await readBody(req)
  if (!body) return scannerJson({ message: "Send JSON with email, password, installId, deviceName and platform." }, 400)
  try {
    const result = await startAppSignIn(
      { email: text(body, "email", 254), password: text(body, "password", 300), installId: text(body, "installId", 120), deviceName: text(body, "deviceName", 120), platform: text(body, "platform", 40) },
      await clientIp(),
    )
    if (!result.ok) return scannerJson({ message: result.message }, result.status)
    return scannerJson({ challenge: result.challenge, step: result.step, emailHint: result.emailHint, devCode: result.devCode })
  } catch (e) {
    return serverFailure(req, e)
  }
}

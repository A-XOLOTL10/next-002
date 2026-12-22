import type { NextRequest } from "next/server"
import { finishAppSignIn } from "@/lib/scanner-signin"
import { readBody, scannerJson, serverFailure, text } from "@/lib/scanner-api"
import { clientIp } from "@/lib/rate-limit"

/**
 * POST /api/scanner/signin/verify: one second-step code. Body: { "challenge", "code", "installId" }.
 * Returns { done: false, step, emailHint } when another code is needed, or { done: true, token, device }.
 */
export async function POST(req: NextRequest) {
  const body = await readBody(req)
  if (!body) return scannerJson({ message: "Send JSON with challenge, code and installId." }, 400)
  try {
    const result = await finishAppSignIn(text(body, "challenge", 120), text(body, "code", 40), text(body, "installId", 120), await clientIp())
    if (!result.ok) return scannerJson({ message: result.message }, result.status)
    return scannerJson(result.done ? { done: true, token: result.token, device: result.device } : { done: false, step: result.step, emailHint: result.emailHint })
  } catch (e) {
    return serverFailure(req, e)
  }
}

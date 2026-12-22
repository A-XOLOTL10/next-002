import type { NextRequest } from "next/server"
import { recordAppError } from "@/lib/app-errors"
import { readBody, scannerJson } from "@/lib/scanner-api"
import { LIMITS, clientIp, consumeAttempt } from "@/lib/rate-limit"

const MAX_PER_REPORT = 10

/**
 * POST /api/scanner/errors: the app reports feature errors (network failures, server errors,
 * crashes). No sign-in needed (errors also happen before setup), so it's limited per address,
 * and what's stored is counted per feature and stripped of personal details.
 * Body: { "platform", "appVersion", "errors": [{ "feature", "code", "message" }] }
 */
export async function POST(req: NextRequest) {
  const body = await readBody(req)
  const errors = Array.isArray(body?.errors) ? (body.errors as unknown[]).slice(0, MAX_PER_REPORT) : []
  if (!body || errors.length === 0) return scannerJson({ message: "Send JSON with an errors list." }, 400)
  if (!(await consumeAttempt(`app-errors:${await clientIp()}`, LIMITS.appErrors))) return scannerJson({ message: "Too many reports." }, 429)

  for (const entry of errors) {
    if (!entry || typeof entry !== "object") continue
    const { feature, code, message } = entry as Record<string, unknown>
    await recordAppError({ source: "app", feature, code, message, platform: body.platform, appVersion: body.appVersion })
  }
  return scannerJson({ message: "Recorded." })
}

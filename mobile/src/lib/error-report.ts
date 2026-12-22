import { Platform } from "react-native"
import * as SecureStore from "expo-secure-store"
import { API_URL, APP_VERSION } from "@/lib/config"
import type { AppErrorFeature } from "@/lib/error-features"

// Sends feature errors (lost connections, server errors, crashes) to the website's error log.
// Fire and forget: reporting never gets in the way of checking people in. The same error is sent
// at most once a minute, reports that can't be sent wait (up to 20) and go with the next one, and
// a crash that closes the app is saved and sent when it opens again.

type Pending = { feature: AppErrorFeature; code: string; message: string }

const queue: Pending[] = []
const lastSent = new Map<string, number>()
const DEDUPE_MS = 60 * 1000
const MAX_QUEUE = 20
const CRASH_KEY = "devevent.pendingCrash"
let flushing = false

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : typeof error === "string" ? error : "").slice(0, 300)

function enqueue(items: Pending[]) {
  queue.push(...items)
  queue.splice(0, Math.max(0, queue.length - MAX_QUEUE))
}

/** Sends whatever is waiting. Called after each report and after any successful server call. */
export async function flushErrors(): Promise<void> {
  if (flushing || queue.length === 0) return
  flushing = true
  const batch = queue.splice(0, 10)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const res = await fetch(`${API_URL}/api/scanner/errors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: Platform.OS, appVersion: APP_VERSION, errors: batch }),
      signal: controller.signal,
    })
    // Rejected reports (bad shape, rate limit) are dropped; anything else is tried again later.
    if (!res.ok && res.status !== 400 && res.status !== 429) enqueue(batch)
  } catch {
    enqueue(batch)
  } finally {
    clearTimeout(timer)
    flushing = false
  }
}

/** Records one feature error. Never throws. */
export function reportError(feature: AppErrorFeature, code: string, error?: unknown): void {
  const key = `${feature}:${code}`
  const now = Date.now()
  if (now - (lastSent.get(key) ?? 0) < DEDUPE_MS) return
  lastSent.set(key, now)
  enqueue([{ feature, code, message: messageOf(error) }])
  void flushErrors()
}

/** For the global crash handler: the app may close before a network call finishes, so save it. */
export function saveCrash(error: unknown): void {
  try {
    SecureStore.setItem(CRASH_KEY, JSON.stringify({ feature: "crash", code: "fatal", message: messageOf(error) } satisfies Pending))
  } catch {
    // Nothing more can be done while the app is closing.
  }
}

/** On start-up: send a crash saved by the last run. */
export async function sendSavedCrash(): Promise<void> {
  try {
    const saved = await SecureStore.getItemAsync(CRASH_KEY)
    if (!saved) return
    await SecureStore.deleteItemAsync(CRASH_KEY)
    enqueue([JSON.parse(saved) as Pending])
    await flushErrors()
  } catch {
    // A broken saved report isn't worth more effort.
  }
}

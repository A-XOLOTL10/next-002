import { Platform } from "react-native"
import * as Device from "expo-device"
import { API_URL } from "@/lib/config"
import { errorCode, featureForPath, shouldReport } from "@/lib/error-features"
import { flushErrors, reportError } from "@/lib/error-report"
import { installId } from "@/lib/storage"
import type { Credential, DeviceSummary, ScanResult, ScannerEvent, SignInStep, StaffDevice, StaffPass } from "@/lib/types"

// Calls to the website's /api/scanner routes (lib/scanner.ts and lib/scanner-signin.ts there).

export { API_URL }

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
  /** The server no longer accepts this phone (unlinked, expired, or its account lost access). */
  get signedOut(): boolean {
    return this.status === 401
  }
}

/** A door can't wait forever on a weak signal: give up after this and say so. */
const REQUEST_TIMEOUT_MS = 15_000

async function request<T>(path: string, { token, method = "GET", body }: { token?: string; method?: string; body?: unknown } = {}): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
  } catch (e) {
    // Offline, or timed out (aborted): either way the phone couldn't reach the server.
    reportError(featureForPath(path), errorCode(0, controller.signal.aborted), e)
    throw new ApiError("No connection to the server. Check the phone's internet and try again.", 0)
  } finally {
    clearTimeout(timer)
  }
  const data = (await res.json().catch(() => ({}))) as T & { message?: string }
  if (!res.ok) {
    if (shouldReport(res.status)) reportError(featureForPath(path), errorCode(res.status), data.message)
    throw new ApiError(data.message || `The server answered ${res.status}.`, res.status)
  }
  // The connection works again: send any error reports that were waiting.
  void flushErrors()
  return data
}

const phoneDetails = async () => ({ installId: await installId(), deviceName: Device.deviceName ?? Device.modelName ?? "Phone", platform: Platform.OS })

/** Scanned an admin link code or a staff pass: becomes this phone's credential. */
export async function setUp(code: string): Promise<Credential> {
  const result = await request<{ token: string; device: DeviceSummary }>("/api/scanner/setup", { method: "POST", body: { code, ...(await phoneDetails()) } })
  return { token: result.token, device: result.device }
}

/** Account sign-in, step 1: email and password. The answer says which code comes next. */
export const startSignIn = async (email: string, password: string) =>
  request<SignInStep & { challenge: string; devCode?: string }>("/api/scanner/signin", { method: "POST", body: { email, password, ...(await phoneDetails()) } })

/** Account sign-in, step 2 (and 3): one code. Either the next step, or the phone's credential. */
export const verifySignIn = async (challenge: string, code: string) =>
  request<({ done: false } & SignInStep) | ({ done: true } & Credential)>("/api/scanner/signin/verify", {
    method: "POST",
    body: { challenge, code, installId: await installId() },
  })

export const fetchMe = (token: string) => request<{ device: DeviceSummary; events: ScannerEvent[] }>("/api/scanner/me", { token })

export const unlink = (token: string) => request<{ message: string }>("/api/scanner/me", { token, method: "DELETE" })

export const lookup = (token: string, eventId: string, code: string) =>
  request<ScanResult>("/api/scanner/lookup", { token, method: "POST", body: { eventId, code } })

export const admit = (token: string, eventId: string, code: string) =>
  request<ScanResult>("/api/scanner/admit", { token, method: "POST", body: { eventId, code } })

export const createPass = (token: string, eventId: string, label: string, hours: number) =>
  request<StaffPass>("/api/scanner/passes", { token, method: "POST", body: { eventId, label, hours } })

export const staffDevices = (token: string, eventId: string) =>
  request<{ devices: StaffDevice[] }>(`/api/scanner/devices?eventId=${encodeURIComponent(eventId)}`, { token })

export const revokeDevice = (token: string, id: string) =>
  request<{ message: string }>(`/api/scanner/devices/${encodeURIComponent(id)}`, { token, method: "DELETE" })

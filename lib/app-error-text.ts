// Pure helpers for app error logs (no database, so they're unit-tested on their own).
//
// The error log is about features, not people: messages are stripped of anything that could
// identify someone or unlock something (emails, ticket IDs, tokens, phone numbers) before
// they're stored, and repeats are counted together (see database/app-error.model.ts).

export const APP_ERROR_FEATURES = [
  "startup", // loading the phone's saved setup and events
  "sign_in", // email + password + 2FA in the app
  "setup", // scanning a link code or a staff pass
  "events", // loading the events and counts
  "scan", // looking a ticket up
  "admit", // letting a ticket in
  "staff_pass", // making a staff pass
  "devices", // listing / signing out staff phones
  "camera", // the camera wouldn't start
  "crash", // an unexpected error in the app itself
  "other",
] as const
export type AppErrorFeature = (typeof APP_ERROR_FEATURES)[number]

export const APP_ERROR_FEATURE_LABELS: Record<AppErrorFeature, string> = {
  startup: "App start-up",
  sign_in: "Sign-in (2FA)",
  setup: "Phone setup",
  events: "Loading events",
  scan: "Ticket look-up",
  admit: "Admitting",
  staff_pass: "Staff passes",
  devices: "Managing phones",
  camera: "Camera",
  crash: "App crash",
  other: "Other",
}

export const toFeature = (value: unknown): AppErrorFeature => APP_ERROR_FEATURES.find((f) => f === value) ?? "other"

/** Which app feature a scanner API path belongs to (server errors; the app has the same map). */
export function featureForPath(path: string): AppErrorFeature {
  const route = path.split("?")[0]
  if (route.includes("/signin")) return "sign_in"
  if (route.endsWith("/setup")) return "setup"
  if (route.endsWith("/lookup")) return "scan"
  if (route.endsWith("/admit")) return "admit"
  if (route.endsWith("/passes")) return "staff_pass"
  if (route.includes("/devices")) return "devices"
  if (route.endsWith("/me")) return "events"
  return "other"
}

/** Short machine codes only ("network", "timeout", "http_500", "render_error"). */
export const toErrorCode = (value: unknown): string =>
  typeof value === "string" && /^[a-z0-9_.-]{1,40}$/i.test(value) ? value.toLowerCase() : "unknown"

/** Removes personal details and secrets, collapses whitespace, and keeps it short. */
export function sanitizeErrorText(value: unknown, max = 300): string {
  const text = typeof value === "string" ? value : value instanceof Error ? value.message : ""
  return text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
    .replace(/DEV-[A-Z0-9]{10}/gi, "[ticket]")
    .replace(/DEVEVENT-(LINK|STAFF):\S+/gi, "[setup code]")
    .replace(/Bearer\s+\S+/gi, "Bearer [token]")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[token]")
    .replace(/\+?\d[\d\s()-]{7,}\d/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
}

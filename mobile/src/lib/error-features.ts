// Which app feature a failure belongs to, for the error log (the website's Console > Mobile app >
// App errors). Pure functions, unit-tested in mobile/tests. Mirrors lib/app-error-text.ts on the server.

export type AppErrorFeature = "startup" | "sign_in" | "setup" | "events" | "scan" | "admit" | "staff_pass" | "devices" | "camera" | "crash" | "other"

/** The feature behind a /api/scanner/... call. */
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

/**
 * Whether a failed call is worth reporting. Network failures and server errors are; answers like
 * "wrong code" (401), "expired pass" (410) or "too many tries" (429) are the app working normally.
 */
export const shouldReport = (status: number): boolean => status === 0 || status >= 500

/** The short code stored in the log: "network", "timeout" or "http_<status>". */
export const errorCode = (status: number, timedOut = false): string => (status === 0 ? (timedOut ? "timeout" : "network") : `http_${status}`)

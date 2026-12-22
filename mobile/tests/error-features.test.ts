import { describe, expect, it } from "vitest"
import { errorCode, featureForPath, shouldReport } from "../src/lib/error-features"
import { featureForPath as serverFeatureForPath } from "../../lib/app-error-text"

// Which failures the app reports to the error log, and under which feature.

describe("featureForPath (M-U3)", () => {
  it.each([
    ["/api/scanner/signin", "sign_in"],
    ["/api/scanner/signin/verify", "sign_in"],
    ["/api/scanner/setup", "setup"],
    ["/api/scanner/lookup", "scan"],
    ["/api/scanner/admit", "admit"],
    ["/api/scanner/passes", "staff_pass"],
    ["/api/scanner/devices?eventId=abc", "devices"],
    ["/api/scanner/devices/123", "devices"],
    ["/api/scanner/me", "events"],
    ["/api/something-else", "other"],
  ])("%s -> %s", (path, feature) => {
    expect(featureForPath(path)).toBe(feature)
  })

  it("matches how the server files its own errors (app and website agree)", () => {
    for (const path of ["/api/scanner/signin", "/api/scanner/setup", "/api/scanner/lookup", "/api/scanner/admit", "/api/scanner/passes", "/api/scanner/devices", "/api/scanner/me"]) {
      expect(featureForPath(path)).toBe(serverFeatureForPath(path))
    }
  })
})

describe("what gets reported (M-U4)", () => {
  it("reports lost connections and server errors only", () => {
    expect(shouldReport(0)).toBe(true)
    expect(shouldReport(500)).toBe(true)
    expect(shouldReport(503)).toBe(true)
    for (const normal of [400, 401, 403, 409, 410, 429]) expect(shouldReport(normal)).toBe(false)
  })

  it("names the failure", () => {
    expect(errorCode(0)).toBe("network")
    expect(errorCode(0, true)).toBe("timeout")
    expect(errorCode(502)).toBe("http_502")
  })
})

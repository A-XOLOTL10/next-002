import { describe, expect, it } from "vitest"
import { sanitizeErrorText, toErrorCode, toFeature } from "@/lib/app-error-text"

// The app error log keeps features, not people: nothing personal or secret may be stored.

describe("sanitizeErrorText (W-U3)", () => {
  it("removes email addresses", () => {
    expect(sanitizeErrorText("lookup failed for ada@company.com")).toBe("lookup failed for [email]")
  })

  it("removes ticket IDs", () => {
    expect(sanitizeErrorText("admit DEV-7KQ2M9XA4P failed")).toBe("admit [ticket] failed")
  })

  it("removes setup codes, bearer tokens and long random strings", () => {
    expect(sanitizeErrorText("bad code DEVEVENT-STAFF:abc123")).toBe("bad code [setup code]")
    expect(sanitizeErrorText("Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123")).toBe("Authorization: Bearer [token]")
    expect(sanitizeErrorText("token r2sqBDNHAfZt8uW7Fqyz0jZMkzJmzKjjrAHbF5PEIxA leaked")).toBe("token [token] leaked")
  })

  it("removes phone numbers", () => {
    expect(sanitizeErrorText("call +234 803 000 0000")).toBe("call [number]")
  })

  it("accepts Error objects, ignores other values, and trims to the limit", () => {
    expect(sanitizeErrorText(new Error("  Network   request failed "))).toBe("Network request failed")
    expect(sanitizeErrorText(42)).toBe("")
    expect(sanitizeErrorText("timeout ".repeat(100))).toHaveLength(300)
  })
})

describe("feature and code checks (W-U4)", () => {
  it("only stores known features", () => {
    expect(toFeature("scan")).toBe("scan")
    expect(toFeature("delete_everything")).toBe("other")
  })

  it("only stores short machine codes", () => {
    expect(toErrorCode("HTTP_500")).toBe("http_500")
    expect(toErrorCode("not a code!")).toBe("unknown")
    expect(toErrorCode(undefined)).toBe("unknown")
  })
})

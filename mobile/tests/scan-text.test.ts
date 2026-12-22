import { describe, expect, it } from "vitest"
import { classify, normalizeTyped } from "../src/lib/scan-text"

// What the app does with whatever the camera reads (run from the project root: npm test).

describe("classify (M-U1)", () => {
  it("recognises a ticket QR link and an old ?ticket= link", () => {
    expect(classify("https://next-002.vercel.app/t/DEV-7KQ2M9XA4P")).toEqual({ type: "ticket", code: "DEV-7KQ2M9XA4P" })
    expect(classify("https://site/admin/check-in?ticket=DEV-7KQ2M9XA4P")).toEqual({ type: "ticket", code: "DEV-7KQ2M9XA4P" })
  })

  it("recognises a bare ticket ID in any case", () => {
    expect(classify("dev-7kq2m9xa4p")).toEqual({ type: "ticket", code: "DEV-7KQ2M9XA4P" })
  })

  it("tells admin link codes and staff passes apart", () => {
    expect(classify("DEVEVENT-LINK:abc")).toEqual({ type: "setup", kind: "admin", code: "DEVEVENT-LINK:abc" })
    expect(classify(" DEVEVENT-STAFF:xyz ")).toEqual({ type: "setup", kind: "staff", code: "DEVEVENT-STAFF:xyz" })
  })

  it("treats anything else as unknown (Wi-Fi codes, other sites)", () => {
    expect(classify("WIFI:S:Venue;T:WPA;P:secret;;")).toEqual({ type: "unknown" })
    expect(classify("https://example.com")).toEqual({ type: "unknown" })
  })
})

describe("normalizeTyped (M-U2)", () => {
  it("adds the DEV- prefix and fixes case and spacing", () => {
    expect(normalizeTyped("7kq2 m9xa 4p")).toBe("DEV-7KQ2M9XA4P")
    expect(normalizeTyped("dev 7kq2m9xa4p")).toBe("DEV-7KQ2M9XA4P")
    expect(normalizeTyped("DEV-7KQ2M9XA4P")).toBe("DEV-7KQ2M9XA4P")
  })
})

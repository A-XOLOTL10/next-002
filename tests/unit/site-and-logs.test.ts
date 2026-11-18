import { afterEach, describe, expect, it, vi } from "vitest"
import { siteUrl } from "@/lib/site-url"
import { lagosDay, rangeWindow } from "@/lib/logs-data"

// Links in emails and QR codes (the "invite link is localhost" bug), and the activity log's days.

describe("siteUrl (W-U8)", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("uses NEXT_PUBLIC_BASE_URL without a trailing slash", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://next-002.vercel.app/")
    vi.stubEnv("VERCEL", "")
    expect(siteUrl()).toBe("https://next-002.vercel.app")
  })

  it("replaces a localhost address with the real one on Vercel production", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "http://localhost:3000")
    vi.stubEnv("VERCEL", "1")
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "next-002.vercel.app")
    vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(siteUrl()).toBe("https://next-002.vercel.app")
  })

  it("keeps localhost when running on your own computer", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "http://localhost:3000")
    vi.stubEnv("VERCEL", "")
    expect(siteUrl()).toBe("http://localhost:3000")
  })
})

describe("activity log days (W-U9)", () => {
  it("buckets by Lagos calendar day, not UTC", () => {
    // 23:30 UTC on 1 March is 00:30 on 2 March in Lagos (UTC+1).
    expect(lagosDay(new Date("2026-03-01T23:30:00Z"))).toBe("2026-03-02")
  })

  it("'Today' starts at Lagos midnight", () => {
    const now = new Date("2026-03-02T10:00:00Z")
    const { start, end } = rangeWindow({ range: "today" }, now)
    expect(start.toISOString()).toBe("2026-03-01T23:00:00.000Z")
    expect(end).toBe(now)
  })

  it("a custom range includes the whole last day", () => {
    const { start, end } = rangeWindow({ range: "custom", from: "2026-03-01", to: "2026-03-03" })
    expect(start.toISOString()).toBe("2026-02-28T23:00:00.000Z")
    expect(end.toISOString()).toBe("2026-03-03T23:00:00.000Z")
    expect(lagosDay(new Date(end.getTime() - 1))).toBe("2026-03-03")
  })
})

import { describe, expect, it } from "vitest"
import { maskEmail, ticketIdFrom } from "@/lib/ticket-codes"

// What the scanner API accepts as a ticket, and what door staff see of a guest's email.

describe("ticketIdFrom (W-U1)", () => {
  it("reads the ticket ID from a ticket QR link", () => {
    expect(ticketIdFrom("https://next-002.vercel.app/t/DEV-7KQ2M9XA4P")).toBe("DEV-7KQ2M9XA4P")
  })

  it("reads old ?ticket= links still printed on early tickets", () => {
    expect(ticketIdFrom("https://site/admin/check-in?ticket=DEV-7KQ2M9XA4P")).toBe("DEV-7KQ2M9XA4P")
  })

  it("accepts a typed ID in any case, with spaces around it", () => {
    expect(ticketIdFrom("  dev-7kq2m9xa4p ")).toBe("DEV-7KQ2M9XA4P")
  })

  it("decodes URL-encoded IDs", () => {
    expect(ticketIdFrom("https://site/t/DEV%2D7KQ2M9XA4P")).toBe("DEV-7KQ2M9XA4P")
  })

  it.each(["", "hello", "DEV-123", "DEV-7KQ2M9XA4PX", "https://site/t/%E0%A4%A", "DEVEVENT-STAFF:abc"])("rejects %j", (input) => {
    expect(ticketIdFrom(input)).toBeNull()
  })
})

describe("maskEmail (W-U2)", () => {
  it("keeps the first letter and the domain only", () => {
    expect(maskEmail("ada@company.com")).toBe("a***@company.com")
  })

  it("never shows more than one character of the name", () => {
    expect(maskEmail("x@y.ng")).toBe("x***@y.ng")
  })
})

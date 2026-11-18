import { randomBytes } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import { currentStep, totpAt } from "../support/totp"

// Two-step verification and stored secrets (used by website and app sign-in alike).

let crypto: typeof import("@/lib/crypto")

beforeAll(async () => {
  process.env.DOCUMENT_ENCRYPTION_KEY = randomBytes(32).toString("base64")
  crypto = await import("@/lib/crypto")
})

describe("authenticator codes (W-U6)", () => {
  it("accepts the current code and returns its time step", () => {
    const secret = crypto.newTotpSecret()
    const step = currentStep()
    expect(crypto.verifyTotp(secret, totpAt(secret, step))).toBe(step)
  })

  it("allows one step of clock drift either side, but not two", () => {
    const secret = crypto.newTotpSecret()
    const step = currentStep()
    expect(crypto.verifyTotp(secret, totpAt(secret, step - 1))).toBe(step - 1)
    expect(crypto.verifyTotp(secret, totpAt(secret, step + 1))).toBe(step + 1)
    expect(crypto.verifyTotp(secret, totpAt(secret, step - 3))).toBeNull()
  })

  it("refuses a code from a step already used (no replay)", () => {
    const secret = crypto.newTotpSecret()
    const step = currentStep()
    expect(crypto.verifyTotp(secret, totpAt(secret, step), step)).toBeNull()
  })

  it("refuses anything that isn't 6 digits", () => {
    const secret = crypto.newTotpSecret()
    expect(crypto.verifyTotp(secret, "12345")).toBeNull()
    expect(crypto.verifyTotp(secret, "abcdef")).toBeNull()
  })
})

describe("passwords and secrets (W-U7)", () => {
  it("hashes passwords so only the right one verifies", async () => {
    const hash = await crypto.hashPassword("Amber-Quarry-Lantern-42")
    expect(hash).not.toContain("Amber")
    expect(await crypto.verifyPassword("Amber-Quarry-Lantern-42", hash)).toBe(true)
    expect(await crypto.verifyPassword("amber-quarry-lantern-42", hash)).toBe(false)
    expect(await crypto.verifyPassword("anything", undefined)).toBe(false)
  })

  it("encrypts authenticator secrets so they read back only with the key", () => {
    const sealed = crypto.encryptString("JBSWY3DPEHPK3PXP")
    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP")
    expect(crypto.decryptString(sealed)).toBe("JBSWY3DPEHPK3PXP")
    const [iv, tag, data] = sealed.split(".")
    const tampered = [iv, tag, Buffer.from("x" + Buffer.from(data, "base64").toString("latin1"), "latin1").toString("base64")].join(".")
    expect(() => crypto.decryptString(tampered)).toThrow()
  })

  it("normalizes backup codes however they're typed", () => {
    expect(crypto.normalizeBackupCode(" 4K7Q-M2X9 ")).toBe("4k7qm2x9")
  })
})

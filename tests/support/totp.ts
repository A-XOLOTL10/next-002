import { createHmac } from "node:crypto"

// Authenticator codes for tests, computed the way an authenticator app does (RFC 6238, SHA-1,
// 6 digits, 30 seconds), independently of lib/crypto.ts, so the tests check its implementation.

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

function base32Decode(text: string): Buffer {
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of text.toUpperCase().replace(/=+$/, "")) {
    const index = BASE32.indexOf(char)
    if (index < 0) continue
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export const currentStep = (): number => Math.floor(Date.now() / 30_000)

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest()
  const offset = hmac[hmac.length - 1] & 0xf
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}

/**
 * A code from a 30-second window that hasn't been used yet for this secret (the server refuses a
 * code twice). Waits for the next window when needed, so call it right before using the code.
 */
const lastUsed = new Map<string, number>()
export async function freshTotp(secret: string): Promise<string> {
  while (currentStep() <= (lastUsed.get(secret) ?? -1)) await new Promise((r) => setTimeout(r, 1000))
  const step = currentStep()
  lastUsed.set(secret, step)
  return totpAt(secret, step)
}

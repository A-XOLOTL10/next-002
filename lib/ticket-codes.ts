import { TICKET_ID_PATTERN } from "../database/ticket.constants"

// Pure helpers for ticket IDs and what door staff see (no database, so they're unit-tested on
// their own). Used by the scanner API (lib/scanner.ts).

/** "j***@gmail.com": enough for door staff to match a person, without handing them the address. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@")
  return `${local.slice(0, 1)}***@${domain ?? ""}`
}

/** A ticket ID from whatever was scanned or typed: a /t/DEV-... link, an old ?ticket= link, or the ID itself. */
export function ticketIdFrom(input: string): string | null {
  const raw = (input.match(/ticket=([\w%-]+)/)?.[1] ?? input.match(/\/t\/([\w%-]+)/)?.[1] ?? input).trim()
  let id: string
  try {
    id = decodeURIComponent(raw).toUpperCase()
  } catch {
    return null
  }
  return TICKET_ID_PATTERN.test(id) ? id : null
}

import ConfirmAction from "@/components/admin/ConfirmAction"
import { revokeDeviceAction } from "@/lib/actions/scanner.actions"
import type { DeviceRow } from "@/lib/scanner"

const formatWhen = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(iso))

const KIND_LABEL = { admin: "Admin", host: "Host", staff: "Staff" } as const

/** Phones signed in to the scanner app, account phones first, with "Unlink" where allowed. */
export default function DevicesTable({ devices }: { devices: DeviceRow[] }) {
  if (devices.length === 0) return <p className="text-light-200 text-sm">No phones are signed in.</p>
  const sorted = [...devices.filter((d) => d.kind !== "staff"), ...devices.filter((d) => d.kind === "staff")]
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-dark-200 border-b">
            <tr>
              <th className="py-2 pr-4">Type</th>
              <th className="py-2 pr-4">Who</th>
              <th className="py-2 pr-4">Phone</th>
              <th className="py-2 pr-4">Event</th>
              <th className="py-2 pr-4">Last used</th>
              <th className="py-2 pr-4">Works until</th>
              <th className="py-2 text-right">Unlink</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => (
              <tr key={d.id} className="border-dark-200 border-b align-top">
                <td className="py-2 pr-4">{d.kind === "staff" ? KIND_LABEL.staff : <span className="text-primary font-semibold">{KIND_LABEL[d.kind]}</span>}</td>
                <td className="py-2 pr-4">
                  {d.name}
                  {d.issuedBy && <span className="text-light-200 block text-xs">pass from {d.issuedBy}</span>}
                </td>
                <td className="py-2 pr-4">{d.deviceName}{d.platform ? ` (${d.platform})` : ""}</td>
                <td className="py-2 pr-4">{d.kind === "admin" ? "Any live event" : d.kind === "host" ? "Their own events" : (d.eventTitle ?? "—")}</td>
                <td className="py-2 pr-4">{formatWhen(d.lastSeenAt)}</td>
                <td className="py-2 pr-4">{formatWhen(d.expiresAt)}</td>
                <td className="py-2 text-right">
                  {d.canRevoke && (
                    <ConfirmAction
                      action={revokeDeviceAction.bind(null, d.id)}
                      label="Unlink"
                      tone="danger"
                      title={`Unlink ${d.kind === "staff" ? `${d.name}'s staff phone` : `${d.name}'s phone`}?`}
                      description="The app on that phone stops working at its next scan and goes back to the setup screen. Tickets it already admitted stay admitted."
                      confirmLabel="Unlink"
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-light-200 text-xs">Times are West Africa Time.</p>
    </div>
  )
}

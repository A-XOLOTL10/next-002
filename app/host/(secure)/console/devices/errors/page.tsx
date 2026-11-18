import Link from "next/link"
import AdminNav from "@/components/admin/AdminNav"
import { requireAdmin } from "@/lib/auth"
import { getAppErrorSummary } from "@/lib/app-errors"
import { APP_ERROR_FEATURE_LABELS } from "@/lib/app-error-text"
import { APP_ERROR_RETENTION_DAYS } from "@/database/app-error.model"

// Depends on the signed-in account, so it waits for its data (behind the session loader).
export const instant = false

const DAYS = 14

const formatWhen = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(iso))

/** What each error code usually means, in plain words, for the codes the app and server send. */
const CODE_HINTS: Record<string, string> = {
  network: "The phone couldn't reach the server (no signal or Wi-Fi at the venue).",
  timeout: "The server took more than 15 seconds to answer (weak signal, or the server is slow).",
  server_error: "The server hit an unexpected error. Check the Vercel logs at the time shown.",
  render_error: "A screen in the app crashed; the user saw \"Something went wrong\".",
  js_error: "An unexpected error in the app's code.",
  fatal: "The app crashed and closed.",
  mount_error: "The camera wouldn't start (in use by another app, or blocked).",
}

/**
 * Console > Mobile app > App errors: what's going wrong in the scanner app, by feature. Counts
 * only (not who): the app and the server report failures such as lost connections, server
 * errors and crashes, stripped of personal details.
 */
export default async function AppErrorsPage() {
  await requireAdmin()
  const { rows, total, byDay } = await getAppErrorSummary(DAYS)
  const peak = Math.max(1, ...byDay.map((d) => d.count))

  return (
    <>
      <AdminNav />
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">Scanner app errors</h1>
        <p className="text-light-100 max-w-3xl text-sm">
          Failures in the DevEvent Scanner app and its server routes over the last {DAYS} days, grouped by feature. Only counts and a sample message
          are kept (emails, ticket IDs and codes are removed), for {APP_ERROR_RETENTION_DAYS} days. A wrong code or an expired pass isn&apos;t an
          error; these are things that shouldn&apos;t happen. <Link href="/host/console/devices" className="underline">Back to Mobile app</Link>
        </p>
      </div>

      <section className="bg-dark-100 border-dark-200 flex flex-col gap-3 rounded-[10px] border p-4">
        <h2 className="text-lg font-semibold">{total} error(s) in {DAYS} days</h2>
        {byDay.length > 0 && (
          <div className="flex h-24 items-end gap-1" aria-label="Errors per day">
            {byDay.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${d.count}`}>
                <div className="bg-primary/70 w-full rounded-t" style={{ height: `${Math.max(4, (d.count / peak) * 72)}px` }} />
                <span className="text-light-200 text-[10px]">{d.day.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {rows.length === 0 ? (
        <p className="text-light-200">No errors reported. The app is working as expected.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-dark-200 border-b">
              <tr>
                <th className="py-2 pr-4">Feature</th>
                <th className="py-2 pr-4">Error</th>
                <th className="py-2 pr-4">Count</th>
                <th className="py-2 pr-4">Last seen</th>
                <th className="py-2 pr-4">Where</th>
                <th className="py-2">Example</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.feature}-${r.code}-${r.source}`} className="border-dark-200 border-b align-top">
                  <td className="py-2 pr-4 font-semibold">{APP_ERROR_FEATURE_LABELS[r.feature]}</td>
                  <td className="py-2 pr-4">
                    <span className="font-mono">{r.code}</span>
                    {CODE_HINTS[r.code] && <span className="text-light-200 block text-xs">{CODE_HINTS[r.code]}</span>}
                  </td>
                  <td className="py-2 pr-4 text-lg font-bold">{r.count}</td>
                  <td className="py-2 pr-4">{formatWhen(r.lastAt)}</td>
                  <td className="py-2 pr-4">
                    {r.source === "server" ? "Server" : `App (${r.platforms.join(", ")})`}
                    {r.source === "app" && <span className="text-light-200 block text-xs">v{r.versions.join(", v")}</span>}
                  </td>
                  <td className="text-light-200 py-2 text-xs break-words">{r.message || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

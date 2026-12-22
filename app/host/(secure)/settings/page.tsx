import HostNav from "@/components/host/HostNav"
import AccountSettings from "@/components/account/AccountSettings"
import ConfirmAction from "@/components/admin/ConfirmAction"
import PasswordInput from "@/components/auth/PasswordInput"
import Link from "next/link"
import DevicesTable from "@/components/admin/DevicesTable"
import { StaffPassForm } from "@/components/admin/ScannerSetup"
import { actorOf, requireHost } from "@/lib/auth"
import { listDevices, liveEventsForScanning } from "@/lib/scanner"
import { getMySessions } from "@/lib/session-data"
import { deleteAccountAction } from "@/lib/actions/host.actions"

// Depends on the signed-in account, so it waits for its data (behind the session loader).
export const instant = false

export default async function HostSettingsPage() {
  const session = await requireHost()
  const [sessions, phones, events] = await Promise.all([
    getMySessions(session.user.id, session.sessionId),
    listDevices(actorOf(session)!),
    liveEventsForScanning(40, session.user.id),
  ])

  return (
    <>
      <HostNav />
      <h1 className="text-3xl font-bold">Settings</h1>
      <p className="text-light-100 text-sm">Signed in as {session.user.email}</p>

      <AccountSettings sessions={sessions} hasPassword={session.user.hasPassword} />

      <section className="bg-dark-100 border-dark-200 flex flex-col gap-4 rounded-[10px] border p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-xl font-semibold">Scanner app</h2>
          <Link href="/scanner-app" className="admin-button px-3 py-1.5 text-sm">Download the app</Link>
        </div>
        <p className="text-light-200 text-sm">
          Check your guests in at the door with the DevEvent Scanner app. Sign in to it with your email and password, then a code: from your
          authenticator app if you have one, otherwise a code we email you.
          {!session.user.hasPassword && " You signed up with Google or GitHub, so add a password above first."} Your phone can check in your own
          events only. For door staff, make a staff pass below and they scan it with their own phone.
        </p>
        <h3 className="font-semibold">Give door staff a pass</h3>
        <StaffPassForm events={events} />
        <h3 className="font-semibold">Signed-in phones</h3>
        <DevicesTable devices={phones} />
      </section>

      <section className="flex flex-col gap-3 rounded-[10px] border border-red-400/30 p-5">
        <h2 className="text-xl font-semibold text-red-400">Close your host account</h2>
        <p className="text-light-100 text-sm">
          Your live events are cancelled and everyone who booked is emailed. Your personal details are removed from the account
          straight away; verification documents are kept for 12 months in case of a dispute, then deleted.
        </p>
        <div>
          <ConfirmAction
            action={deleteAccountAction}
            label="Close my account"
            tone="danger"
            title="Close your account for good?"
            description="This cancels your live events (attendees are emailed) and signs you out everywhere. It can't be undone."
            confirmLabel="Close my account"
            typeToConfirm="DELETE"
          >
            {session.user.hasPassword && (
              <label className="flex flex-col gap-2 text-sm">
                <span className="font-semibold">Your password</span>
                <PasswordInput name="password" autoComplete="current-password" required />
              </label>
            )}
          </ConfirmAction>
        </div>
      </section>
    </>
  )
}

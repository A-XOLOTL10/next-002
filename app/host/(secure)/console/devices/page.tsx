import Link from "next/link"
import AdminNav from "@/components/admin/AdminNav"
import ConfirmAction from "@/components/admin/ConfirmAction"
import DevicesTable from "@/components/admin/DevicesTable"
import { LinkPhoneForm, StaffPassForm } from "@/components/admin/ScannerSetup"
import { actorOf, requireAdmin } from "@/lib/auth"
import { listDevices, liveEventsForScanning } from "@/lib/scanner"
import { revokeAllStaffAction } from "@/lib/actions/scanner.actions"

// Depends on the signed-in account, so it waits for its data (behind the session loader).
export const instant = false

/**
 * Console > Mobile app: get an admin's own phone into the DevEvent Scanner app, hand out staff
 * passes for door staff, and see or unlink every phone that can check tickets in.
 */
export default async function ScannerDevicesPage() {
  const session = await requireAdmin()
  const [devices, events] = await Promise.all([listDevices(actorOf(session)!), liveEventsForScanning()])
  const staffPhones = devices.filter((d) => d.kind === "staff")

  return (
    <>
      <AdminNav />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-3xl flex-col gap-1">
          <h1 className="text-3xl font-bold">Mobile app</h1>
          <p className="text-light-100 text-sm">
            The DevEvent Scanner app checks visitors in at the door: it scans ticket QR codes (or takes a typed DEV- ticket ID) and shows at once
            whether the guest is VIP or regular and which tag to give them. Bookings still happen on this website.
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/scanner-app" className="font-semibold hover:underline">Download the app</Link>
          <Link href="/host/console/devices/errors" className="font-semibold hover:underline">App errors</Link>
        </div>
      </div>

      <section className="bg-dark-100 border-dark-200 flex flex-col gap-3 rounded-[10px] border p-4">
        <h2 className="text-xl font-semibold">1. Your own phone</h2>
        <p className="text-light-200 text-sm">
          In the app, choose <strong>Sign in</strong> and use your email, password and authenticator code, just like this website (a phone you
          haven&apos;t used before also gets a code by email). Or link it here: enter your authenticator code and scan the code with &quot;Link with a
          code from the website&quot;. Either way it gets your admin access (any live event, staff passes), is locked by your phone&apos;s
          fingerprint, face or passcode, lasts 30 days, and you and the super admin are emailed. Never hand this phone to door staff: give them a
          staff pass instead.
        </p>
        <LinkPhoneForm />
      </section>

      <section className="bg-dark-100 border-dark-200 flex flex-col gap-3 rounded-[10px] border p-4">
        <h2 className="text-xl font-semibold">2. Give door staff a pass</h2>
        <p className="text-light-200 text-sm">
          A staff pass turns a staff member&apos;s phone into a scanner for <strong>one event</strong>. It isn&apos;t an account: there&apos;s no
          password, email or setting on it, it can only look up and admit tickets, and it shows guests&apos; emails partly hidden. It stops working when
          it runs out, when you unlink it below, or if whoever made it loses access. A phone signed in to an account can&apos;t use a staff pass. You
          can also make passes from your phone in the app. Hosts can make passes for their own events.
        </p>
        <StaffPassForm events={events} />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Signed-in phones</h2>
          {staffPhones.length > 0 && (
            <ConfirmAction
              action={revokeAllStaffAction}
              label="Sign out all staff phones"
              tone="danger"
              title="Sign out every staff phone?"
              description="Every staff phone, for every event, stops working immediately. Admin and host phones stay signed in. Staff will need new passes."
              confirmLabel="Sign them all out"
            />
          )}
        </div>
        <DevicesTable devices={devices} />
      </section>
    </>
  )
}

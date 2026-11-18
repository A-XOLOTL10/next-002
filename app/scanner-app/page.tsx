import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "DevEvent Scanner app | DevEvent",
  description: "Check visitors in at the door: scan tickets, see VIP or regular at a glance.",
}

// Where the installable app lives once it's built with Expo (see docs/MOBILE_SETUP.md): an .apk
// link from an EAS build for Android, and a TestFlight or App Store link for iPhone. Set in Vercel
// and redeploy; until then the buttons say the download is coming.
const ANDROID_URL = process.env.SCANNER_ANDROID_URL?.trim() || null
const IOS_URL = process.env.SCANNER_IOS_URL?.trim() || null

const Download = ({ href, label, note }: { href: string | null; label: string; note: string }) =>
  href ? (
    <a href={href} className="admin-button flex flex-col items-center px-5 py-3 text-center" rel="noopener noreferrer">
      <span className="text-base">{label}</span>
      <span className="text-xs font-normal">{note}</span>
    </a>
  ) : (
    <span className="border-dark-200 text-light-200 flex flex-col items-center rounded-[6px] border px-5 py-3 text-center" aria-disabled="true">
      <span className="text-base font-semibold">{label}</span>
      <span className="text-xs">Coming soon</span>
    </span>
  )

/**
 * The DevEvent Scanner app: download buttons and how it works. Public, because door staff
 * (who have no account) install it too.
 */
export default function ScannerAppPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-10">
      <section className="flex flex-col gap-4">
        <p className="text-primary text-sm font-semibold tracking-wide uppercase">For event entrances</p>
        <h1 className="text-4xl font-bold">DevEvent Scanner</h1>
        <p className="text-light-100 text-lg">
          Check visitors in at the door with a phone. Scan a ticket&apos;s QR code (or type its DEV- ticket ID) and the app shows at once whether the
          guest is <strong className="text-amber-300">VIP</strong> or <strong className="text-primary">Regular</strong>, what to hand them, and lets
          them in. Each ticket works once. Visitors still book on this website.
        </p>
        <div className="flex flex-wrap gap-3">
          <Download href={ANDROID_URL} label="Download for Android" note="Install file (.apk)" />
          <Download href={IOS_URL} label="Get it for iPhone" note="TestFlight / App Store" />
          <a href="/api/scanner-app/source" className="border-dark-200 hover:border-primary flex flex-col items-center rounded-[6px] border px-5 py-3 text-center">
            <span className="text-base font-semibold">App source code (.zip)</span>
            <span className="text-light-200 text-xs">For developers · sign-in needed</span>
          </a>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          {
            who: "Admins",
            how: "Sign in in the app with your email, password and authenticator code, exactly as on the website (a new phone also gets a code by email). Or link it from Console, Mobile app.",
            can: "Check in any live event, give staff passes, sign staff phones out.",
          },
          {
            who: "Hosts",
            how: "Sign in in the app with your email and password, then a code: from your authenticator app if you have one, otherwise one we email you.",
            can: "Check in your own events, give staff passes for them.",
          },
          {
            who: "Door staff",
            how: "No account. Scan the staff pass an admin or host shows you, with your own phone.",
            can: "Check in that one event until the pass runs out. Guests' emails are partly hidden.",
          },
        ].map((card) => (
          <div key={card.who} className="bg-dark-100 border-dark-200 flex flex-col gap-2 rounded-[10px] border p-4 text-sm">
            <h2 className="text-lg font-semibold">{card.who}</h2>
            <p><span className="text-light-200">Get started: </span>{card.how}</p>
            <p><span className="text-light-200">Can: </span>{card.can}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-semibold">At the door</h2>
        <ol className="text-light-100 list-decimal space-y-2 pl-6">
          <li>Open the app and check the event at the top is the right one (admins can change it).</li>
          <li>Point the camera at the guest&apos;s QR code, or type the DEV- ticket ID from their email.</li>
          <li>Read the big band: <strong className="text-amber-300">VIP</strong> or <strong className="text-primary">REGULAR</strong> (hand over the tag shown), or a red problem such as ALREADY USED or WRONG EVENT. Amber TRY AGAIN means the phone couldn&apos;t check the ticket, not that it&apos;s bad.</li>
          <li>Press <strong>Admit</strong>. The ticket can&apos;t be used again, on any phone. The app is ready for the next guest in a few seconds.</li>
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-semibold">Installing</h2>
        <ul className="text-light-100 list-disc space-y-2 pl-6">
          <li><strong>Android:</strong> tap &quot;Download for Android&quot;, open the downloaded file, and allow your browser to install apps if your phone asks.</li>
          <li><strong>iPhone:</strong> tap &quot;Get it for iPhone&quot; and follow TestFlight&apos;s steps (install TestFlight first if asked).</li>
          <li>Allow the camera when the app asks. Account phones need a screen lock (passcode, fingerprint or face), which the app uses to protect admin and host access.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-semibold">Keeping it safe</h2>
        <ul className="text-light-100 list-disc space-y-2 pl-6">
          <li>Every account sign-in in the app needs a second step (authenticator or emailed code), and you&apos;re emailed when a phone signs in.</li>
          <li>The app has no account settings: passwords and two-step verification are only changed on this website.</li>
          <li>A phone signed in to an account can&apos;t take a staff pass, so nobody needs to hand their own phone to door staff.</li>
          <li>Lost a phone? Unlink it on the website (hosts: Settings; admins: Console, Mobile app). It stops at its next scan.</li>
        </ul>
        <p className="text-light-200 text-sm">
          Hosts and admins: manage phones and staff passes in <Link href="/host/settings" className="underline">Settings</Link> or the{" "}
          <Link href="/host/console/devices" className="underline">console</Link>.
        </p>
      </section>
    </div>
  )
}

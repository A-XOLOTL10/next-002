import { Alert } from "react-native"
import { router } from "expo-router"
import { Body, Button, Card, Screen, useGuard } from "@/components/ui"
import { API_URL } from "@/lib/api"
import { useSession } from "@/lib/session"
import { isAccountKind } from "@/lib/types"

const formatTime = (iso: string): string => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })

const ROLE_TEXT = {
  admin: { title: "Admin", can: "Can check in any live event and hand out staff passes." },
  host: { title: "Host", can: "Can check in your own events and hand out staff passes for them." },
} as const

/**
 * About this phone. Deliberately has no account settings (password, email, two-factor): those
 * exist only on the website, so a phone at the door can never be used to change them.
 */
export default function Menu() {
  const guard = useGuard()
  const session = useSession()
  if (guard) return guard
  const device = session.credential!.device
  const isAccount = isAccountKind(device.kind)

  const confirmSignOut = () =>
    Alert.alert(
      isAccount ? "Sign this phone out?" : "Reset this phone?",
      isAccount ? "Your account is signed out of this phone. You can sign in again any time." : "This phone stops being a scanner. You'll need a new staff pass to use it again.",
      [
        { text: "Cancel", style: "cancel" },
        { text: isAccount ? "Sign out" : "Reset", style: "destructive", onPress: () => void session.signOut(isAccount ? "This phone was signed out." : "This phone was reset.") },
      ],
    )

  return (
    <Screen>
      <Card>
        {device.kind === "staff" ? (
          <>
            <Body style={{ fontWeight: "700", fontSize: 18 }}>Staff: {device.name}</Body>
            <Body muted>Can check in &quot;{device.eventTitle}&quot; only. Pass from {device.issuedBy}.</Body>
          </>
        ) : (
          <>
            <Body style={{ fontWeight: "700", fontSize: 18 }}>{ROLE_TEXT[device.kind].title}: {device.name}</Body>
            <Body muted>{ROLE_TEXT[device.kind].can}</Body>
          </>
        )}
        <Body muted>Works until {formatTime(device.expiresAt)}</Body>
        <Body muted>Server: {API_URL.replace(/^https?:\/\//, "")}</Body>
      </Card>

      {isAccount && (
        <>
          <Button label="Give a staff member a pass" onPress={() => router.push("/pass")} disabled={!session.event} />
          <Button label="Staff phones for this event" variant="secondary" onPress={() => router.push("/staff")} disabled={!session.event} />
          <Button
            label="Lock account access now"
            variant="secondary"
            onPress={() => {
              session.lock()
              router.replace("/unlock")
            }}
          />
        </>
      )}

      <Body muted>
        {isAccount
          ? "Never hand this phone to door staff: give them a staff pass for their own phone. Passwords and two-step verification are only changed on the website."
          : "This phone only checks tickets in. It has no account, password or settings to change."}
      </Body>
      <Button label={isAccount ? "Sign this phone out" : "Reset this phone"} variant="danger" onPress={confirmSignOut} />
    </Screen>
  )
}

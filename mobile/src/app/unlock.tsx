import { useState } from "react"
import { Alert } from "react-native"
import { Redirect, router } from "expo-router"
import { Body, Button, ErrorText, Loading, Screen, Title } from "@/components/ui"
import { useSession } from "@/lib/session"

/** Admin and host phones open here: the owner's fingerprint, face or passcode unlocks account access. */
export default function Unlock() {
  const session = useSession()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session.status === "loading") return <Loading />
  if (session.status === "signed-out") return <Redirect href="/setup" />
  if (!session.locked) return <Redirect href="/scan" />

  const unlock = async () => {
    setBusy(true)
    setError(null)
    const ok = await session.unlock()
    setBusy(false)
    if (ok) router.replace("/scan")
    else setError("Not unlocked. Only the phone's owner can open account access.")
  }

  // Signing out is always allowed: it only takes access away.
  const confirmSignOut = () =>
    Alert.alert("Sign this phone out?", "Your account is signed out of this phone. You can sign in again any time.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void session.signOut("This phone was signed out.") },
    ])

  return (
    <Screen>
      <Title>Account access is locked</Title>
      <Body muted>Signed in as {session.credential?.device.name}. Unlock with this phone&apos;s fingerprint, face or passcode.</Body>
      <Button label="Unlock" onPress={() => void unlock()} busy={busy} />
      <ErrorText message={error} />
      <Button label="Sign this phone out" variant="danger" onPress={confirmSignOut} />
    </Screen>
  )
}

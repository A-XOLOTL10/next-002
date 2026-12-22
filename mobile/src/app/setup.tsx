import { Pressable, Text } from "react-native"
import { Redirect, router } from "expo-router"
import { Body, Button, Card, Loading, Screen, Title } from "@/components/ui"
import { useSession } from "@/lib/session"
import { colors } from "@/theme"

/** First screen on a new phone: who is setting it up. */
export default function Setup() {
  const session = useSession()
  if (session.status === "loading") return <Loading />
  if (session.status === "ready") return <Redirect href="/" />

  return (
    <Screen>
      <Title>Check visitors in</Title>
      <Body muted>
        Scan tickets at the entrance. The app tells you straight away whether each guest is VIP or regular and what to hand them. Visitors book on the
        DevEvent website; this app is only for the door.
      </Body>
      {session.notice && (
        <Card style={{ borderColor: colors.warning }}>
          <Body>{session.notice}</Body>
        </Card>
      )}

      <Card>
        <Body style={{ fontWeight: "700", fontSize: 18 }}>I&apos;m door staff</Body>
        <Body muted>Scan the staff pass your admin or host shows you. Your phone can then check in that one event until the pass runs out. No account needed.</Body>
        <Button label="Scan staff pass" onPress={() => router.push({ pathname: "/link", params: { kind: "staff" } })} />
      </Card>

      <Card>
        <Body style={{ fontWeight: "700", fontSize: 18 }}>I&apos;m an admin or host</Body>
        <Body muted>
          Sign in with your website email and password, then your authenticator code (or a code we email you). Only on your own phone: it&apos;s
          protected by your fingerprint, face or passcode.
        </Body>
        <Button label="Sign in" variant="secondary" onPress={() => router.push("/signin")} />
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/link", params: { kind: "admin" } })} hitSlop={8}>
          <Text style={{ color: colors.primary, fontSize: 15, fontWeight: "600" }}>Admins: link with a code from the website instead</Text>
        </Pressable>
      </Card>
    </Screen>
  )
}

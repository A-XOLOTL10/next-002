import { useEffect, useState } from "react"
import { TextInput } from "react-native"
import { Redirect, router } from "expo-router"
import * as Haptics from "expo-haptics"
import { Body, Button, Card, ErrorText, Loading, Screen, Title, styles } from "@/components/ui"
import { ApiError, startSignIn, unlink, verifySignIn } from "@/lib/api"
import { confirmOwner, phoneHasLock } from "@/lib/lock"
import { useSession } from "@/lib/session"
import type { SignInStep } from "@/lib/types"
import { colors } from "@/theme"

const STEP_TEXT = {
  totp: { label: "Code from your authenticator app", hint: "The 6-digit code in Google Authenticator (or similar). A backup code works too." },
  email: { label: "Code we emailed you", hint: "We sent a 6-digit code to " },
} as const

const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.")

/**
 * Account sign-in for admins and hosts, with the same two steps as the website: email and
 * password, then the authenticator code (and a code by email on a phone not used before; hosts
 * without an authenticator always get the emailed code).
 */
export default function SignIn() {
  const session = useSession()
  const [hasLock, setHasLock] = useState<boolean | null>(null)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [challenge, setChallenge] = useState<string | null>(null)
  const [step, setStep] = useState<SignInStep | null>(null)
  const [devCode, setDevCode] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Account access must sit behind the phone's own lock.
  useEffect(() => {
    void phoneHasLock().then(setHasLock)
  }, [])

  if (session.status === "loading" || hasLock === null) return <Loading />
  if (session.status === "ready") return <Redirect href="/" />

  if (!hasLock) {
    return (
      <Screen>
        <Body>
          Set a screen lock (passcode, fingerprint or face) on this phone first. Signing in to an account is only allowed on a phone that locks, so
          nobody else can use it if it&apos;s lost or left on a desk.
        </Body>
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    )
  }

  const submitPassword = async () => {
    setBusy(true)
    setError(null)
    try {
      const started = await startSignIn(email.trim(), password)
      setChallenge(started.challenge)
      setStep({ step: started.step, emailHint: started.emailHint })
      setDevCode(started.devCode ?? null)
      setPassword("")
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async () => {
    if (!challenge) return
    setBusy(true)
    setError(null)
    try {
      const result = await verifySignIn(challenge, code.trim())
      setCode("")
      if (!result.done) {
        setStep({ step: result.step, emailHint: result.emailHint })
        return
      }
      if (!(await confirmOwner("Confirm this is your phone"))) {
        // Not confirmed by the phone's owner: undo the sign-in straight away.
        await unlink(result.token).catch(() => undefined)
        startOver("Signing in was cancelled.")
        return
      }
      await session.completeSetup({ token: result.token, device: result.device })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      router.replace("/scan")
    } catch (e) {
      // An expired or used-up sign-in can't continue: start from the password again.
      if (e instanceof ApiError && (e.status === 410 || e.status === 429)) startOver(e.message)
      else setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  const startOver = (message: string) => {
    setChallenge(null)
    setStep(null)
    setDevCode(null)
    setCode("")
    setError(message)
  }

  if (step && challenge) {
    const text = STEP_TEXT[step.step]
    return (
      <Screen>
        <Title>Confirm it&apos;s you</Title>
        <Body>{text.label}</Body>
        <Body muted>{step.step === "email" ? `${text.hint}${step.emailHint}. It expires in 10 minutes.` : text.hint}</Body>
        {devCode && step.step === "email" && (
          <Card style={{ borderColor: colors.warning }}>
            <Body>Development server without email: the code is {devCode}</Body>
          </Card>
        )}
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder={step.step === "totp" ? "123456" : "6-digit code"}
          placeholderTextColor={colors.muted}
          keyboardType={step.step === "email" ? "number-pad" : "default"}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={20}
          style={[styles.input, { fontFamily: "monospace", letterSpacing: 4 }]}
          onSubmitEditing={() => code.trim() && void submitCode()}
        />
        <ErrorText message={error} />
        <Button label="Continue" onPress={() => void submitCode()} busy={busy} disabled={!code.trim()} />
        <Button label="Start again" variant="secondary" onPress={() => startOver("")} />
      </Screen>
    )
  }

  return (
    <Screen>
      <Title>Sign in</Title>
      <Body muted>
        For admins and verified hosts: the same email and password as the website, then a second step. Signed up with Google or GitHub? Add a
        password in Settings on the website first.
      </Body>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor={colors.muted}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        style={styles.input}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={colors.muted}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        style={styles.input}
        onSubmitEditing={() => email.trim() && password && void submitPassword()}
      />
      <ErrorText message={error || null} />
      <Button label="Sign in" onPress={() => void submitPassword()} busy={busy} disabled={!email.trim() || !password} />
    </Screen>
  )
}

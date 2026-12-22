import { useEffect } from "react"
import { View } from "react-native"
import { Stack, type ErrorBoundaryProps } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { Body, Button, Title } from "@/components/ui"
import { reportError, saveCrash } from "@/lib/error-report"
import { SessionProvider } from "@/lib/session"
import { colors } from "@/theme"

// Unexpected errors anywhere in the app go to the website's error log (Console > Mobile app >
// App errors). A crash that closes the app is saved and sent the next time it opens.
const previousHandler = ErrorUtils.getGlobalHandler()
ErrorUtils.setGlobalHandler((error, isFatal) => {
  if (isFatal) saveCrash(error)
  else reportError("crash", "js_error", error)
  previousHandler(error, isFatal)
})

/** Shown instead of a screen that crashed, so the door isn't stuck on a blank screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError("crash", "render_error", error), [error])
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, padding: 20, gap: 16, justifyContent: "center" }}>
      <Title>Something went wrong</Title>
      <Body muted>The problem has been reported. Try again; if it keeps happening, close and reopen the app.</Body>
      <Button label="Try again" onPress={() => void retry()} />
    </View>
  )
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: "DevEvent Scanner" }} />
        <Stack.Screen name="signin" options={{ title: "Sign in" }} />
        <Stack.Screen name="link" options={{ title: "Scan setup code" }} />
        <Stack.Screen name="unlock" options={{ title: "Locked", headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="scan" options={{ title: "Check-in", headerBackVisible: false }} />
        <Stack.Screen name="events" options={{ title: "Choose event" }} />
        <Stack.Screen name="menu" options={{ title: "This phone" }} />
        <Stack.Screen name="pass" options={{ title: "Staff pass" }} />
        <Stack.Screen name="staff" options={{ title: "Staff phones" }} />
      </Stack>
    </SessionProvider>
  )
}

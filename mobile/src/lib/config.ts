import Constants from "expo-constants"

// Built into the app (EXPO_PUBLIC_API_URL when building, otherwise the live site), so a scanned
// code can never point the app at another server.
const configured = (process.env.EXPO_PUBLIC_API_URL || "https://next-002.vercel.app").replace(/\/+$/, "")

/** HTTPS only, except a computer on the local network while developing. */
export const API_URL = /^https:\/\//.test(configured) || __DEV__ ? configured : "https://next-002.vercel.app"

/** From app.json ("version"), sent with error reports so the team knows which build had the problem. */
export const APP_VERSION = Constants.expoConfig?.version ?? "dev"

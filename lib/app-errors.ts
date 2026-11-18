import "server-only"
import connectDB from "@/lib/mongodb"
import AppError, { APP_ERROR_RETENTION_DAYS } from "@/database/app-error.model"
import { isDuplicateKeyError } from "@/database/event.model"
import { lagosDay } from "@/lib/logs-data"
import { sanitizeErrorText, toErrorCode, toFeature, type AppErrorFeature } from "@/lib/app-error-text"

// Recording and reading the scanner app's error log (database/app-error.model.ts).

export type AppErrorInput = {
  feature: unknown
  code: unknown
  message?: unknown
  source: "app" | "server"
  platform?: unknown
  appVersion?: unknown
}

const short = (value: unknown, fallback: string) =>
  typeof value === "string" && /^[\w.-]{1,20}$/.test(value) ? value.toLowerCase() : fallback

/** Counts one error. Never throws: a broken error log must not break what was being logged. */
export async function recordAppError(input: AppErrorInput): Promise<void> {
  const now = new Date()
  const key = {
    day: lagosDay(now),
    feature: toFeature(input.feature),
    code: toErrorCode(input.code),
    source: input.source,
    platform: input.source === "server" ? "server" : short(input.platform, "unknown"),
    appVersion: short(input.appVersion, "unknown"),
  }
  const update = {
    $inc: { count: 1 },
    $set: { lastAt: now, message: sanitizeErrorText(input.message) },
    $setOnInsert: { firstAt: now, expiresAt: new Date(now.getTime() + APP_ERROR_RETENTION_DAYS * 24 * 60 * 60 * 1000) },
  }
  try {
    await connectDB()
    try {
      await AppError.updateOne(key, update, { upsert: true })
    } catch (e) {
      // Two first reports raced to create the row: the loser just counts into it.
      if (e instanceof Error && isDuplicateKeyError(e)) await AppError.updateOne(key, update)
      else throw e
    }
  } catch (e) {
    console.error("App error log write failed:", e)
  }
}

export type AppErrorSummaryRow = {
  feature: AppErrorFeature
  code: string
  source: "app" | "server"
  count: number
  lastAt: string
  platforms: string[]
  versions: string[]
  message: string
}

/** The last `days` days, one row per feature + error code, most frequent first. */
export async function getAppErrorSummary(days = 14): Promise<{ rows: AppErrorSummaryRow[]; total: number; byDay: { day: string; count: number }[] }> {
  await connectDB()
  const since = lagosDay(new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000))
  const [rows, byDay] = await Promise.all([
    AppError.aggregate<AppErrorSummaryRow & { _id: unknown }>([
      { $match: { day: { $gte: since } } },
      { $sort: { lastAt: -1 } },
      {
        $group: {
          _id: { feature: "$feature", code: "$code", source: "$source" },
          count: { $sum: "$count" },
          lastAt: { $max: "$lastAt" },
          platforms: { $addToSet: "$platform" },
          versions: { $addToSet: "$appVersion" },
          message: { $first: "$message" },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 100 },
      { $project: { _id: 0, feature: "$_id.feature", code: "$_id.code", source: "$_id.source", count: 1, lastAt: 1, platforms: 1, versions: 1, message: 1 } },
    ]),
    AppError.aggregate<{ _id: string; count: number }>([{ $match: { day: { $gte: since } } }, { $group: { _id: "$day", count: { $sum: "$count" } } }, { $sort: { _id: 1 } }]),
  ])
  return {
    rows: rows.map((r) => ({ ...r, lastAt: new Date(r.lastAt).toISOString() })),
    total: rows.reduce((sum, r) => sum + r.count, 0),
    byDay: byDay.map((d) => ({ day: d._id, count: d.count })),
  }
}

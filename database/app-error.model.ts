import { Schema, model, models, type Model, type Types } from "mongoose";
import { APP_ERROR_FEATURES, type AppErrorFeature } from "../lib/app-error-text";

// Errors from the DevEvent Scanner app and its server routes, for the team to spot broken
// features (not to follow individual people). One row per day + feature + error code + where it
// happened; repeats only increase `count`. Messages are stripped of personal details before
// they're stored (lib/app-error-text.ts). MongoDB deletes rows after 90 days.

export const APP_ERROR_RETENTION_DAYS = 90;

export interface IAppError {
  _id: Types.ObjectId;
  day: string; // YYYY-MM-DD, Lagos time
  feature: AppErrorFeature;
  code: string; // "network", "timeout", "http_500", "render_error", ...
  source: "app" | "server";
  platform: string; // "android", "ios", "server"
  appVersion: string;
  /** The latest example message (sanitized). */
  message: string;
  count: number;
  firstAt: Date;
  lastAt: Date;
  expiresAt: Date;
}

const AppErrorSchema = new Schema<IAppError>(
  {
    day: { type: String, required: true },
    feature: { type: String, enum: APP_ERROR_FEATURES, required: true },
    code: { type: String, required: true, maxlength: 40 },
    source: { type: String, enum: ["app", "server"], required: true },
    platform: { type: String, required: true, maxlength: 20 },
    appVersion: { type: String, required: true, maxlength: 20 },
    message: { type: String, default: "", maxlength: 300 },
    count: { type: Number, required: true, default: 0 },
    firstAt: { type: Date, required: true },
    lastAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { bufferCommands: false },
);

AppErrorSchema.index({ day: 1, feature: 1, code: 1, source: 1, platform: 1, appVersion: 1 }, { unique: true });
AppErrorSchema.index({ lastAt: -1 });
AppErrorSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AppError: Model<IAppError> =
  (models.AppError as Model<IAppError> | undefined) ?? model<IAppError>("AppError", AppErrorSchema);

export default AppError;

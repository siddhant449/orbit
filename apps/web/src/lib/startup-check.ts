import { appOrigin } from "./chat-request";

/** Set when chat attachments cannot work: no trusted app origin (`APP_URL`) in production. */
export function attachmentsWarning(env: Record<string, string | undefined> = process.env): string | null {
  return appOrigin(env) === null && env.NODE_ENV === "production"
    ? "APP_URL is not set, so chat attachments are turned off. Set APP_URL to the app's public origin."
    : null;
}

/** One startup line in the server log for each configuration gap that turns a feature off. */
export function logStartupWarnings(env: Record<string, string | undefined> = process.env): void {
  const warning = attachmentsWarning(env);
  if (warning) console.error(`[startup] ${warning}`);
}

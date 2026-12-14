/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logStartupWarnings } = await import("./lib/startup-check");
  logStartupWarnings();
}

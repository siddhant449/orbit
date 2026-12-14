import { describe, expect, it, vi } from "vitest";
import { attachmentsWarning, logStartupWarnings } from "./startup-check";

describe("startup check", () => {
  it("warns once, in production, when APP_URL is missing", () => {
    expect(attachmentsWarning({ NODE_ENV: "production" })).toMatch(/APP_URL/);
    expect(attachmentsWarning({ NODE_ENV: "production", APP_URL: "https://app.example.test" })).toBeNull();
    expect(attachmentsWarning({ NODE_ENV: "development" })).toBeNull();
  });
  it("logs a single console.error line", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logStartupWarnings({ NODE_ENV: "production" });
    expect(spy).toHaveBeenCalledTimes(1);
    logStartupWarnings({ NODE_ENV: "production", APP_URL: "https://app.example.test" });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

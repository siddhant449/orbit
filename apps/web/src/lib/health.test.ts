import { describe, expect, it } from "vitest";
import { checkHealth } from "./health";

describe("checkHealth", () => {
  it("is ok when the database answers", async () => {
    expect(await checkHealth(async () => 1)).toEqual({ ok: true });
  });

  it("is not ok when the database throws, and gives no detail", async () => {
    expect(await checkHealth(async () => Promise.reject(new Error("password authentication failed for user x")))).toEqual({ ok: false });
  });

  it("is not ok when the database does not answer in time", async () => {
    expect(await checkHealth(() => new Promise(() => {}), 20)).toEqual({ ok: false });
  });
});

import { describe, expect, it } from "vitest";
import { ROUTE_FEATURE, featureFlags, isRouteAvailable } from "./features";

describe("featureFlags", () => {
  it("is all off with no configuration", () => {
    expect(Object.values(featureFlags({})).every((v) => v === false)).toBe(true);
  });

  it("linkedin and engage need all three LinkedIn settings", () => {
    expect(featureFlags({ LINKEDIN_CLIENT_ID: "a", LINKEDIN_CLIENT_SECRET: "b" }).linkedin).toBe(false);
    const on = featureFlags({ LINKEDIN_CLIENT_ID: "a", LINKEDIN_CLIENT_SECRET: "b", TOKEN_ENCRYPTION_KEY: "c" });
    expect(on.linkedin).toBe(true);
    expect(on.engage).toBe(true);
    expect(on.billing).toBe(false);
  });

  it("billing needs BILLING_ENABLED=1; the rest stay off", () => {
    const f = featureFlags({ BILLING_ENABLED: "1" });
    expect(f.billing).toBe(true);
    expect([f.swipeFile, f.following, f.community, f.support]).toEqual([false, false, false, false]);
  });

  it("activities, challenge, analytics, saves, team and the connector are switched off", () => {
    const f = featureFlags({ BILLING_ENABLED: "1", LINKEDIN_CLIENT_ID: "a", LINKEDIN_CLIENT_SECRET: "b", TOKEN_ENCRYPTION_KEY: "c" });
    expect([f.activities, f.challenge, f.analytics, f.saves, f.team, f.connector]).toEqual(Array(6).fill(false));
  });
});

describe("isRouteAvailable", () => {
  it("hides the six routes when off, ignoring query strings, and leaves others alone", () => {
    const off = featureFlags({});
    for (const route of Object.keys(ROUTE_FEATURE)) expect(isRouteAvailable(route, off)).toBe(false);
    expect(isRouteAvailable("/engage?view=leads", off)).toBe(false);
    expect(isRouteAvailable("/posts", off)).toBe(true);
    expect(isRouteAvailable("/engage", { ...off, engage: true })).toBe(true);
  });

  it("switches off activities, challenge, analytics, saves and team", () => {
    const off = featureFlags({});
    for (const r of ["/activities", "/challenge", "/analytics", "/saves", "/settings/team"]) expect(isRouteAvailable(r, off)).toBe(false);
  });

  it("integrations is available when the connector or linkedin is on", () => {
    const off = featureFlags({});
    expect(isRouteAvailable("/settings/integrations", off)).toBe(false);
    expect(isRouteAvailable("/settings/integrations", { ...off, linkedin: true })).toBe(true);
    expect(isRouteAvailable("/settings/integrations", { ...off, connector: true })).toBe(true);
  });
});

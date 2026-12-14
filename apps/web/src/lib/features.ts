/**
 * Which features exist right now. Read on the server and passed to client components as props (never NEXT_PUBLIC_).
 * Pages for an unavailable feature stay in the repository and answer not-found; later phases switch them on here.
 */
export type FeatureId = "linkedin" | "billing" | "engage" | "swipeFile" | "following" | "community" | "support";

export function featureFlags(env: Record<string, string | undefined> = process.env): Record<FeatureId, boolean> {
  const linkedin = Boolean(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET && env.TOKEN_ENCRYPTION_KEY);
  return {
    linkedin,
    billing: env.BILLING_ENABLED === "1",
    engage: linkedin,
    swipeFile: false,
    following: false,
    community: false,
    support: false,
  };
}

export const ROUTE_FEATURE: Record<string, FeatureId> = {
  "/engage": "engage",
  "/inspiration": "swipeFile",
  "/following": "following",
  "/settings/billing": "billing",
  "/settings/community": "community",
  "/settings/help": "support",
};

export function isRouteAvailable(href: string, flags: Record<FeatureId, boolean>): boolean {
  const path = href.split(/[?#]/)[0]!;
  const feature = ROUTE_FEATURE[path];
  return feature === undefined || flags[feature];
}

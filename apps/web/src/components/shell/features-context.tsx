"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { FeatureId } from "@/lib/features";
import { navFor } from "@/lib/nav";

const NO_FEATURES: Record<FeatureId, boolean> = {
  linkedin: false,
  billing: false,
  engage: false,
  swipeFile: false,
  following: false,
  community: false,
  support: false,
  activities: false,
  challenge: false,
  analytics: false,
  saves: false,
  team: false,
  connector: false,
};

const FeaturesContext = createContext<Record<FeatureId, boolean>>(NO_FEATURES);

/** Feature flags are read on the server (lib/features.ts) and handed to the shell as a prop. */
export function FeaturesProvider({ flags, children }: { flags: Record<FeatureId, boolean>; children: ReactNode }) {
  return <FeaturesContext value={flags}>{children}</FeaturesContext>;
}

export function useFeatures() {
  return useContext(FeaturesContext);
}

/** The navigation for the features that exist now. */
export function useNav() {
  const flags = useFeatures();
  return useMemo(() => navFor(flags), [flags]);
}

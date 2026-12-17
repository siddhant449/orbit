import type { Metadata } from "next";
import { LegalPage } from "@/components/coast/legal";

export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return <LegalPage title="Privacy" subject="privacy policy" />;
}

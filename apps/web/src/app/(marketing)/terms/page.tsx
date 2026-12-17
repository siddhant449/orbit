import type { Metadata } from "next";
import { LegalPage } from "@/components/coast/legal";

export const metadata: Metadata = { title: "Terms", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return <LegalPage title="Terms" subject="terms of use" />;
}

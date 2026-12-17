import type { Metadata } from "next";
import { Welcome } from "@/components/coast/welcome";

const DESCRIPTION = "Orbit learns your voice from your own writing and drafts LinkedIn posts that sound like you.";

export const metadata: Metadata = {
  title: { absolute: "Orbit · LinkedIn posts that sound like you" },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: "Orbit", description: DESCRIPTION, type: "website", siteName: "Orbit", url: "/" },
  twitter: { card: "summary_large_image", title: "Orbit", description: DESCRIPTION },
};

export default function Home() {
  return <Welcome />;
}

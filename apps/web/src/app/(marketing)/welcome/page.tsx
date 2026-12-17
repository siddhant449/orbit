import type { Metadata } from "next";
import { Welcome } from "@/components/coast/welcome";
import { BRAND } from "@/lib/brand";

const DESCRIPTION = `${BRAND} learns your voice from your own writing and drafts LinkedIn posts that sound like you.`;

export const metadata: Metadata = {
  title: { absolute: `${BRAND} · LinkedIn posts that sound like you` },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: BRAND, description: DESCRIPTION, type: "website", siteName: BRAND, url: "/" },
  twitter: { card: "summary_large_image", title: BRAND, description: DESCRIPTION },
};

export default function Home() {
  return <Welcome />;
}

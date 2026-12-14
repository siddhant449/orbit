import { notFound } from "next/navigation";
import { featureFlags } from "@/lib/features";
import { Upcoming } from "@/components/page";

export const metadata = { title: "Community" };

export default function Page() {
  if (!featureFlags().community) notFound();
  return (
    <Upcoming
      title={"Community"}
      description={"Meet other members, join live sessions and share what's working."}
      points={["Weekly writing sessions.", "Feedback on drafts from peers."]}
    />
  );
}

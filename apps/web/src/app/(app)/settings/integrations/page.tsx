import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { PageBody, PageHeader, SectionHeading } from "@/components/page";
import { AssistantsPanel } from "@/components/settings/assistants-panel";
import { featureFlags } from "@/lib/features";
import { loadMcpSettings } from "@/lib/mcp-settings-api";

export const metadata = { title: "Integrations" };

/*
 * Integrations (screens.md B12, p14/p27). Only the AI assistants panel is real today. The social, developer and app
 * cards had buttons that did nothing, so they are removed until each one works.
 */

/** The public origin this request came in on, behind a proxy too. */
async function serverUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}/api/mcp`;
}

export default async function IntegrationsPage() {
  const flags = featureFlags();
  if (!flags.connector && !flags.linkedin) notFound();
  // The ChatGPT/Codex connector section only exists while the connector is on; the page can stay for LinkedIn alone.
  const [url, mcp] = flags.connector ? await Promise.all([serverUrl(), loadMcpSettings()]) : [null, null];
  return (
    <>
      <PageHeader title="Integrations" subtitle={flags.connector ? "Use Orbit from the AI assistants you already work in." : "Connect your accounts to Orbit."} />
      <PageBody className="flex flex-col gap-9">
        {flags.connector && url && mcp && (
        <section aria-labelledby="int-assistants">
          <SectionHeading id="int-assistants" title="AI assistants" note="use Orbit from ChatGPT or Codex" />
          <AssistantsPanel serverUrl={url} initial={mcp} />
        </section>
        )}
      </PageBody>
    </>
  );
}

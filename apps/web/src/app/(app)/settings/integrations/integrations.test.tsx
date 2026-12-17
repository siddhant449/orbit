import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The page is a server component: stub what it reads from the request and the database, and the client panel.
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("@/lib/mcp-settings-api", () => ({ loadMcpSettings: async () => ({}) }));
vi.mock("@/components/settings/assistants-panel", () => ({
  AssistantsPanel: ({ serverUrl }: { serverUrl: string }) => <div data-testid="assistants">{serverUrl}</div>,
}));

const flags = { connector: true, linkedin: false };
vi.mock("@/lib/features", () => ({ featureFlags: () => flags }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { default: IntegrationsPage } = await import("./page");

const textNodes = (html: string) =>
  html
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

describe("Integrations (only what works)", async () => {
  const html = renderToStaticMarkup(await IntegrationsPage());
  const texts = textNodes(html);

  it("shows the AI assistants panel and nothing else", () => {
    expect(texts).toContain("Integrations");
    expect(texts).toContain("AI assistants");
    expect(html).toContain('data-testid="assistants"');
    expect(html).toContain("http://localhost:3000/api/mcp");
    for (const gone of ["Social accounts", "Developers", "Apps", "WhatsApp"]) expect(texts).not.toContain(gone);
  });

  it("has no button named Connect or Set up", () => {
    expect(html).not.toMatch(/<button[^>]*>/);
    expect(html).not.toMatch(/>(Connect|Set up)[^<]*</);
    expect(html).not.toMatch(/aria-label="(Connect|Set up)/);
  });

  it("says Orbit, not Brandloop", () => {
    expect(html).not.toContain("Brandloop");
    expect(html).toContain("Orbit");
  });
});

describe("Integrations when the connector is switched off", () => {
  it("answers not-found with both the connector and linkedin off", async () => {
    flags.connector = false;
    flags.linkedin = false;
    await expect(IntegrationsPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("renders without the assistants section when only linkedin is on", async () => {
    flags.connector = false;
    flags.linkedin = true;
    const html = renderToStaticMarkup(await IntegrationsPage());
    expect(html).not.toContain("AI assistants");
    expect(html).not.toContain("/api/mcp");
    flags.connector = true;
    flags.linkedin = false;
  });
});

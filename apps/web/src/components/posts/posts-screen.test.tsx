import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnchorHTMLAttributes } from "react";

vi.mock("next/link", () => ({
  default: ({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props} />,
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const { PostsScreen } = await import("./posts-screen");

const props = { posts: [], total: 0, timeZone: "UTC", nowISO: "2026-12-11T10:00:00Z" };

describe("Posts board with and without LinkedIn", () => {
  it("off: no Scheduled or Published column and no labels pill", () => {
    const html = renderToStaticMarkup(<PostsScreen {...props} />);
    expect(html).toContain("Draft");
    expect(html).not.toContain("Scheduled");
    expect(html).not.toContain("Published");
    expect(html).not.toContain("All labels");
  });

  it("on: both columns and the labels pill render", () => {
    const html = renderToStaticMarkup(<PostsScreen {...props} linkedin />);
    expect(html).toContain("Scheduled");
    expect(html).toContain("Published");
    expect(html).toContain("All labels");
  });
});

import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnchorHTMLAttributes } from "react";

vi.mock("next/link", () => ({
  default: ({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props} />,
}));

const { PlaceNav, PlaceTabs, SectionTabs } = await import("./desk-nav");

const links = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1]!, m[2]!.replace(/<kbd[\s\S]*?<\/kbd>/g, "").replace(/<[^>]+>/g, "").trim()]);
const current = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*aria-current="page"/g)].map((m) => m[1]);

describe("PlaceNav (the bar)", () => {
  it("is the nav named Main with the four places, in order", () => {
    const html = renderToStaticMarkup(<PlaceNav pathname="/" />);
    expect(html).toMatch(/^<nav aria-label="Main"/);
    expect(links(html)).toEqual([
      ["/", "Write"],
      ["/posts", "Posts"],
      ["/ideas", "Ideas"],
      ["/templates", "Library"],
    ]);
  });

  it("marks the place the page belongs to: a chat is Write, Strategy is Ideas, Knowledge is Library", () => {
    expect(current(renderToStaticMarkup(<PlaceNav pathname="/" />))).toEqual(["/"]);
    expect(current(renderToStaticMarkup(<PlaceNav pathname="/chat/abc" />))).toEqual(["/"]);
    expect(current(renderToStaticMarkup(<PlaceNav pathname="/strategy" />))).toEqual(["/ideas"]);
    expect(current(renderToStaticMarkup(<PlaceNav pathname="/knowledge-base" />))).toEqual(["/templates"]);
    expect(current(renderToStaticMarkup(<PlaceNav pathname="/posts/abc" />))).toEqual(["/posts"]);
  });

  it("marks nothing in Settings, which is not one of the places", () => {
    expect(current(renderToStaticMarkup(<PlaceNav pathname="/settings/memories" />))).toEqual([]);
  });

  it("Write carries its shortcut for assistive tech; the visible hint is not part of the name", () => {
    const html = renderToStaticMarkup(<PlaceNav pathname="/posts" />);
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*aria-keyshortcuts="Meta\+J Control\+J"/);
    expect(html).toMatch(/<kbd aria-hidden="true"[^>]*>⌘J<\/kbd>/);
  });
});

describe("SectionTabs (the row under the bar)", () => {
  it("Ideas: For you and Strategy, the open one marked", () => {
    const html = renderToStaticMarkup(<SectionTabs pathname="/strategy" />);
    expect(html).toMatch(/^<nav aria-label="Ideas"/);
    expect(links(html)).toEqual([
      ["/ideas", "For you"],
      ["/strategy", "Strategy"],
    ]);
    expect(current(html)).toEqual(["/strategy"]);
  });

  it("Library: Templates, Knowledge, Carousels", () => {
    const html = renderToStaticMarkup(<SectionTabs pathname="/templates" />);
    expect(html).toMatch(/^<nav aria-label="Library"/);
    expect(links(html).map((l) => l[1])).toEqual(["Templates", "Knowledge", "Carousels"]);
    expect(current(html)).toEqual(["/templates"]);
  });

  it("Settings: Account and Memories", () => {
    const html = renderToStaticMarkup(<SectionTabs pathname="/settings/memories" />);
    expect(html).toMatch(/^<nav aria-label="Settings"/);
    expect(links(html).map((l) => l[1])).toEqual(["Account", "Memories"]);
    expect(current(html)).toEqual(["/settings/memories"]);
  });

  it("renders nothing where there are no tabs: Write, a chat, Posts, a post", () => {
    for (const path of ["/", "/chat/abc", "/posts", "/posts/abc"]) expect(renderToStaticMarkup(<SectionTabs pathname={path} />)).toBe("");
  });
});

describe("PlaceTabs (the phone's bottom bar)", () => {
  it("is the nav named Primary with the same four places, each with a visible label", () => {
    const html = renderToStaticMarkup(<PlaceTabs pathname="/chat/abc" />);
    expect(html).toMatch(/^<nav aria-label="Primary"/);
    expect(links(html).map((l) => l[1])).toEqual(["Write", "Posts", "Ideas", "Library"]);
    expect(current(html)).toEqual(["/"]);
  });
});

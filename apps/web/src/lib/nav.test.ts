import { describe, expect, it } from "vitest";
import { featureFlags } from "./features";
import { isActive, navFor, palettePages, paletteValue, placeFor, places, sectionFor, settings } from "./nav";

const off = featureFlags({});
const labels = (items: Array<{ label: string }>) => items.map((i) => i.label);

describe("the four places of the writing desk", () => {
  it("are Write, Posts, Ideas and Library, in that order, with Write carrying the ⌘J hint", () => {
    const n = navFor(off);
    expect(labels(n.places)).toEqual(["Write", "Posts", "Ideas", "Library"]);
    expect(n.places.map((p) => p.href)).toEqual(["/", "/posts", "/ideas", "/templates"]);
    expect(n.places[0]!.shortcut).toBe("⌘J");
    expect(n.places.slice(1).every((p) => p.shortcut === undefined)).toBe(true);
  });

  it("Ideas holds For you and Strategy; Library holds Templates, Knowledge and Carousels", () => {
    const n = navFor(off);
    const tabs = (id: string) => n.places.find((p) => p.id === id)!.tabs;
    expect(labels(tabs("ideas"))).toEqual(["For you", "Strategy"]);
    expect(tabs("ideas").map((t) => t.href)).toEqual(["/ideas", "/strategy"]);
    expect(labels(tabs("library"))).toEqual(["Templates", "Knowledge", "Carousels"]);
    expect(tabs("library").map((t) => t.href)).toEqual(["/templates", "/knowledge-base", "/images"]);
    expect(tabs("write")).toEqual([]);
    expect(tabs("posts")).toEqual([]);
  });

  it("a place is current anywhere inside it: a chat is Write, a post or a carousel is Posts", () => {
    const id = (path: string) => placeFor(path, navFor(off).places)?.id ?? null;
    expect(id("/")).toBe("write");
    expect(id("/chat/abc")).toBe("write");
    expect(id("/posts")).toBe("posts");
    expect(id("/posts/1")).toBe("posts");
    expect(id("/posts/carousel/new")).toBe("posts");
    expect(id("/strategy")).toBe("ideas");
    expect(id("/knowledge-base")).toBe("library");
    expect(id("/images")).toBe("library");
    expect(id("/settings")).toBeNull();
    expect(id("/settings/memories")).toBeNull();
  });

  it("a tab is current on its own page only", () => {
    expect(isActive("/ideas", "/ideas")).toBe(true);
    expect(isActive("/strategy", "/ideas")).toBe(false);
    expect(isActive("/settings/memories", "/settings")).toBe(false);
    expect(isActive("/settings", "/settings")).toBe(true);
    expect(isActive("/chat/abc", "/")).toBe(false);
  });
});

describe("sections: the row of tabs under the bar", () => {
  it("Ideas, Library and Settings have one; Write and Posts do not", () => {
    const { sections } = navFor(off);
    const of = (path: string) => sectionFor(path, sections);
    expect(of("/ideas")?.title).toBe("Ideas");
    expect(of("/strategy")?.title).toBe("Ideas");
    expect(of("/templates")?.title).toBe("Library");
    expect(of("/knowledge-base")?.title).toBe("Library");
    expect(of("/settings/memories")?.title).toBe("Settings");
    expect(of("/")).toBeNull();
    expect(of("/chat/abc")).toBeNull();
    expect(of("/posts")).toBeNull();
    expect(of("/posts/1")).toBeNull();
  });

  it("Settings is Account and Memories while the other settings pages are switched off", () => {
    expect(labels(navFor(off).settings.tabs)).toEqual(["Account", "Memories"]);
    expect(navFor(off).settings.tabs.map((t) => t.href)).toEqual(["/settings", "/settings/memories"]);
    expect(labels(settings.tabs)).toEqual(["Account", "Memories", "Integrations", "Manage team", "Billing and subscription", "Community", "Talk to us"]);
  });
});

describe("navFor (hidden surfaces)", () => {
  const hidden = ["/engage", "/inspiration", "/following", "/settings/billing", "/settings/community", "/settings/help", "/activities", "/analytics", "/saves", "/challenge", "/settings/team", "/settings/integrations"];
  const hrefsOf = (n: ReturnType<typeof navFor>) => [
    ...n.places.flatMap((p) => [p.href, ...p.matches, ...p.tabs.map((t) => t.href)]),
    ...n.sections.flatMap((s) => [...s.matches, ...s.tabs.map((t) => t.href)]),
    ...n.settings.tabs.map((t) => t.href),
    ...palettePages(n).map((i) => i.href),
  ];

  it("with everything off, points at none of the hidden pages", () => {
    const all = hrefsOf(navFor(off));
    for (const h of hidden) expect(all, h).not.toContain(h);
    for (const keep of ["/", "/posts", "/ideas", "/strategy", "/templates", "/knowledge-base", "/images", "/settings", "/settings/memories"]) expect(all, keep).toContain(keep);
  });

  it("a hidden page belongs to no place or section", () => {
    const n = navFor(off);
    expect(placeFor("/inspiration", n.places)).toBeNull();
    expect(placeFor("/saves", n.places)).toBeNull();
    expect(sectionFor("/inspiration", n.sections)).toBeNull();
  });

  it("switching a feature on brings its page back: Integrations in Settings, Engage as a further place, Saves in Library", () => {
    expect(navFor({ ...off, linkedin: true }).settings.tabs.map((t) => t.href)).toContain("/settings/integrations");
    expect(navFor({ ...off, linkedin: true, engage: true }).places.map((p) => p.href)).toEqual(["/", "/posts", "/ideas", "/templates", "/engage"]);
    expect(labels(navFor({ ...off, saves: true }).places.find((p) => p.id === "library")!.tabs)).toEqual(["Templates", "Knowledge", "Carousels", "All saves"]);
    expect(places.map((p) => p.id)).toEqual(["write", "posts", "ideas", "library", "engage", "activities", "analytics"]);
  });
});

describe("the command palette's pages", () => {
  it("lists every page once: the places after Write, then their tabs, then Settings", () => {
    expect(labels(palettePages(navFor(off)))).toEqual(["Posts", "Ideas", "Library", "Strategy", "Knowledge", "Carousels", "Account", "Memories"]);
  });

  it("matches on the label first, then the path and old names (\"hooks\" finds Templates)", () => {
    const library = places.find((p) => p.id === "library")!;
    const templates = library.tabs.find((t) => t.href === "/templates")!;
    expect(paletteValue(templates)).toMatch(/^Templates /);
    expect(paletteValue(templates).split(" ")).toContain("hooks");
    expect(paletteValue(library).split(" ")).toContain("templates");
  });
});

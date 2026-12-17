import { describe, expect, it } from "vitest";
import { DELETE, GET, POST } from "./route";
import { GET as protectedGet, OPTIONS as protectedOptions } from "../../.well-known/oauth-protected-resource/[[...path]]/route";
import { GET as serverGet } from "../../.well-known/oauth-authorization-server/[[...path]]/route";

describe("connector routes while the connector is switched off", () => {
  it("/api/mcp answers 404 to every method", async () => {
    const req = () => new Request("http://localhost/api/mcp", { method: "POST" });
    for (const h of [GET, POST, DELETE]) expect((await h(req())).status).toBe(404);
  });

  it("the OAuth discovery routes answer 404", async () => {
    expect((await protectedGet(new Request("http://localhost/.well-known/oauth-protected-resource"))).status).toBe(404);
    expect((await serverGet()).status).toBe(404);
    expect(protectedOptions).toBeTypeOf("function");
  });
});

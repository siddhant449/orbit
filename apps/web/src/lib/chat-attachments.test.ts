import { describe, expect, it } from "vitest";
import { attachmentText } from "./chat-attachments";

describe("attachmentText", () => {
  it("leaves files that aren't our own uploads alone (null: the file goes on as it is)", async () => {
    expect(await attachmentText("https://blob.example.test/x.pdf", "profile_1")).toBeNull();
    expect(await attachmentText("not a url at all", "profile_1")).toBeNull();
  });
});

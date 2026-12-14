import { fakeEmbedder } from "@brandloop/ai/testing";
import { getChat, listMessages, type StoredMessage } from "@brandloop/db";
import type { LanguageModel } from "ai";
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach } from "vitest";
import { createRunRegistry } from "../registry";
import type { ChatDeps } from "../turn";
import type { ChatRequestBody } from "../types";
import { cleanup, fakeAi, testProfile } from "./fixtures";

export type TurnHarness = {
  p: string;
  u: string;
  chatId: string;
  caller: { userId: string; profileId: string };
  afterFns: (() => Promise<void>)[];
  deps(model: LanguageModel, over?: Partial<ChatDeps>): ChatDeps;
  body(text: string, over?: { messageId?: string; runId?: string; id?: string }): ChatRequestBody;
  settle(id?: string): Promise<void>;
  messages(): Promise<StoredMessage[]>;
  lastContext(): Promise<Record<string, any>>;
  textOf(m: { parts: unknown[] }): string;
};

/** Shared setup for the turn tests that live beside `turn.test.ts`: one fresh profile and chat per test. */
export function turnHarness(): TurnHarness {
  const h: TurnHarness = {
    p: "" as string,
    u: "" as string,
    chatId: "" as string,
    caller: { userId: "", profileId: "" },
    afterFns: [] as (() => Promise<void>)[],
    deps(model: LanguageModel, over: Partial<ChatDeps> = {}): ChatDeps {
      return {
        model,
        ai: fakeAi(),
        embedder: fakeEmbedder(),
        registry: createRunRegistry(),
        after: (fn) => void h.afterFns.push(fn),
        ...over,
      };
    },
    body(text: string, over: { messageId?: string; runId?: string; id?: string } = {}): ChatRequestBody {
      return {
        id: over.id ?? h.chatId,
        runId: over.runId ?? randomUUID(),
        message: { id: over.messageId ?? randomUUID(), role: "user", parts: [{ type: "text", text }], metadata: { createdAt: "2026-10-21T09:00:00.000Z" } },
        selectedKnowledgeBaseIds: [],
        selectedWritingStyleId: null,
        selectedFormatId: null,
        webSearchEnabled: false,
      };
    },
    /** Waits for the turn's onEnd to persist and release the lock. */
    async settle(id: string = h.chatId): Promise<void> {
      for (let i = 0; i < 150; i++) {
        const chat = await getChat(h.p, id);
        if (chat && !chat.activeRunId) return;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error("turn never settled");
    },
    messages: (): Promise<StoredMessage[]> => listMessages(h.p, h.chatId),
    lastContext: async (): Promise<Record<string, any>> => (await listMessages(h.p, h.chatId, { includeSuperseded: true })).filter((m) => m.role === "assistant").at(-1)!.context as Record<string, any>,
    textOf: (m: { parts: unknown[] }): string => (m.parts as { type: string; text?: string }[]).filter((x) => x.type === "text").map((x) => x.text).join(""),
  };
  beforeEach(async () => {
    await cleanup();
    const prof = await testProfile();
    h.p = prof.profileId;
    h.u = prof.userId;
    h.caller = { userId: prof.userId, profileId: prof.profileId };
    h.chatId = randomUUID();
    h.afterFns = [];
  });
  afterAll(cleanup);
  return h;
}

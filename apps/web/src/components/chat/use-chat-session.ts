"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { toast } from "sonner";
import { mutate } from "swr";
import type { ChatUIMessage, PanelDoc } from "@brandloop/agent/client";
import { ChatTurnActiveError, ChatTurnCompleteError } from "./chat-fetch";
import {
  STILL_FINISHING_TEXT,
  UNSAVED_TEXT,
  dropsOnRetry,
  failureOf,
  waitLabel,
  hasReplyTo,
  loadOutcome,
  pollUntilIdle,
  markStopped,
  recoveryMessage,
  restoresDraft,
  retryRequest,
  stopWithRetries,
  type LoadResult,
} from "./chat-logic";
import { HISTORY_KEY } from "./history-key";
import { handleTurnActive, TurnState, type ChatSelections } from "./turn-state";

export type { ChatSelections } from "./turn-state";

const POLL_FIRST_MS = 15_000;
const POLL_EVERY_MS = 10_000;
export const TURN_ACTIVE_TOAST = STILL_FINISHING_TEXT;
const STOP_FAILED = "The reply couldn't be stopped. Try again.";

async function loadMessages(chatId: string, signal?: AbortSignal): Promise<LoadResult<ChatUIMessage>> {
  try {
    const res = await fetch(`/api/chat/${encodeURIComponent(chatId)}/messages`, { cache: "no-store", signal });
    if (!res.ok) return loadOutcome(res.status);
    return { ok: true, chat: await res.json() };
  } catch {
    return { ok: false, terminal: null };
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });
}

const textOf = (m: ChatUIMessage | undefined) =>
  (m?.parts ?? [])
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();

/** What a send tells the server about the open post, so "make it shorter" means this version. */
export type DocumentContext = { id: string; version: number };

/** A stream data part, as `useChat`'s `onData` hands it over. */
export type StreamDataPart = { type: string; data: unknown };

/** A notice under the conversation that isn't a failed send: recovery ended, or Stop failed. */
export type ChatNotice = { text: string; reload?: boolean; /** The reply wasn't stored: offer Retry. */ retry?: boolean };

/**
 * `useChat` wired to our routes (design section 12): last-message-only POSTs with the composer's selections,
 * resume on a dangling user message, stop on both ends, 409 recovery, and poll recovery that adopts a stored
 * reply when the stream died.
 */
export function useChatSession({
  chatId,
  initialMessages,
  selections,
  onRestoreDraft,
  onFirstFinish,
  onData,
  onDocument,
  documentContext,
}: {
  chatId: string;
  initialMessages: ChatUIMessage[];
  selections: ChatSelections;
  /** A refused send hands its text back to the composer. */
  onRestoreDraft?: (text: string) => void;
  /** Runs once, after the first turn of this view ends. */
  onFirstFinish?: () => void;
  /** Every `data-*` part as it streams in (transient ones included). */
  onData?: (part: StreamDataPart) => void;
  /** The chat's post as the stored conversation has it, whenever recovery adopts that conversation. */
  onDocument?: (doc: PanelDoc | null) => void;
  /** Sent with every message while a post is open. */
  documentContext?: DocumentContext | null;
}) {
  // `pendingId`: the user message the current request answers, polled for and dropped again when refused.
  const [turn] = useState(() => new TurnState(initialMessages.at(-1)?.role === "user" ? initialMessages.at(-1)!.id : null));
  const [transport] = useState(() => turn.transport());
  const lastErrorRef = useRef<Error | null>(null);
  const callbacks = useRef({ onRestoreDraft, onFirstFinish, onData, onDocument });
  const docContext = useRef(documentContext ?? null);
  const finishedOnce = useRef(false);
  useEffect(() => {
    turn.update(selections);
    callbacks.current = { onRestoreDraft, onFirstFinish, onData, onDocument };
    docContext.current = documentContext ?? null;
  });

  const retracted = useRef<string | null>(null);
  const dangling = initialMessages.at(-1)?.role === "user";
  const chat = useChat<ChatUIMessage>({
    id: chatId,
    messages: initialMessages,
    transport,
    generateId: () => crypto.randomUUID(),
    throttle: 50,
    onData: (part) => {
      // The output gate refused the reply that just streamed: remember the replacement and apply it when the stream ends.
      if (part.type === "data-retract") retracted.current = (part.data as { message?: string } | undefined)?.message ?? null;
      // The server could not store the finished reply: say so and offer Retry (the message is stored; the reply is not).
      if (part.type === "data-unsaved") setNotice({ text: UNSAVED_TEXT, retry: true });
      callbacks.current.onData?.(part as StreamDataPart);
    },
    onFinish: ({ message }) => {
      const replacement = retracted.current;
      retracted.current = null;
      if (replacement !== null) {
        chatRef.current.setMessages((ms) => ms.map((m) => (m.id === message.id ? { ...m, parts: [{ type: "text", text: replacement }] } : m)));
      }
      turn.finished();
      void mutate(HISTORY_KEY);
      // The title is written just after the reply; pick it up a moment later.
      setTimeout(() => void mutate(HISTORY_KEY), 1500);
      if (!finishedOnce.current) {
        finishedOnce.current = true;
        callbacks.current.onFirstFinish?.();
      }
    },
    onError: (err) => {
      lastErrorRef.current = err;
      if (err instanceof ChatTurnActiveError) {
        toast(TURN_ACTIVE_TOAST);
        setStillFinishing(true);
        const current = chatRef.current;
        const out = handleTurnActive(turn, current.messages, err.activeTurn);
        if (out.messages !== current.messages) current.setMessages(out.messages);
        if (out.draft) callbacks.current.onRestoreDraft?.(out.draft);
        void resumeThenRecover();
      } else if (err instanceof ChatTurnCompleteError) {
        void recover();
      } else if (restoresDraft(err)) {
        dropRefused();
      }
    },
  });
  const chatRef = useRef(chat);
  useEffect(() => {
    chatRef.current = chat;
  });

  /** A request refused before its turn started (4xx): the message wasn't stored, so its text goes back. */
  function dropRefused() {
    const id = turn.pending();
    const current = chatRef.current;
    const refused = current.messages.find((m) => m.id === id && m.role === "user");
    if (!refused) return;
    current.setMessages((ms) => ms.filter((m) => m.id !== refused.id));
    const text = textOf(refused);
    if (text) callbacks.current.onRestoreDraft?.(text);
    turn.clearPending();
  }

  // Recovery: poll the stored chat (with backoff, up to six minutes) until no turn runs, then adopt it.
  const [recovering, setRecovering] = useState(false);
  // Another turn is still running in this chat (409): shown with Stop until recovery ends.
  const [stillFinishing, setStillFinishing] = useState(false);
  const [notice, setNotice] = useState<ChatNotice | null>(null);
  const recoveryRef = useRef<AbortController | null>(null);
  // A different chat (or unmount) ends any recovery still running for this one.
  useEffect(() => () => recoveryRef.current?.abort(), [chatId]);

  async function sync() {
    const res = await loadMessages(chatId);
    if (res.ok) adopt(res.chat);
    void mutate(HISTORY_KEY);
  }

  function adopt(stored: { messages: ChatUIMessage[]; document?: PanelDoc | null }) {
    chatRef.current.setMessages(stored.messages);
    if (stored.document !== undefined) callbacks.current.onDocument?.(stored.document);
  }

  async function recover() {
    recoveryRef.current?.abort();
    const ctrl = new AbortController();
    recoveryRef.current = ctrl;
    setRecovering(true);
    setNotice(null);
    const result = await pollUntilIdle({
      load: () => loadMessages(chatId, ctrl.signal),
      onActive: (t) => turn.adopt(t),
      sleep: (ms) => sleep(ms, ctrl.signal),
      signal: ctrl.signal,
    });
    if (result.status === "aborted") {
      // Ended by a chat change or unmount (not by a newer recovery, which owns the flag now).
      if (recoveryRef.current === ctrl) setRecovering(false);
      return;
    }
    setRecovering(false);
    setStillFinishing(false);
    turn.finished();
    if (result.status === "idle") adopt(result.chat);
    const text = recoveryMessage(result);
    if (text) setNotice({ text, reload: result.status === "timeout" });
    void mutate(HISTORY_KEY);
  }

  /** Replays the live run if this instance has it; a 204 (run elsewhere, or already over) falls to polling. */
  async function resumeThenRecover() {
    await chatRef.current.resumeStream().catch(() => {});
    await recover();
  }

  // Opened on a dangling user message: resume, then recover. Deferred, so a StrictMode remount can't abort it.
  const resumed = useRef(false);
  useEffect(() => {
    if (!dangling || resumed.current) return;
    const timer = setTimeout(() => {
      resumed.current = true;
      void resumeThenRecover();
    }, 0);
    return () => clearTimeout(timer);
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { status } = chat;

  // A new chat shows up in the sidebar as soon as its first reply starts.
  const announced = useRef(initialMessages.length > 0);
  useEffect(() => {
    if (status === "streaming" && !announced.current) {
      announced.current = true;
      void mutate(HISTORY_KEY);
    }
  }, [status]);

  // Poll recovery: while a turn streams, check the stored history; adopt the reply if it landed without us.
  useEffect(() => {
    if (status !== "submitted" && status !== "streaming") return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const tick = async () => {
      const res = await loadMessages(chatId);
      if (cancelled) return;
      if (res.ok && hasReplyTo(res.chat.messages, turn.pending())) {
        await chatRef.current.stop();
        adopt(res.chat);
        void mutate(HISTORY_KEY);
        return;
      }
      timer = setTimeout(tick, POLL_EVERY_MS);
    };
    timer = setTimeout(tick, POLL_FIRST_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [status, chatId, turn]);

  /** `formatId`: a framework or template for this message only (sent in the body, so it never lingers in the selections). */
  const send = useCallback(async (text: string, opts: { formatId?: string | null; choices?: Record<string, unknown> } = {}) => {
    const t = text.trim();
    if (!t) return;
    lastErrorRef.current = null;
    setNotice(null);
    const ctx = docContext.current;
    // `choices`: what an earlier send of this text went out with (a retry after the message was lost).
    const body = { ...(ctx ? { documentContext: ctx } : {}), ...(opts.formatId ? { selectedFormatId: opts.formatId } : {}), ...opts.choices };
    await chatRef.current.sendMessage(
      { text: t, metadata: { createdAt: new Date().toISOString() } },
      Object.keys(body).length ? { body } : undefined,
    );
  }, [turn]);

  /** A quick link: a hidden user message that names its key, so the server runs that action on the post. */
  const sendQuickLink = useCallback(async (key: string, prompt: string) => {
    lastErrorRef.current = null;
    setNotice(null);
    const ctx = docContext.current;
    await chatRef.current.sendMessage(
      {
        role: "user",
        parts: [{ type: "text", text: prompt }],
        metadata: { createdAt: new Date().toISOString(), hideInUI: true, quickLinkKey: key },
      },
      { body: { quickLinkKey: key, uiAction: "quick-link", ...(ctx ? { documentContext: ctx } : {}) } },
    );
  }, []);

  /**
   * A pick from an options panel: the user's message shows the option's label; the pick (picker call and option id)
   * rides in the body and the message metadata, and the server reads the option's brief from its stored copy.
   */
  const sendOptionPick = useCallback(async (label: string, pick: { pickerToolCallId: string; optionId: string }, opts: { formatId?: string | null } = {}) => {
    // An option of a reply that was retracted (its picker is gone from the conversation) can't be answered.
    const stillThere = chatRef.current.messages.some((m) => (m.parts as { toolCallId?: string }[]).some((x) => x.toolCallId === pick.pickerToolCallId));
    if (!stillThere) {
      toast("That option is no longer available.");
      return;
    }
    lastErrorRef.current = null;
    setNotice(null);
    const ctx = docContext.current;
    await chatRef.current.sendMessage(
      { role: "user", parts: [{ type: "text", text: label }], metadata: { createdAt: new Date().toISOString(), optionPick: pick } },
      { body: { optionPick: pick, uiAction: "option-pick", ...(ctx ? { documentContext: ctx } : {}), ...(opts.formatId ? { selectedFormatId: opts.formatId } : {}) } },
    );
  }, []);

  /**
   * Stops the live run on the server (its real run id, asked for if unknown) and the local stream. Once the
   * server confirms, any recovery poll ends and the stored chat is adopted (the partial reply lands a moment later).
   */
  const stop = useCallback(async () => {
    setNotice(null);
    const local = chatRef.current.stop();
    // The partial reply reads as stopped at once (the stored copy says so once the server has saved it), so Retry shows.
    chatRef.current.setMessages((ms) => markStopped(ms));
    let runId = turn.run();
    if (!runId) {
      const res = await loadMessages(chatId);
      runId = res.ok ? (res.chat.activeTurn?.runId ?? null) : null;
    }
    if (runId) {
      // A failed stop request is tried twice more; the composer is usable either way.
      const ok = await stopWithRetries(() =>
        fetch("/api/chat/stop", {
          method: "POST",
          keepalive: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chatId, runId }),
        }).then((r) => r.ok),
      );
      if (!ok) setNotice({ text: STOP_FAILED });
      else if (recoveryRef.current && !recoveryRef.current.signal.aborted) {
        recoveryRef.current.abort();
        setRecovering(false);
        setStillFinishing(false);
        turn.finished();
        await sync();
        setTimeout(() => void sync(), 1500);
      }
    }
    await local;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, turn]);

  /**
   * A user-initiated retry. After a refusal or a lost request the message may never have been stored, so a new message
   * replaces it. Otherwise (a failed, stopped, timed-out or empty reply) the same message id is sent again: the server
   * replaces the old reply, and the chat keeps one user message.
   */
  const retry = useCallback(async () => {
    const current = chatRef.current;
    const lastUser = [...current.messages].reverse().find((m) => m.role === "user");
    const text = textOf(lastUser);
    if (!text || !lastUser) return;
    if (dropsOnRetry(lastErrorRef.current)) {
      current.setMessages((ms) => ms.filter((m) => m.id !== lastUser.id));
      current.clearError();
      await send(text, { choices: turn.retryChoices(lastUser.id) ?? undefined });
      return;
    }
    const req = retryRequest(current.messages);
    if (!req) return;
    lastErrorRef.current = null;
    setNotice(null);
    current.clearError();
    const ctx = docContext.current;
    // The retry carries what the original went out with (format, post version, web search, option pick); after a reload
    // this page remembers nothing, and the stored message's pick and the open post stand in.
    const choices = turn.retryChoices(req.message.id);
    // Sending with the message's own id replaces it and drops everything after it, so the failed reply leaves the list
    // at once; the message keeps its id, parts and metadata.
    await current.sendMessage(
      { role: "user", parts: req.message.parts, metadata: req.message.metadata, messageId: req.message.id } as never,
      { body: choices ?? { ...req.body, ...(ctx ? { documentContext: ctx } : {}) } },
    );
  }, [send, turn]);

  const err = chat.error;
  const conflict = err instanceof ChatTurnActiveError || err instanceof ChatTurnCompleteError;
  const failure = err && !conflict ? failureOf(err) : null;
  // A refused message is back in the composer: edit and send it again rather than retrying as is.
  const canRetry = failure !== null && !restoresDraft(err);

  // A rate limit shows its wait and counts down; at zero the error clears and the composer is free again.
  const limitSec = failure?.kind === "rate-limited" ? failure.waitSec : 0;
  const [tick, setTick] = useState<{ err: unknown; left: number } | null>(null);
  useEffect(() => {
    if (limitSec <= 0) return;
    const until = Date.now() + limitSec * 1000;
    const timer = setInterval(() => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) return setTick({ err, left });
      clearInterval(timer);
      chatRef.current.clearError();
    }, 1000);
    return () => clearInterval(timer);
  }, [err, limitSec]);
  const waitLeft = limitSec > 0 ? (tick && tick.err === err ? tick.left : limitSec) : 0;
  const errorText = failure ? (waitLeft > 0 ? `${failure.text} Try again in ${waitLabel(waitLeft)}.` : failure.text) : null;
  // While recovering, the view reads as waiting on the reply.
  const viewStatus = recovering && status !== "streaming" && status !== "submitted" ? "submitted" : status;

  return {
    messages: chat.messages,
    status: viewStatus,
    errorText,
    canRetry,
    signedOut: failure?.kind === "signed-out",
    waitSec: waitLeft,
    stillFinishing: stillFinishing && recovering,
    notice,
    send,
    sendQuickLink,
    sendOptionPick,
    stop,
    retry,
  };
}

import { z } from "zod";
import { LIMITS } from "./limits";

export const ATTACHMENT_MEDIA_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"] as const;

const TextPartSchema = z.object({ type: z.literal("text"), text: z.string() });
const FilePartSchema = z.object({
  type: z.literal("file"),
  /** Images and PDFs only: other types (text, HTML) would be fetched and inlined as model input. */
  mediaType: z.enum(ATTACHMENT_MEDIA_TYPES),
  url: z
    .string()
    .min(1)
    .max(2048)
    .refine((u) => !/^\s*data:/i.test(u), "Inline data: URLs aren't accepted; upload the file first."),
  filename: z.string().max(255).optional(),
});

/** A pick from a presentOptions panel: names the picker's tool call and the option; the brief is read from the stored call. */
export const OptionPickSchema = z.object({ pickerToolCallId: z.string().min(1).max(200), optionId: z.string().min(1).max(40) });

export const MessageMetadataSchema = z.object({
  optionPick: OptionPickSchema.optional(),
  createdAt: z.string(),
  hideInUI: z.boolean().optional(),
  quickLinkKey: z.string().optional(),
  modelId: z.string().optional(),
});

/** The `POST /api/chat` body (design §5). Only the newest user message is sent; history lives in the database. */
export const ChatRequestSchema = z.object({
  id: z.uuid(),
  runId: z.uuid(),
  message: z.object({
    id: z.string().min(1).max(200),
    role: z.literal("user"),
    parts: z
      .array(z.union([TextPartSchema, FilePartSchema]))
      .min(1)
      .max(LIMITS.messageParts)
      .refine((parts) => parts.filter((p) => p.type === "file").length <= LIMITS.messageFiles, "Too many files."),
    metadata: MessageMetadataSchema.omit({ modelId: true }).optional(),
  }),
  selectedKnowledgeBaseIds: z.array(z.string().min(1)).max(LIMITS.knowledgeSelections).default([]),
  selectedWritingStyleId: z.string().min(1).nullable().default(null),
  webSearchEnabled: z.boolean().default(true),
  /** The chat model the user picked; the web route checks it against its allowlist. */
  model: z.string().min(1).max(60).nullish(),
  /** A framework id or a template slug picked in the composer for this message only; an unknown slug is ignored server-side. */
  selectedFormatId: z.string().min(1).max(200).nullable().default(null),
  documentContext: z.object({ id: z.string().min(1), version: z.number().int().min(1) }).optional(),
  quickLinkKey: z.string().min(1).optional(),
  optionPick: OptionPickSchema.optional(),
  uiAction: z.enum(["start-flow", "quick-link", "composer-action", "option-pick"]).nullable().optional(),
});
export type ChatRequestBody = z.infer<typeof ChatRequestSchema>;

export type MessageMetadata = {
  createdAt: string;
  hideInUI?: boolean;
  quickLinkKey?: string;
  optionPick?: { pickerToolCallId: string; optionId: string };
  modelId?: string;
  /** How the turn that wrote this assistant message ended (spec A2). */
  outcome?: import("./outcome").Outcome;
};

export type ChatDataParts = {
  textDelta: { id: string; text: string };
  creating: boolean;
  updating: boolean;
  document: { id: string; title: string; version: number; text: string };
  /** The reply that just streamed was refused by the output gate: the client replaces the message with `message` at once. */
  retract: { message: string };
  /** The finished reply could not be stored: the client says so and offers Retry. Sent after the stream's `finish`. */
  unsaved: { message: string };
};

const HandoffSummarySchema = z.object({
  id: z.string(),
  specialist: z.string(),
  readiness: z.string().nullable(),
  confidence: z.enum(["low", "medium", "high"]).nullable(),
  parentAction: z.string().nullable(),
  requestDigest: z.string(),
  hasMissingInput: z.boolean(),
  /** The facts the writer asked for (Task W5); empty for older stored tasks. */
  missingFacts: z.array(z.string()).default([]),
});

/** The task ledger stored on every assistant message's context (design §4, §7.1). */
export const ActiveTaskSchema = z.object({
  version: z.literal(1),
  taskId: z.string(),
  status: z.enum(["active", "completed", "failed"]),
  attempt: z.number().int().min(1),
  artifact: z.object({ id: z.string(), title: z.string() }).nullable(),
  latestRequest: z.string(),
  requestMessageId: z.string(),
  handoffs: z.array(HandoffSummarySchema),
  completedActions: z.array(z.string()),
  recentDirections: z.array(z.object({ text: z.string(), messageId: z.string() })),
  pendingQuestion: z.string().nullable(),
  /** Facts the writer is waiting for; cleared once the task moves on. Older stored tasks parse as empty. */
  missingFacts: z.array(z.string()).default([]),
  pendingPicker: z.object({ id: z.string(), question: z.string() }).nullable(),
  updatedAt: z.string(),
});
export type ActiveTask = z.infer<typeof ActiveTaskSchema>;

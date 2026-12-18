import { z } from 'zod';

export const GROUP_IDS = ['core', 'offers', 'ai', 'delivery', 'acquisition', 'team', 'guardrails'] as const;
export type GroupId = (typeof GROUP_IDS)[number];

/** Groups a feature can belong to (the hub's "core" group is reserved). */
export const FEATURE_GROUP_IDS = ['offers', 'ai', 'delivery', 'acquisition', 'team', 'guardrails'] as const;
export type FeatureGroupId = (typeof FEATURE_GROUP_IDS)[number];

export const NODE_SIZES = ['hub', 'major', 'minor'] as const;
export type NodeSize = (typeof NODE_SIZES)[number];

/** tree = parent/child, link = dashed cross-link, upsell = highlighted sales path */
export const EDGE_KINDS = ['tree', 'link', 'upsell'] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

export const PositionSchema = z.object({ x: z.number().finite(), y: z.number().finite() });
export type Position = z.infer<typeof PositionSchema>;

export const FeatureNodeSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  size: z.enum(NODE_SIZES),
  group: z.enum(GROUP_IDS),
  description: z.string().max(2000).default(''),
  /** Short meta line, e.g. a price or duration ("₹10k · 1 week"). */
  tagline: z.string().max(80).optional(),
  /** Icon key, see src/lib/icons.tsx. */
  icon: z.string().max(40).optional(),
  /** For minors: the major they hang off. */
  parent: z.string().max(80).optional(),
  /** Centre of the bubble in canvas coordinates. */
  position: PositionSchema.optional(),
});
export type FeatureNode = z.infer<typeof FeatureNodeSchema>;

export const FeatureEdgeSchema = z.object({
  id: z.string().min(1).max(200),
  source: z.string().min(1),
  target: z.string().min(1),
  kind: z.enum(EDGE_KINDS),
  label: z.string().max(40).optional(),
});
export type FeatureEdge = z.infer<typeof FeatureEdgeSchema>;

export const GraphSchema = z.object({
  version: z.number().int().nonnegative().default(1),
  updatedAt: z.string().optional(),
  nodes: z.array(FeatureNodeSchema).max(1000),
  edges: z.array(FeatureEdgeSchema).max(5000),
});
export type Graph = z.infer<typeof GraphSchema>;

/* ---------- chat ---------- */

export type ActionKind = 'added' | 'connected' | 'updated' | 'removed';

export interface ChatAction {
  kind: ActionKind;
  /** Node the action is about (for "connected": the source). */
  nodeId: string;
  label: string;
  /** Human-readable detail, e.g. "connected to Add-ons". */
  detail?: string;
  /** Other nodes touched by this action (e.g. connection targets). */
  relatedIds?: string[];
}

export type ChatPart = { type: 'text'; text: string } | { type: 'action'; action: ChatAction };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  parts: ChatPart[];
  createdAt: string;
  /** For user messages: the bubble that was in focus. */
  focus?: { id: string; label: string };
  /** For assistant messages: set when the turn failed or was stopped. */
  status?: 'error' | 'stopped';
  error?: string;
}

export const ChatRequestSchema = z.object({
  sessionId: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/),
  message: z.string().trim().min(1).max(8000),
  graph: GraphSchema,
  focusNodeId: z.string().max(80).nullish(),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

/** Server-sent events emitted by POST /chat. */
export type ChatStreamEvent =
  | { type: 'start'; messageId: string }
  | { type: 'status'; status: 'thinking' | 'writing' | 'tool'; tool?: string }
  | { type: 'text'; text: string }
  | { type: 'action'; action: ChatAction }
  | { type: 'graph_changed'; version: number; touchedIds: string[] }
  | { type: 'done'; message: ChatMessage }
  | { type: 'error'; error: string; message?: ChatMessage };

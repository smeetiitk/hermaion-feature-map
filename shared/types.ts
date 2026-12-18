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

/**
 * Hand-edit friendly: `id` defaults to "source->target" and `kind` to "link", so a
 * connection in data/graph.json can be as short as { "source": "a", "target": "b" }.
 */
export const FeatureEdgeSchema = z
  .object({
    id: z.string().min(1).max(200).optional(),
    source: z.string().min(1),
    target: z.string().min(1),
    kind: z.enum(EDGE_KINDS).default('link'),
    label: z.string().max(40).optional(),
  })
  .transform((e) => ({ ...e, id: e.id ?? `${e.source}->${e.target}` }));
export type FeatureEdge = z.output<typeof FeatureEdgeSchema>;

export const GraphSchema = z.object({
  version: z.number().int().nonnegative().default(1),
  updatedAt: z.string().optional(),
  nodes: z.array(FeatureNodeSchema).max(1000),
  edges: z.array(FeatureEdgeSchema).max(5000),
});
export type Graph = z.infer<typeof GraphSchema>;

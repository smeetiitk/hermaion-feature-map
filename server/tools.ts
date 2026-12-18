import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { FEATURE_GROUPS } from '../shared/groups';
import { addFeature, connectFeatures, getNode, GraphOpError, removeFeature, updateFeature } from '../shared/graphOps';
import { ICON_KEYS } from '../shared/icons';
import { FEATURE_GROUP_IDS, type ChatAction } from '../shared/types';
import { mutateGraph } from './graphStore';

const groupHelp = FEATURE_GROUPS.map((g) => `${g.id} (${g.label})`).join(', ');

/**
 * Tool definitions. Inputs stream eagerly, so the server validates every input with
 * the matching zod schema below before touching the graph.
 */
export const TOOLS: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: 'add_feature',
    description:
      'Add a new bubble to the feature map and connect it to existing bubbles. Only call this after you have given a viability verdict for the idea AND the user has clearly confirmed, in a later message, that they want it added. Never call it in the same turn where you first evaluate an idea.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Short bubble title (2–6 words), in the same style as existing bubbles.' },
        size: { type: 'string', enum: ['major', 'minor'], description: 'minor = sub-feature under an existing major; major = a new top-level pillar.' },
        group: { type: 'string', enum: [...FEATURE_GROUP_IDS], description: `Colour group: ${groupHelp}.` },
        description: { type: 'string', description: 'One or two plain-language sentences: what it is and why it matters.' },
        connect_to: {
          type: 'array',
          items: { type: 'string' },
          description: 'Ids of existing bubbles to connect to. Put the bubble it belongs under (for a minor) or sits next to first; the new bubble is placed beside it.',
        },
        tagline: { type: 'string', description: 'Optional short meta line, e.g. a price or duration ("₹5k · 2 weeks"). Mostly for majors.' },
        icon: { type: 'string', enum: [...ICON_KEYS], description: 'Optional icon for the bubble.' },
      },
      required: ['label', 'size', 'group', 'description', 'connect_to'],
    },
  },
  {
    name: 'connect_features',
    description:
      'Draw a dashed cross-link between two existing bubbles, pointing from the one that supports or feeds the other. Use it when the user asks, or as part of an addition they approved.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Id of the source bubble.' },
        to: { type: 'string', description: 'Id of the target bubble.' },
      },
      required: ['from', 'to'],
    },
  },
  {
    name: 'update_feature',
    description:
      "Change an existing bubble's name, description, group or tagline. Use it when the user asks for an edit, or after they approve a change you proposed. Only pass the fields that change.",
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id of the bubble to update.' },
        label: { type: 'string' },
        description: { type: 'string' },
        group: { type: 'string', enum: [...FEATURE_GROUP_IDS] },
        tagline: { type: 'string', description: 'Pass an empty string to clear it.' },
      },
      required: ['id'],
    },
  },
  {
    name: 'remove_feature',
    description:
      'Delete a bubble and its connections. Removing a major also removes all of its sub-features. Only call this when the user has explicitly asked to remove or delete that bubble.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id of the bubble to remove.' } },
      required: ['id'],
    },
  },
];

const AddInput = z.object({
  label: z.string().trim().min(1).max(120),
  size: z.enum(['major', 'minor']),
  group: z.enum(FEATURE_GROUP_IDS),
  description: z.string().trim().min(1).max(2000),
  connect_to: z.array(z.string()).max(20),
  tagline: z.string().max(80).optional(),
  icon: z.enum(ICON_KEYS).optional(),
});
const ConnectInput = z.object({ from: z.string().min(1), to: z.string().min(1) });
const UpdateInput = z.object({
  id: z.string().min(1),
  label: z.string().max(120).optional(),
  description: z.string().max(2000).optional(),
  group: z.enum(FEATURE_GROUP_IDS).optional(),
  tagline: z.string().max(80).optional(),
});
const RemoveInput = z.object({ id: z.string().min(1) });

export interface ToolOutcome {
  content: string;
  isError: boolean;
  action?: ChatAction;
  touchedIds: string[];
  graphVersion?: number;
}

const fail = (content: string): ToolOutcome => ({ content, isError: true, touchedIds: [] });

function invalid(name: string, input: unknown, error: z.ZodError): ToolOutcome {
  // Matches the INVALID_JSON convention for eagerly streamed tool inputs.
  return fail(JSON.stringify({ INVALID_JSON: JSON.stringify(input), tool: name, problems: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }));
}

export async function runTool(name: string, input: unknown): Promise<ToolOutcome> {
  try {
    switch (name) {
      case 'add_feature': {
        const parsed = AddInput.safeParse(input);
        if (!parsed.success) return invalid(name, input, parsed.error);
        const p = parsed.data;
        const { graph, result } = await mutateGraph((g) => {
          const r = addFeature(g, {
            label: p.label,
            size: p.size,
            group: p.group,
            description: p.description,
            connectTo: p.connect_to,
            tagline: p.tagline,
            icon: p.icon,
          });
          return { graph: r.graph, result: r };
        });
        const names = result.connected.map((n) => n.label);
        const ignored = result.ignoredIds.length ? ` Ignored unknown ids: ${result.ignoredIds.join(', ')}.` : '';
        return {
          content: `Added "${result.node.label}" (id: ${result.node.id}, ${result.node.size}, group ${result.node.group})${names.length ? `, connected to ${names.join(', ')}` : ''}.${ignored}`,
          isError: false,
          action: {
            kind: 'added',
            nodeId: result.node.id,
            label: result.node.label,
            detail: names.length ? `connected to ${names.join(', ')}` : undefined,
            relatedIds: result.connected.map((n) => n.id),
          },
          touchedIds: [result.node.id],
          graphVersion: graph.version,
        };
      }
      case 'connect_features': {
        const parsed = ConnectInput.safeParse(input);
        if (!parsed.success) return invalid(name, input, parsed.error);
        const { from, to } = parsed.data;
        const { graph, result } = await mutateGraph((g) => {
          const r = connectFeatures(g, from, to, 'link');
          return { graph: r.graph, result: { a: getNode(g, from)!, b: getNode(g, to)! } };
        });
        return {
          content: `Connected "${result.a.label}" → "${result.b.label}".`,
          isError: false,
          action: { kind: 'connected', nodeId: from, label: result.a.label, detail: `→ ${result.b.label}`, relatedIds: [to] },
          touchedIds: [from, to],
          graphVersion: graph.version,
        };
      }
      case 'update_feature': {
        const parsed = UpdateInput.safeParse(input);
        if (!parsed.success) return invalid(name, input, parsed.error);
        const { id, ...patch } = parsed.data;
        const { graph, result } = await mutateGraph((g) => {
          const r = updateFeature(g, id, patch);
          return { graph: r.graph, result: r };
        });
        if (!result.changed.length) return { content: `Nothing changed on "${result.node.label}".`, isError: false, touchedIds: [] };
        return {
          content: `Updated "${result.node.label}": ${result.changed.join(', ')}.`,
          isError: false,
          action: { kind: 'updated', nodeId: id, label: result.node.label, detail: result.changed.join(', ') },
          touchedIds: [id],
          graphVersion: graph.version,
        };
      }
      case 'remove_feature': {
        const parsed = RemoveInput.safeParse(input);
        if (!parsed.success) return invalid(name, input, parsed.error);
        const { graph, result } = await mutateGraph((g) => {
          const r = removeFeature(g, parsed.data.id);
          return { graph: r.graph, result: r };
        });
        const [main, ...rest] = result.removed;
        return {
          content: `Removed "${main.label}"${rest.length ? ` and its ${rest.length} sub-features` : ''}.`,
          isError: false,
          action: {
            kind: 'removed',
            nodeId: main.id,
            label: main.label,
            detail: rest.length ? `and ${rest.length} sub-feature${rest.length === 1 ? '' : 's'}` : undefined,
          },
          touchedIds: [],
          graphVersion: graph.version,
        };
      }
      default:
        return fail(`Unknown tool "${name}".`);
    }
  } catch (err) {
    if (err instanceof GraphOpError) return fail(err.message);
    console.error(`[tools] ${name} failed`, err);
    return fail(`The ${name} tool failed on the server. Tell the user the change didn't go through.`);
  }
}

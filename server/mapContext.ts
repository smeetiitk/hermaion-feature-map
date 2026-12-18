import { createHash } from 'node:crypto';
import { FEATURE_GROUPS } from '../shared/groups';
import type { FeatureNode, Graph } from '../shared/types';

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

function line(n: FeatureNode): string {
  const meta = [n.size === 'major' ? `group=${n.group}` : '', n.tagline ? `(${oneLine(n.tagline)})` : ''].filter(Boolean).join(' ');
  return `${n.id} "${oneLine(n.label)}"${meta ? ` ${meta}` : ''}: ${oneLine(n.description) || '(no description)'}`;
}

/** Serialise the whole map into compact text Claude can read. */
export function serializeMap(graph: Graph): string {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const hub = graph.nodes.find((n) => n.size === 'hub');
  const majors = graph.nodes.filter((n) => n.size === 'major');
  const minors = graph.nodes.filter((n) => n.size === 'minor');
  const implied = new Set<string>();
  const out: string[] = [];

  out.push(`<current_map bubbles="${graph.nodes.length}" connections="${graph.edges.length}">`);
  out.push(`Groups: ${FEATURE_GROUPS.map((g) => `${g.id} = ${g.label}`).join('; ')}`);
  if (hub) out.push('', `HUB ${line(hub)}`);

  for (const m of majors) {
    if (hub) implied.add(`${hub.id}->${m.id}`);
    out.push('', `MAJOR ${line(m)}`);
    for (const c of minors.filter((c) => c.parent === m.id)) {
      implied.add(`${m.id}->${c.id}`);
      out.push(`  - minor ${line(c)}`);
    }
  }

  const orphans = minors.filter((c) => !c.parent || !byId.has(c.parent));
  if (orphans.length) {
    out.push('', 'MINORS WITHOUT A PARENT MAJOR');
    for (const c of orphans) out.push(`  - minor group=${c.group} ${line(c)}`);
  }

  const label = (id: string) => `${byId.get(id)?.label ?? id} [${id}]`;
  const links = graph.edges.filter((e) => e.kind === 'link');
  const upsell = graph.edges.filter((e) => e.kind === 'upsell');
  const otherTree = graph.edges.filter((e) => e.kind === 'tree' && !implied.has(`${e.source}->${e.target}`));

  if (upsell.length) {
    out.push('', 'UPSELL PATH (source → target)');
    for (const e of upsell) out.push(`- ${label(e.source)} → ${label(e.target)}`);
  }
  if (links.length) {
    out.push('', 'CROSS-LINKS (source supports/feeds → target)');
    for (const e of links) out.push(`- ${label(e.source)} → ${label(e.target)}`);
  }
  if (otherTree.length) {
    out.push('', 'OTHER PARENT/CHILD CONNECTIONS');
    for (const e of otherTree) out.push(`- ${label(e.source)} → ${label(e.target)}`);
  }
  out.push('</current_map>');
  return out.join('\n');
}

export function hashText(text: string): string {
  return createHash('sha1').update(text).digest('hex');
}

/**
 * npm run validate — check data/graph.json the same way the app does.
 * Prints "OK: …" (plus any warnings) or the problems, and exits with 1 on errors.
 */
import path from 'node:path';
import { readText } from '../server/fsUtil.ts';
import { GRAPH_FILE, ROOT_DIR } from '../server/paths.ts';
import { parseGraphText } from '../shared/validate.ts';

const rel = path.relative(ROOT_DIR, GRAPH_FILE).split(path.sep).join('/');
const text = await readText(GRAPH_FILE);
if (text === undefined) {
  console.error(`${rel} does not exist. Run npm run dev once to create it from the seed data.`);
  process.exit(1);
}

const result = parseGraphText(text);
if (result.ok) {
  const { nodes, edges } = result.graph;
  const majors = nodes.filter((n) => n.size === 'major').length;
  const minors = nodes.filter((n) => n.size === 'minor').length;
  console.log(`OK: ${nodes.length} bubbles (${majors} major, ${minors} minor), ${edges.length} connections in ${rel}`);
}
for (const w of result.warnings) console.log(`warning: ${w}`);
if (!result.ok) {
  console.error(`${rel} has ${result.errors.length} error${result.errors.length === 1 ? '' : 's'}:`);
  for (const e of result.errors) console.error(`  - ${e}`);
  process.exit(1);
}

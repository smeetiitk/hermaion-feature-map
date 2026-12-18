import type { FeatureNode } from '../../shared/types';
import { toast } from './toast';

/** The line to paste into Claude Code, ready for the question to be typed after it. */
export function contextPrompt(node?: FeatureNode | null): string {
  return node ? `About bubble ${node.id} (${node.label}): ` : 'About the feature map (data/graph.json): ';
}

/** Copy text, falling back to execCommand where the Clipboard API isn't available (plain http on a LAN IP). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(el);
  el.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  el.remove();
  return ok;
}

/** Copy the Claude Code prompt for a bubble (or the whole map) and confirm with a toast. */
export async function copyContext(node?: FeatureNode | null, opts: { toast?: boolean } = {}): Promise<boolean> {
  const text = contextPrompt(node);
  const ok = await copyText(text);
  if (opts.toast ?? true) {
    if (ok) toast.success('Copied for Claude Code', { id: 'copy-context', description: `“${text.trim()}” Paste it into Claude Code and finish the sentence.` });
    else toast.error("Couldn't copy to the clipboard", { id: 'copy-context', description: text });
  }
  return ok;
}

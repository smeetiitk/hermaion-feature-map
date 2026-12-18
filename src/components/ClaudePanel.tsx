import { useReactFlow } from '@xyflow/react';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { Check, Copy, CornerDownRight, FileWarning, SquareTerminal, X } from 'lucide-react';
import { useEffect, useMemo, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { GROUPS } from '../../shared/groups';
import type { FeatureNode } from '../../shared/types';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { contextPrompt, copyText } from '../lib/claude';
import { CLAUDE_PANEL_WIDTH, focusNode, PANEL_WIDTH, revealNode } from '../lib/focus';
import { iconFor } from '../lib/icons';
import { toast } from '../lib/toast';
import { useMap } from '../store/mapStore';
import { useUi } from '../store/uiStore';
import { cn, IconButton, Kbd } from './ui/primitives';

const sizeName = { hub: 'Hub', major: 'Major feature', minor: 'Sub-feature' } as const;

function colorOf(n: FeatureNode) {
  return n.size === 'hub' ? '#8b7cf6' : GROUPS[n.group].color;
}

function timeAgo(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return `${h} h ago`;
}

/** Small icon button that flips to a check mark after copying. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <IconButton
      label={copied ? 'Copied' : label}
      tipSide="left"
      className="size-7"
      onClick={async () => {
        if (await copyText(text)) setCopied(true);
        else toast.error("Couldn't copy to the clipboard", { description: text });
      }}
    >
      {copied ? <Check className="size-3.5 text-teal" /> : <Copy className="size-3.5" />}
    </IconButton>
  );
}

function LiveBadge() {
  const live = useMap((s) => s.live);
  const fileError = useMap((s) => s.fileError);
  const [state, text] = fileError ? ['error', 'File has errors'] : live === 'live' ? ['live', 'Live'] : ['off', 'Offline'];
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium',
        state === 'live' && 'border-[rgba(45,212,191,0.35)] bg-[rgba(45,212,191,0.1)] text-teal',
        state === 'error' && 'border-[rgba(255,107,91,0.4)] bg-[rgba(255,107,91,0.12)] text-[#ff7a6b]',
        state === 'off' && 'border-line-strong text-subtle',
      )}
      title={
        state === 'live'
          ? 'Watching data/graph.json: changes appear on the map as soon as the file is saved'
          : state === 'error'
            ? fileError!.message
            : 'Not connected to the dev server, so file changes will not show up live'
      }
    >
      <span className="relative flex size-1.5">
        {state === 'live' && <span className="absolute inline-flex size-full animate-ping rounded-full bg-teal opacity-60" />}
        <span className={cn('relative inline-flex size-1.5 rounded-full', state === 'live' ? 'bg-teal' : state === 'error' ? 'bg-coral' : 'bg-subtle')} />
      </span>
      {text}
    </span>
  );
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-mono text-[11.5px] leading-6 text-subtle">{name}</dt>
      <dd className="min-w-0 truncate text-[12.5px] leading-6 text-fg">{children}</dd>
    </>
  );
}

function SelectedBubble({ node }: { node: FeatureNode }) {
  const rf = useReactFlow();
  const graph = useMap((s) => s.graph)!;
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);
  const parent = node.parent ? byId.get(node.parent) : undefined;
  const links = useMemo(
    () =>
      graph.edges
        .filter((e) => e.source === node.id || e.target === node.id)
        .map((e) => ({ edge: e, other: byId.get(e.source === node.id ? e.target : e.source), out: e.source === node.id }))
        .filter((l): l is typeof l & { other: FeatureNode } => !!l.other),
    [graph.edges, node.id, byId],
  );
  const color = colorOf(node);
  const Icon = iconFor(node);

  return (
    <div>
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border" style={{ background: `${color}1f`, borderColor: `${color}55`, color }}>
          <Icon className="size-4" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold tracking-[-0.01em] text-fg">{node.label}</div>
          <div className="text-[11.5px] text-subtle">
            {sizeName[node.size]} · {node.size === 'hub' ? 'the company' : GROUPS[node.group].label}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1 rounded-[10px] border border-line-strong bg-hover py-0.5 pl-2.5 pr-0.5">
        <span className="shrink-0 font-mono text-[11px] text-subtle">id</span>
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-fg" title={node.id}>
          {node.id}
        </code>
        <CopyButton text={node.id} label="Copy id" />
      </div>

      <dl className="mt-2 grid grid-cols-[64px_1fr] gap-x-2 px-0.5">
        <Field name="size">{node.size}</Field>
        <Field name="group">{node.group}</Field>
        {node.parent && (
          <Field name="parent">
            <button type="button" className="font-mono text-[12px] hover:underline" onClick={() => focusNode(rf, node.parent!)} title={parent?.label}>
              {node.parent}
            </button>
          </Field>
        )}
        {node.tagline && <Field name="tagline">{node.tagline}</Field>}
        {node.icon && <Field name="icon">{node.icon}</Field>}
      </dl>
      {node.description && <p className="mt-1.5 line-clamp-3 px-0.5 text-[12.5px] leading-relaxed text-muted">{node.description}</p>}

      {links.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 px-0.5 font-mono text-[11.5px] text-subtle">connections ({links.length})</div>
          <div className="flex flex-wrap gap-1">
            {links.slice(0, 8).map(({ edge, other, out }) => (
              <button
                key={edge.id}
                type="button"
                onClick={() => focusNode(rf, other.id)}
                title={`${edge.kind} ${out ? '→' : '←'} ${other.label}`}
                className="inline-flex h-6 max-w-full items-center gap-1 rounded-md border border-line bg-hover px-1.5 font-mono text-[11px] text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: colorOf(other) }} />
                <span className="text-subtle">{out ? '→' : '←'}</span>
                <span className="truncate">{other.id}</span>
              </button>
            ))}
            {links.length > 8 && <span className="inline-flex h-6 items-center px-1 text-[11px] text-subtle">+{links.length - 8} more</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function PromptBox({ node }: { node?: FeatureNode }) {
  const text = contextPrompt(node);
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [text]);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    if (await copyText(text)) setCopied(true);
    else toast.error("Couldn't copy to the clipboard", { description: text });
  };

  return (
    <div>
      <div className="rounded-[12px] border border-line-strong bg-[color-mix(in_srgb,var(--canvas)_70%,transparent)] px-3 py-2.5 font-mono text-[12px] leading-relaxed text-fg">
        <span className="select-none text-teal">❯ </span>
        <span className="break-words">{text}</span>
        <span className="ml-px inline-block h-[13px] w-[6px] translate-y-[2px] animate-pulse bg-muted" />
      </div>
      <button
        type="button"
        onClick={copy}
        className={cn(
          'focus-ring mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-[10px] text-[13px] font-medium text-white transition-[filter,transform] active:scale-[0.98]',
          copied ? 'bg-[#1f9e8c]' : 'bg-[linear-gradient(135deg,#ff6b5b_0%,#8b7cf6_55%,#6d5ff0_100%)] shadow-[0_8px_24px_-10px_rgba(139,124,246,0.9)] hover:brightness-110',
        )}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? 'Copied. Paste it into Claude Code' : 'Copy context'}
      </button>
    </div>
  );
}

function RecentChanges() {
  const rf = useReactFlow();
  const log = useMap((s) => s.fileLog);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  if (!log.length) return null;
  return (
    <div className="border-t border-line px-4 py-3">
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-subtle">Recent changes to the file</h3>
      {log.map((c) => (
        <button
          key={c.seq}
          type="button"
          disabled={!c.focusId}
          onClick={() => c.focusId && useMap.getState().graph?.nodes.some((n) => n.id === c.focusId) && focusNode(rf, c.focusId)}
          className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-hover disabled:hover:bg-transparent"
        >
          <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-subtle" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] text-fg">{c.title}</span>
            <span className="block truncate text-[11px] text-subtle">
              {c.detail} · {timeAgo(c.at, now)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function FileProblem() {
  const fileError = useMap((s) => s.fileError);
  if (!fileError) return null;
  return (
    <div className="mx-4 mb-3 rounded-[12px] border border-[rgba(255,107,91,0.35)] bg-[rgba(255,107,91,0.08)] p-3 text-[12px] leading-relaxed">
      <div className="flex items-center gap-1.5 font-medium text-[#ff7a6b]">
        <FileWarning className="size-3.5" /> data/graph.json has problems
      </div>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
        {(fileError.details.length ? fileError.details : [fileError.message]).slice(0, 4).map((d) => (
          <li key={d} className="break-words">
            {d}
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-subtle">The map shows the last valid version until it's fixed.</p>
    </div>
  );
}

function HowTo() {
  return (
    <div className="border-t border-line px-4 py-3">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.09em] text-subtle">How it works</h3>
      <ol className="space-y-2 text-[12px] leading-snug text-muted">
        <li className="flex gap-2">
          <Step n={1} />
          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <span>
              Run <code className="rounded bg-hover px-1 py-px font-mono text-[11.5px] text-fg">claude</code> in the project folder.
            </span>
            <CopyButton text="claude" label="Copy command" />
          </span>
        </li>
        <li className="flex gap-2">
          <Step n={2} />
          <span>Paste the context and ask a question or suggest a feature.</span>
        </li>
        <li className="flex gap-2">
          <Step n={3} />
          <span>Claude Code rates the idea first. When you say yes, it edits data/graph.json and the map updates here.</span>
        </li>
      </ol>
    </div>
  );
}

function Step({ n }: { n: number }) {
  return <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full border border-line-strong text-[10.5px] font-semibold text-subtle">{n}</span>;
}

function Header({ onClose, dragProps }: { onClose: () => void; dragProps?: { onPointerDown: (e: RPointerEvent) => void; className: string } }) {
  return (
    <div {...dragProps} className={cn('flex h-12 shrink-0 select-none items-center gap-2.5 border-b border-line pl-3.5 pr-2', dragProps?.className)}>
      <div className="flex size-7 items-center justify-center rounded-[9px] bg-[#16171b] text-[#f4f4f5] ring-1 ring-inset ring-white/10">
        <SquareTerminal className="size-4" />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13.5px] font-semibold tracking-[-0.01em]">Claude Code</div>
        <div className="truncate text-[11px] text-subtle">Edits data/graph.json for you</div>
      </div>
      <LiveBadge />
      <IconButton label="Close" shortcut="C" onClick={onClose} tipSide="left">
        <X className="size-4" />
      </IconButton>
    </div>
  );
}

function Body() {
  const node = useMap((s) => (s.selectedId ? s.graph?.nodes.find((n) => n.id === s.selectedId) : undefined));
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="px-4 pb-4 pt-3.5">
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.09em] text-subtle">{node ? 'Selected bubble' : 'Context'}</h3>
        {node ? (
          <SelectedBubble node={node} />
        ) : (
          <p className="text-[12.5px] leading-relaxed text-muted">
            Select a bubble to get its id and details. Or copy a prompt about the whole map.
          </p>
        )}
        <div className="mt-3.5">
          <PromptBox node={node} />
          <p className="mt-1.5 hidden text-center text-[11px] text-subtle md:block">
            <Kbd>⇧</Kbd> <Kbd>C</Kbd> copies it from anywhere
          </p>
        </div>
      </div>
      <FileProblem />
      <RecentChanges />
      <HowTo />
    </div>
  );
}

function DesktopCard({ onClose }: { onClose: () => void }) {
  const rf = useReactFlow();
  const panelOpen = useMap((s) => !!s.selectedId);
  const shift = panelOpen ? PANEL_WIDTH + 12 : 0;
  // Opening the card can cover the selected bubble: bring it back into view.
  useEffect(() => {
    const id = useMap.getState().selectedId;
    if (id) revealNode(rf, id);
  }, [rf]);
  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1, x: -shift }}
      exit={{ opacity: 0, y: 14, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
      className="glass pointer-events-auto fixed bottom-3 right-3 z-40 flex max-h-[calc(100dvh-84px)] flex-col overflow-hidden rounded-[18px]"
      style={{ width: CLAUDE_PANEL_WIDTH, background: 'var(--elevated)', transformOrigin: 'bottom right' }}
      aria-label="Claude Code"
    >
      <Header onClose={onClose} />
      <Body />
    </motion.section>
  );
}

function MobileSheet({ onClose }: { onClose: () => void }) {
  const controls = useDragControls();
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 700) onClose();
  };
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.section
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        drag="y"
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={onDragEnd}
        className="glass pointer-events-auto fixed inset-x-0 bottom-0 z-50 flex max-h-[86dvh] flex-col overflow-hidden rounded-t-[22px] pb-[env(safe-area-inset-bottom)]"
        style={{ background: 'var(--elevated)' }}
        aria-label="Claude Code"
      >
        <div className="flex shrink-0 touch-none justify-center pt-2" onPointerDown={(e) => controls.start(e)}>
          <div className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
        <Header onClose={onClose} dragProps={{ onPointerDown: (e) => controls.start(e), className: 'touch-none' }} />
        <Body />
      </motion.section>
    </>
  );
}

export function ClaudePanel() {
  const open = useUi((s) => s.claudeOpen);
  const setOpen = useUi((s) => s.setClaudeOpen);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const close = () => setOpen(false);
  return <AnimatePresence>{open && (isMobile ? <MobileSheet key="sheet" onClose={close} /> : <DesktopCard key="card" onClose={close} />)}</AnimatePresence>;
}

export function ClaudeFab() {
  const open = useUi((s) => s.claudeOpen);
  const setOpen = useUi((s) => s.setClaudeOpen);
  const panelOpen = useMap((s) => !!s.selectedId);
  const fileError = useMap((s) => !!s.fileError);
  const live = useMap((s) => s.live === 'live');
  const isMobile = useMediaQuery('(max-width: 767px)');
  const hidden = open || (isMobile && panelOpen);
  const shift = !isMobile && panelOpen ? PANEL_WIDTH + 12 : 0;

  return (
    <AnimatePresence>
      {!hidden && (
        <motion.button
          type="button"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1, x: -shift }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => setOpen(true)}
          aria-label="Claude Code (C)"
          title="Claude Code (C)"
          className="pointer-events-auto fixed bottom-5 right-5 z-40 flex h-[50px] items-center gap-2.5 rounded-full border border-white/10 bg-[#141519] pl-4 pr-5 text-[13.5px] font-semibold text-[#f4f4f5] shadow-[0_14px_40px_-12px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.08)]"
        >
          <span className="relative flex">
            <SquareTerminal className="size-[18px] text-[#c9bfff]" />
            <span
              className={cn(
                'absolute -right-1 -top-1 size-2 rounded-full ring-2 ring-[#141519]',
                fileError ? 'bg-coral' : live ? 'bg-teal' : 'bg-[#6b6e78]',
              )}
            />
          </span>
          <span className="hidden sm:inline">Claude Code</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

import { useReactFlow } from '@xyflow/react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cable, FileWarning, LoaderCircle, Plus, RefreshCw, RotateCcw, X } from 'lucide-react';
import { resetToSeed, openAddDialog } from '../lib/actions';
import { useMap, type FileProblem } from '../store/mapStore';
import { useUi } from '../store/uiStore';
import { MOD } from './toolbar/Toolbar';
import { Button, Kbd } from './ui/primitives';

export function ConnectBanner() {
  const connect = useMap((s) => s.connect);
  const source = useMap((s) => (s.connect.sourceId ? s.graph?.nodes.find((n) => n.id === s.connect.sourceId) : undefined));
  const cancel = useMap((s) => s.cancelConnect);
  return (
    <AnimatePresence>
      {connect.active && (
        <motion.div
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.97 }}
          className="glass pointer-events-auto flex items-center gap-2.5 rounded-full py-1.5 pl-3 pr-1.5 text-[12.5px]"
          role="status"
        >
          <Cable className="size-4 text-violet" />
          <span className="text-fg">
            {source ? (
              <>
                Now click the bubble to connect <span className="font-semibold">{source.label}</span> to
              </>
            ) : (
              'Click the bubble to connect from'
            )}
          </span>
          <button type="button" onClick={cancel} className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-muted hover:bg-hover hover:text-fg">
            Cancel <Kbd>Esc</Kbd>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function EmptyMapHint() {
  const rf = useReactFlow();
  const empty = useMap((s) => !!s.graph && s.graph.nodes.every((n) => n.size === 'hub'));
  return (
    <AnimatePresence>
      {empty && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          className="glass pointer-events-auto absolute bottom-24 left-1/2 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 rounded-2xl p-5 text-center"
        >
          <h3 className="text-[15px] font-semibold">The map is empty</h3>
          <p className="mt-1 text-[13px] text-muted">Add your first bubble, ask Claude Code for ideas, or bring back the original map.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="primary" onClick={openAddDialog}>
              <Plus className="size-4" /> Add bubble
            </Button>
            <Button onClick={() => resetToSeed(rf)}>
              <RotateCcw className="size-3.5" /> Reset to seed
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function LoadingScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <div className="relative size-16">
        <div className="hub-glow" style={{ inset: -10 }} />
        <div className="hub-ring" />
        <div className="hub-core" />
      </div>
      <div className="shimmer-text text-[13px] font-medium">Loading the map…</div>
    </div>
  );
}

export function ErrorScreen({ error, onRetry }: { error?: FileProblem & { kind: 'file' | 'server' }; onRetry: () => void }) {
  const live = useMap((s) => s.live === 'live');
  if (error?.kind === 'file') {
    const details = error.details.length ? error.details : [error.message];
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="glass w-full max-w-md rounded-2xl p-6">
          <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-[rgba(255,107,91,0.14)] text-coral">
            <FileWarning className="size-5" />
          </div>
          <h2 className="text-[15px] font-semibold">data/graph.json has problems</h2>
          <ul className="scrollbar-thin mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-4 font-mono text-[12px] leading-relaxed text-muted">
            {details.slice(0, 12).map((d) => (
              <li key={d} className="break-words">
                {d}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] leading-relaxed text-subtle">
            Fix the file (or ask Claude Code to). <code className="font-mono">npm run validate</code> lists the same problems.
          </p>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[12px] text-subtle">
              {live && <LoaderCircle className="size-3.5 animate-spin" />}
              {live ? 'The map loads as soon as the file is valid' : 'Not connected to the dev server'}
            </span>
            <Button onClick={onRetry}>
              <RefreshCw className="size-3.5" /> Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="glass w-full max-w-sm rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-[rgba(255,107,91,0.14)] text-coral">
          <RefreshCw className="size-5" />
        </div>
        <h2 className="text-[15px] font-semibold">Couldn't load the map</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{error?.message ?? 'The dev server did not respond.'}</p>
        <p className="mt-1 text-[12px] text-subtle">
          Make sure <code>npm run dev</code> is running, then retry.
        </p>
        <Button variant="primary" className="mt-4" onClick={onRetry}>
          Retry
        </Button>
      </div>
    </div>
  );
}

const SHORTCUTS: Array<[string[], string]> = [
  [['/'], 'Search bubbles'],
  [['C'], 'Open or close the Claude Code panel'],
  [['⇧', 'C'], 'Copy context for Claude Code'],
  [['N'], 'Add a bubble'],
  [['K'], 'Connect two bubbles'],
  [['F'], 'Fit the map to the screen'],
  [['L'], 'Re-layout'],
  [[MOD, 'Z'], 'Undo'],
  [[MOD, '⇧', 'Z'], 'Redo'],
  [['Esc'], 'Close panels / cancel'],
  [['?'], 'Show this list'],
];

export function ShortcutsDialog() {
  const open = useUi((s) => s.shortcutsOpen);
  const setOpen = useUi((s) => s.setShortcutsOpen);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-label="Keyboard shortcuts"
            initial={{ scale: 0.96, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="glass relative w-full max-w-[360px] rounded-[18px] p-2"
            style={{ background: 'var(--elevated)' }}
          >
            <div className="flex items-center justify-between px-3 py-2">
              <h2 className="text-[14px] font-semibold">Keyboard shortcuts</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="rounded-md p-1 text-subtle hover:bg-hover hover:text-fg">
                <X className="size-4" />
              </button>
            </div>
            <div className="px-1 pb-1">
              {SHORTCUTS.map(([keys, label]) => (
                <div key={label} className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] text-muted">
                  <span>{label}</span>
                  <span className="flex gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

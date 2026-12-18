import { useReactFlow } from '@xyflow/react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { FEATURE_GROUPS, GROUPS } from '../../shared/groups';
import { addFeature, updateFeature } from '../../shared/graphOps';
import type { FeatureGroupId, FeatureNode } from '../../shared/types';
import { focusNode } from '../lib/focus';
import { iconFor } from '../lib/icons';
import { searchNodes } from '../lib/search';
import { toast } from '../lib/toast';
import { useMap } from '../store/mapStore';
import { Button, cn, IconButton, Kbd } from './ui/primitives';

/**
 * A labelled form row. Pass `htmlFor` for a single input; without it the row is a
 * labelled group (so clicks on the caption never get forwarded to a button inside).
 */
function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  const captionId = useId();
  const caption = (
    <span className="mb-1.5 flex items-baseline justify-between text-[12px] font-medium text-muted">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span id={captionId}>{label}</span>}
      {hint && <span className="font-normal text-subtle">{hint}</span>}
    </span>
  );
  return htmlFor ? (
    <div>
      {caption}
      {children}
    </div>
  ) : (
    <div role="group" aria-labelledby={captionId}>
      {caption}
      {children}
    </div>
  );
}

const inputCls =
  'w-full rounded-[10px] border border-line-strong bg-hover px-3 text-[13.5px] text-fg outline-none transition-[border,box-shadow] placeholder:text-subtle focus:border-[rgba(139,124,246,0.6)] focus:shadow-[0_0_0_3px_rgba(139,124,246,0.18)]';

function ConnectPicker({ value, onChange, exclude }: { value: string[]; onChange: (ids: string[]) => void; exclude?: string }) {
  const graph = useMap((s) => s.graph)!;
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const options = useMemo(() => {
    const base = q.trim() ? searchNodes(graph, q, [], 30).map((h) => h.node) : graph.nodes.filter((n) => n.size !== 'minor');
    return base.filter((n) => n.id !== exclude && !value.includes(n.id)).slice(0, 30);
  }, [graph, q, value, exclude]);

  return (
    <div className="relative">
      <div className={cn(inputCls, 'flex min-h-10 flex-wrap items-center gap-1.5 px-2 py-1.5')}>
        {value.map((id, i) => {
          const n = byId.get(id);
          if (!n) return null;
          const color = n.size === 'hub' ? '#8b7cf6' : GROUPS[n.group].color;
          return (
            <span key={id} className="inline-flex h-6 items-center gap-1.5 rounded-full border pl-2 pr-1 text-[12px]" style={{ borderColor: `${color}66`, background: `${color}18` }}>
              {i === 0 && <span className="text-[10px] font-semibold uppercase tracking-wide text-subtle">near</span>}
              {n.label}
              <button type="button" aria-label={`Remove ${n.label}`} onClick={() => onChange(value.filter((v) => v !== id))} className="rounded-full p-0.5 text-subtle hover:bg-hover hover:text-fg">
                <X className="size-3" />
              </button>
            </span>
          );
        })}
        <div className="flex min-w-[120px] flex-1 items-center gap-1.5 px-1">
          <Search className="size-3.5 text-subtle" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (options[0]) {
                  onChange([...value, options[0].id]);
                  setQ('');
                }
              } else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1));
            }}
            placeholder={value.length ? 'Add another…' : 'Search bubbles to connect…'}
            className="h-6 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-subtle"
          />
        </div>
      </div>
      {open && options.length > 0 && (
        <div className="glass scrollbar-thin absolute inset-x-0 top-[calc(100%+6px)] z-10 max-h-52 overflow-y-auto rounded-xl p-1" style={{ background: 'var(--elevated)' }}>
          {options.map((n) => {
            const Icon = iconFor(n);
            const color = n.size === 'hub' ? '#8b7cf6' : GROUPS[n.group].color;
            return (
              <button
                key={n.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange([...value, n.id]);
                  setQ('');
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-hover"
              >
                <Icon className="size-3.5 shrink-0" style={{ color }} />
                <span className="flex-1 truncate">{n.label}</span>
                <span className="text-[11px] text-subtle">{n.size === 'minor' ? 'sub-feature' : n.size}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DialogBody({ editing, initialConnect, onClose }: { editing?: FeatureNode; initialConnect: string[]; onClose: () => void }) {
  const rf = useReactFlow();
  const graph = useMap((s) => s.graph)!;
  const firstConnect = graph.nodes.find((n) => n.id === initialConnect[0]);
  const [label, setLabel] = useState(editing?.label ?? '');
  const [size, setSize] = useState<'major' | 'minor'>(editing ? (editing.size === 'major' ? 'major' : 'minor') : firstConnect?.size === 'major' ? 'minor' : 'major');
  const [group, setGroup] = useState<FeatureGroupId>(
    editing && editing.group !== 'core' ? (editing.group as FeatureGroupId) : firstConnect && firstConnect.group !== 'core' ? (firstConnect.group as FeatureGroupId) : 'offers',
  );
  const [tagline, setTagline] = useState(editing?.tagline ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [connectTo, setConnectTo] = useState<string[]>(initialConnect);
  const nameRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const isHub = editing?.size === 'hub';

  useEffect(() => {
    const t = setTimeout(() => nameRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  const valid = label.trim().length > 0;
  const submit = () => {
    if (!valid) return;
    const s = useMap.getState();
    if (!s.graph) return;
    if (editing) {
      const { graph: next, changed } = updateFeature(s.graph, editing.id, {
        label,
        description,
        tagline,
        ...(isHub ? {} : { group, size }),
      });
      if (changed.length) {
        s.commit(next);
        s.pulse([editing.id]);
        toast.success(`Updated “${label.trim()}”`);
      }
      onClose();
      return;
    }
    const { graph: next, node } = addFeature(s.graph, { label, size, group, description, connectTo, tagline });
    s.commit(next);
    s.pulse([node.id]);
    onClose();
    setTimeout(() => focusNode(rf, node.id, { minZoom: 0.9 }), 80);
    toast.success(`Added “${node.label}”`, { action: { label: 'Undo', onClick: () => useMap.getState().undo() } });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          submit();
        }
      }}
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{editing ? 'Edit bubble' : 'Add a bubble'}</h2>
        <IconButton label="Close" onClick={onClose} className="-mr-1.5">
          <X className="size-4" />
        </IconButton>
      </div>

      <div className="scrollbar-thin max-h-[min(70dvh,620px)] space-y-4 overflow-y-auto px-5 py-4">
        <Field label="Name" htmlFor={`${uid}-name`}>
          <input id={`${uid}-name`} ref={nameRef} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="e.g. Grant research sprint" className={cn(inputCls, 'h-10')} />
        </Field>

        {!isHub && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1fr]">
            <Field label="Size">
              <div className="flex h-10 rounded-[10px] border border-line-strong bg-hover p-0.5">
                {(['major', 'minor'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    className={cn('flex-1 whitespace-nowrap rounded-[8px] px-3 text-[12.5px] font-medium transition-colors', size === s ? 'bg-panel-solid text-fg shadow-sm' : 'text-muted hover:text-fg')}
                  >
                    {s === 'major' ? 'Major' : 'Sub-feature'}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Tagline" hint="optional" htmlFor={`${uid}-tagline`}>
              <input id={`${uid}-tagline`} value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={80} placeholder="₹5k · 2 weeks" className={cn(inputCls, 'h-10')} />
            </Field>
          </div>
        )}

        {!isHub && (
          <Field label="Group">
            <div className="flex flex-wrap gap-1.5">
              {FEATURE_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroup(g.id as FeatureGroupId)}
                  className={cn(
                    'inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[12.5px] transition-colors',
                    group === g.id ? 'text-fg' : 'border-line-strong text-muted hover:text-fg',
                  )}
                  style={group === g.id ? { borderColor: g.color, background: `${g.color}22` } : undefined}
                >
                  <span className="size-2 rounded-full" style={{ background: g.color }} />
                  {g.label}
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field label="Description" hint="1–2 sentences" htmlFor={`${uid}-desc`}>
          <textarea
            id={`${uid}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="What it is and why it matters."
            className={cn(inputCls, 'resize-none py-2.5 leading-relaxed')}
          />
        </Field>

        {!editing && (
          <Field label="Connect to" hint={size === 'minor' ? 'first one = parent' : 'placed next to the first'}>
            <ConnectPicker value={connectTo} onChange={setConnectTo} />
          </Field>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
        <span className="hidden items-center gap-1 text-[11.5px] text-subtle sm:flex">
          <Kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd>↵</Kbd> to save
        </span>
        <div className="flex flex-1 justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={!valid}>
            {editing ? (
              'Save changes'
            ) : (
              <>
                <Plus className="size-4" /> Add bubble
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function NodeDialog() {
  const dialog = useMap((s) => s.dialog);
  const graph = useMap((s) => s.graph);
  const close = () => useMap.getState().openDialog(null);
  const editing = dialog?.mode === 'edit' ? graph?.nodes.find((n) => n.id === dialog.id) : undefined;
  const open = !!dialog && (dialog.mode === 'add' || !!editing);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="dialog"
          className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <div className="absolute inset-0 bg-black/45 backdrop-blur-[3px]" onClick={close} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={editing ? 'Edit bubble' : 'Add a bubble'}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="glass relative w-full max-w-[520px] overflow-hidden rounded-t-[20px] sm:rounded-[18px]"
            style={{ background: 'var(--elevated)' }}
          >
            <DialogBody key={dialog?.mode === 'edit' ? dialog.id : 'add'} editing={editing} initialConnect={dialog?.mode === 'add' ? (dialog.connectTo ?? []) : []} onClose={close} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

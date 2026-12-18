import { useReactFlow } from '@xyflow/react';
import { AnimatePresence, motion } from 'framer-motion';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GROUPS } from '../../../shared/groups';
import { focusNode } from '../../lib/focus';
import { searchNodes } from '../../lib/search';
import { useMap } from '../../store/mapStore';
import { useUi } from '../../store/uiStore';
import { iconFor } from '../../lib/icons';
import { cn, Kbd } from '../ui/primitives';

export function SearchBox({ className, autoFocus, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const rf = useReactFlow();
  const graph = useMap((s) => s.graph);
  const query = useMap((s) => s.search);
  const setSearch = useMap((s) => s.setSearch);
  const hiddenGroups = useMap((s) => s.hiddenGroups);
  const focusTick = useUi((s) => s.searchFocusTick);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const hits = useMemo(() => (graph ? searchNodes(graph, query, hiddenGroups) : []), [graph, query, hiddenGroups]);

  useEffect(() => {
    if (focusTick > 0 && inputRef.current?.offsetParent !== null) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusTick]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);
  useEffect(() => setActive(0), [query]);

  const pick = (id: string) => {
    focusNode(rf, id, { pulse: true, minZoom: 1 });
    setSearch('');
    setOpen(false);
    inputRef.current?.blur();
    onDone?.();
  };

  return (
    <div className={cn('relative', className)}>
      <div
        className={cn(
          'flex h-8 items-center gap-2 rounded-[9px] border border-transparent bg-hover px-2.5 transition-colors',
          'focus-within:border-[rgba(139,124,246,0.5)] focus-within:bg-transparent',
        )}
      >
        <Search className="size-[15px] shrink-0 text-subtle" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, hits.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter' && hits[active]) {
              e.preventDefault();
              pick(hits[active].node.id);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              if (query) setSearch('');
              else {
                inputRef.current?.blur();
                onDone?.();
              }
            }
          }}
          placeholder="Search bubbles"
          aria-label="Search bubbles"
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-subtle"
        />
        {query ? (
          <button type="button" aria-label="Clear search" className="text-subtle hover:text-fg" onMouseDown={(e) => e.preventDefault()} onClick={() => setSearch('')}>
            <X className="size-3.5" />
          </button>
        ) : (
          <Kbd className="hidden md:inline-flex">/</Kbd>
        )}
      </div>

      <AnimatePresence>
        {open && query.trim() && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="glass absolute left-0 top-[calc(100%+10px)] z-50 w-[min(340px,calc(100vw-24px))] overflow-hidden rounded-xl p-1.5"
            style={{ background: 'var(--elevated)' }}
          >
            {hits.length === 0 ? (
              <div className="px-3 py-4 text-center text-[12.5px] text-muted">No bubbles match “{query.trim()}”</div>
            ) : (
              hits.map((h, i) => {
                const Icon = iconFor(h.node);
                const color = h.node.size === 'hub' ? '#8b7cf6' : GROUPS[h.node.group].color;
                return (
                  <button
                    key={h.node.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(h.node.id)}
                    className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left', i === active && 'bg-hover')}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full" style={{ background: `${color}22`, color }}>
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-fg">{h.node.label}</span>
                      <span className="block truncate text-[11.5px] text-subtle">
                        {h.parentLabel ? `in ${h.parentLabel}` : h.node.size === 'hub' ? 'Hub' : GROUPS[h.node.group].label}
                        {!h.inLabel && ' · matched description'}
                      </span>
                    </span>
                    {i === active && <CornerDownLeft className="size-3.5 shrink-0 text-subtle" />}
                  </button>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

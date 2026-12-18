import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { ArrowUp, GripHorizontal, MessageSquarePlus, Sparkles, Square, Target, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { GROUPS } from '../../../shared/groups';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { PANEL_WIDTH } from '../../lib/focus';
import { useChat } from '../../store/chatStore';
import { useMap } from '../../store/mapStore';
import { useUi } from '../../store/uiStore';
import { cn, IconButton, Kbd } from '../ui/primitives';
import { MessageList } from './MessageList';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const RECT_KEY = 'hm-chat-rect';
const MIN_W = 340;
const MIN_H = 420;
const MARGIN = 16;

function clampRect(r: Rect): Rect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(Math.max(r.w, MIN_W), vw - MARGIN * 2);
  const h = Math.min(Math.max(r.h, MIN_H), vh - MARGIN * 2);
  return { w, h, x: Math.min(Math.max(r.x, MARGIN), vw - w - MARGIN), y: Math.min(Math.max(r.y, MARGIN), vh - h - MARGIN) };
}

function loadRect(): Rect | null {
  try {
    const r = JSON.parse(localStorage.getItem(RECT_KEY) ?? 'null');
    return r && typeof r.x === 'number' ? clampRect(r) : null;
  } catch {
    return null;
  }
}

function FocusChip() {
  const selected = useMap((s) => (s.selectedId ? s.graph?.nodes.find((n) => n.id === s.selectedId) : undefined));
  const dismissedFor = useChat((s) => s.focusDismissedFor);
  const dismiss = useChat((s) => s.dismissFocus);
  if (!selected || dismissedFor === selected.id) return null;
  const color = selected.size === 'hub' ? '#8b7cf6' : GROUPS[selected.group].color;
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mb-2 flex">
      <span
        className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border pl-2.5 pr-1 text-[12px] text-fg"
        style={{ borderColor: `${color}66`, background: `${color}16` }}
      >
        <Target className="size-3.5 shrink-0" style={{ color }} />
        <span className="shrink-0 text-muted">Talking about:</span>
        <span className="truncate font-medium">{selected.label}</span>
        <button
          type="button"
          aria-label="Don't send this bubble as context"
          onClick={() => dismiss(selected.id)}
          className="ml-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-subtle hover:bg-hover hover:text-fg"
        >
          <X className="size-3" />
        </button>
      </span>
    </motion.div>
  );
}

function Composer() {
  const draft = useChat((s) => s.draft);
  const setDraft = useChat((s) => s.setDraft);
  const send = useChat((s) => s.send);
  const stop = useChat((s) => s.stop);
  const streaming = useChat((s) => s.streaming);
  const focusTick = useChat((s) => s.inputFocusTick);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [draft]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const t = setTimeout(() => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 80);
    return () => clearTimeout(t);
  }, [focusTick]);

  const submit = () => {
    if (!streaming && draft.trim()) void send(draft);
  };

  return (
    <div className="shrink-0 border-t border-line px-3 pb-3 pt-2.5">
      <FocusChip />
      <div className="flex items-end gap-2 rounded-[14px] border border-line-strong bg-hover p-1.5 pl-3 transition-[border,box-shadow] focus-within:border-[rgba(139,124,246,0.55)] focus-within:shadow-[0_0_0_3px_rgba(139,124,246,0.15)]">
        <textarea
          ref={ref}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              ref.current?.blur();
            }
          }}
          rows={1}
          maxLength={8000}
          placeholder="Ask about the map, or suggest a feature…"
          aria-label="Message Claude"
          className="scrollbar-thin max-h-[168px] min-h-[24px] flex-1 resize-none bg-transparent py-1.5 text-[13.5px] leading-relaxed text-fg outline-none placeholder:text-subtle"
        />
        {streaming ? (
          <button
            type="button"
            onClick={stop}
            aria-label="Stop generating"
            className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-fg text-canvas transition-transform active:scale-95"
          >
            <Square className="size-3 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim()}
            aria-label="Send message"
            className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[linear-gradient(135deg,#ff6b5b,#8b7cf6)] text-white shadow-[0_6px_18px_-6px_rgba(139,124,246,0.9)] transition-[transform,opacity] active:scale-95 disabled:opacity-30 disabled:shadow-none"
          >
            <ArrowUp className="size-4" strokeWidth={2.4} />
          </button>
        )}
      </div>
      <div className="mt-1.5 hidden items-center justify-between px-1 text-[11px] text-subtle md:flex">
        <span>
          <Kbd>↵</Kbd> send · <Kbd>⇧</Kbd>
          <Kbd className="ml-0.5">↵</Kbd> new line
        </span>
        <span>claude-sonnet-5-5</span>
      </div>
    </div>
  );
}

function Header({ onPointerDown, onClose, grab }: { onPointerDown?: (e: RPointerEvent) => void; onClose: () => void; grab?: boolean }) {
  const newChat = useChat((s) => s.newChat);
  const hasMessages = useChat((s) => s.messages.length > 0);
  return (
    <div
      onPointerDown={onPointerDown}
      className={cn('flex h-12 shrink-0 select-none items-center gap-2.5 border-b border-line pl-3.5 pr-2', grab && 'cursor-grab active:cursor-grabbing')}
    >
      <div className="flex size-7 items-center justify-center rounded-[9px] bg-[linear-gradient(135deg,#ff6b5b,#8b7cf6_60%,#2dd4bf)] text-white">
        <Sparkles className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-[13.5px] font-semibold tracking-[-0.01em]">Map co-pilot</div>
        <div className="text-[11px] text-subtle">Claude · knows the whole map</div>
      </div>
      {grab && <GripHorizontal className="size-4 text-subtle opacity-60" />}
      <div className="flex items-center" onPointerDown={(e) => e.stopPropagation()}>
        <IconButton label="New chat" onClick={newChat} disabled={!hasMessages}>
          <MessageSquarePlus className="size-4" />
        </IconButton>
        <IconButton label="Close chat" shortcut="C" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}

function DesktopWindow({ onClose }: { onClose: () => void }) {
  const panelOpen = useMap((s) => !!s.selectedId);
  const [rect, setRect] = useState<Rect | null>(loadRect);
  const [interacting, setInteracting] = useState(false);
  const [, force] = useState(0);

  useEffect(() => {
    const onResize = () => {
      setRect((r) => (r ? clampRect(r) : r));
      force((n) => n + 1);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const defaultW = 404;
  const defaultH = Math.min(660, vh - 100);
  const effective: Rect = rect ?? {
    w: defaultW,
    h: defaultH,
    x: Math.max(MARGIN, vw - defaultW - 20 - (panelOpen && vw > 1100 ? PANEL_WIDTH + 12 : 0)),
    y: vh - defaultH - 20,
  };

  const startInteraction = useCallback(
    (e: RPointerEvent, mode: 'move' | 'resize') => {
      if (e.button !== 0) return;
      e.preventDefault();
      const start = { px: e.clientX, py: e.clientY, ...effective };
      setInteracting(true);
      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - start.px;
        const dy = ev.clientY - start.py;
        setRect(clampRect(mode === 'move' ? { ...start, x: start.x + dx, y: start.y + dy } : { ...start, w: start.w + dx, h: start.h + dy }));
      };
      const onUp = () => {
        setInteracting(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setRect((r) => {
          if (r) localStorage.setItem(RECT_KEY, JSON.stringify(r));
          return r;
        });
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [effective],
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 14, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="glass pointer-events-auto fixed z-40 flex flex-col overflow-hidden rounded-[18px]"
      style={{
        left: effective.x,
        top: effective.y,
        width: effective.w,
        height: effective.h,
        background: 'var(--elevated)',
        transition: interacting ? 'none' : 'left 320ms cubic-bezier(.2,.8,.2,1), top 320ms cubic-bezier(.2,.8,.2,1)',
        transformOrigin: 'bottom right',
      }}
      aria-label="Chat with Claude"
    >
      <Header grab onPointerDown={(e) => startInteraction(e, 'move')} onClose={onClose} />
      <MessageList />
      <Composer />
      <div
        onPointerDown={(e) => startInteraction(e, 'resize')}
        onDoubleClick={() => {
          localStorage.removeItem(RECT_KEY);
          setRect(null);
        }}
        role="separator"
        aria-label="Resize chat window"
        className="absolute bottom-0 right-0 size-5 cursor-nwse-resize touch-none"
        title="Drag to resize · double-click to reset"
      >
        <svg viewBox="0 0 10 10" className="absolute bottom-1.5 right-1.5 size-2.5 text-subtle">
          <path d="M9 1 1 9M9 5 5 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </div>
    </motion.section>
  );
}

function MobileSheet({ onClose }: { onClose: () => void }) {
  const controls = useDragControls();
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 700) onClose();
  };
  return (
    <>
      <motion.div
        className="fixed inset-0 z-40 bg-black/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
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
        className="glass pointer-events-auto fixed inset-x-0 bottom-0 z-50 flex h-[86dvh] flex-col overflow-hidden rounded-t-[22px] pb-[env(safe-area-inset-bottom)]"
        style={{ background: 'var(--elevated)' }}
        aria-label="Chat with Claude"
      >
        <div className="flex shrink-0 touch-none justify-center pt-2" onPointerDown={(e) => controls.start(e)}>
          <div className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
        <div className="touch-none" onPointerDown={(e) => controls.start(e)}>
          <Header onClose={onClose} />
        </div>
        <MessageList />
        <Composer />
      </motion.section>
    </>
  );
}

export function ChatWindow() {
  const open = useUi((s) => s.chatOpen);
  const setOpen = useUi((s) => s.setChatOpen);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const loadHistory = useChat((s) => s.loadHistory);
  const loaded = useChat((s) => s.historyLoaded);

  useEffect(() => {
    if (open && !loaded) void loadHistory();
  }, [open, loaded, loadHistory]);

  const close = () => setOpen(false);
  return <AnimatePresence>{open && (isMobile ? <MobileSheet key="sheet" onClose={close} /> : <DesktopWindow key="window" onClose={close} />)}</AnimatePresence>;
}

export function ChatFab() {
  const open = useUi((s) => s.chatOpen);
  const setOpen = useUi((s) => s.setChatOpen);
  const panelOpen = useMap((s) => !!s.selectedId);
  const streaming = useChat((s) => s.streaming);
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
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            setOpen(true);
            useChat.getState().focusInput();
          }}
          aria-label="Chat with Claude (C)"
          title="Chat with Claude (C)"
          className="pointer-events-auto fixed bottom-5 right-5 z-40 flex h-[52px] items-center gap-2 rounded-full bg-[linear-gradient(135deg,#ff6b5b_0%,#8b7cf6_55%,#2dd4bf_120%)] pl-4 pr-5 text-[13.5px] font-semibold text-white shadow-[0_14px_40px_-10px_rgba(139,124,246,0.85),inset_0_1px_0_rgba(255,255,255,0.3)]"
        >
          <span className="relative flex">
            <Sparkles className="size-[18px]" />
            {streaming && <span className="absolute -right-1 -top-1 size-2 animate-ping rounded-full bg-white" />}
          </span>
          <span className="hidden sm:inline">Ask Claude</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

import { useReactFlow } from '@xyflow/react';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, CircleStop, Link2, Pencil, Plus, Sparkles, Target, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { GROUPS } from '../../../shared/groups';
import type { ChatAction, ChatMessage } from '../../../shared/types';
import { focusNode } from '../../lib/focus';
import { useChat } from '../../store/chatStore';
import { useMap } from '../../store/mapStore';
import { cn } from '../ui/primitives';
import { Markdown } from './Markdown';

const ACTION_META = {
  added: { icon: Plus, verb: 'Added', tint: '#2DD4BF' },
  connected: { icon: Link2, verb: 'Connected', tint: '#8B7CF6' },
  updated: { icon: Pencil, verb: 'Updated', tint: '#FBBF24' },
  removed: { icon: Trash2, verb: 'Removed', tint: '#FF6B5B' },
} as const;

function ActionCard({ action }: { action: ChatAction }) {
  const rf = useReactFlow();
  const exists = useMap((s) => !!s.graph?.nodes.some((n) => n.id === action.nodeId));
  const group = useMap((s) => s.graph?.nodes.find((n) => n.id === action.nodeId)?.group);
  const meta = ACTION_META[action.kind];
  const Icon = meta.icon;
  const color = group && group !== 'core' ? GROUPS[group].color : meta.tint;
  const clickable = exists && action.kind !== 'removed';

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      disabled={!clickable}
      onClick={() => clickable && focusNode(rf, action.nodeId, { pulse: true })}
      className={cn(
        'group/card my-1 flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors',
        clickable ? 'cursor-pointer hover:bg-hover' : 'cursor-default',
      )}
      style={{ borderColor: `${color}55`, background: `linear-gradient(90deg, ${color}14, transparent 70%)` }}
      title={clickable ? 'Show on the map' : undefined}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full" style={{ background: `${meta.tint}24`, color: meta.tint }}>
        <Icon className="size-3.5" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1 text-[12.5px] leading-snug">
        <span className="font-semibold text-fg">
          {meta.verb}: {action.label}
        </span>
        {action.detail && <span className="text-muted"> {action.detail.startsWith('→') ? action.detail : `→ ${action.detail}`}</span>}
      </span>
      {clickable && <Target className="size-3.5 shrink-0 text-subtle opacity-0 transition-opacity group-hover/card:opacity-100" />}
    </motion.button>
  );
}

function StatusLine() {
  const status = useChat((s) => s.status);
  const label = status === 'tool' ? 'Updating the map' : 'Thinking';
  return (
    <div className="flex items-center gap-2 py-1 text-[12.5px]">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-violet opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-violet" />
      </span>
      <span className="shimmer-text font-medium">{label}…</span>
    </div>
  );
}

function Message({ m, isLast }: { m: ChatMessage; isLast: boolean }) {
  const streaming = useChat((s) => s.streaming);
  const status = useChat((s) => s.status);
  const live = isLast && streaming && m.role === 'assistant';

  if (m.role === 'user') {
    const text = m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('');
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-end gap-1">
        {m.focus && (
          <span className="flex items-center gap-1 text-[11px] text-subtle">
            <Target className="size-3" /> {m.focus.label}
          </span>
        )}
        <div className="max-w-[88%] whitespace-pre-wrap rounded-[16px] rounded-br-[6px] border border-line bg-hover px-3.5 py-2 text-[13.5px] leading-relaxed text-fg">
          {text}
        </div>
      </motion.div>
    );
  }

  const lastTextIdx = m.parts.map((p) => p.type).lastIndexOf('text');
  const showStatus = live && (m.parts.length === 0 || status === 'thinking' || status === 'tool');

  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#ff6b5b,#8b7cf6_60%,#2dd4bf)] text-white shadow-[0_4px_14px_-4px_rgba(139,124,246,0.8)]">
        <Sparkles className="size-3" />
      </div>
      <div className="min-w-0 flex-1">
        {m.parts.map((p, i) =>
          p.type === 'text' ? (
            p.text.trim() ? <Markdown key={i} text={p.text} streaming={live && i === lastTextIdx && status === 'writing'} /> : null
          ) : (
            <ActionCard key={i} action={p.action} />
          ),
        )}
        {showStatus && <StatusLine />}
        {m.status === 'stopped' && (
          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-subtle">
            <CircleStop className="size-3.5" /> Stopped
          </div>
        )}
        {m.status === 'error' && (
          <div className="mt-1.5 flex items-start gap-2 rounded-lg border border-[rgba(255,107,91,0.35)] bg-[rgba(255,107,91,0.08)] px-2.5 py-2 text-[12.5px] text-[#ff8a7d]">
            <AlertCircle className="mt-px size-3.5 shrink-0" />
            <span>{m.error ?? 'Something went wrong.'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

const SUGGESTIONS = [
  'What is our upsell path, and where does it leak?',
  'Which bubbles carry the most legal risk?',
  'I want to add a paid "pitch practice" session for founders.',
  'Where should Priyansh spend his 1.5 hours this week?',
];

function EmptyState() {
  const send = useChat((s) => s.send);
  const hasKey = useMap((s) => s.hasApiKey);
  return (
    <div className="flex min-h-full flex-col justify-end gap-4 pb-2">
      <div>
        <div className="mb-3 flex size-10 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#ff6b5b,#8b7cf6_60%,#2dd4bf)] text-white shadow-[0_10px_30px_-10px_rgba(139,124,246,0.9)]">
          <Sparkles className="size-5" />
        </div>
        <h3 className="text-[16px] font-semibold tracking-[-0.015em]">Your map co-pilot</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          Ask about any bubble, or pitch a new feature. Claude checks whether it's viable first, and only adds it to the map once you say yes.
        </p>
      </div>
      {hasKey === false && (
        <div className="rounded-xl border border-[rgba(251,191,36,0.35)] bg-[rgba(251,191,36,0.08)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#f5c451]">
          No API key found. Add <code className="font-semibold">ANTHROPIC_API_KEY</code> to <code className="font-semibold">.env</code> and restart <code className="font-semibold">npm run dev</code>.
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => send(s)}
            className="group/s flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-left text-[12.5px] text-muted transition-colors hover:border-line-strong hover:bg-hover hover:text-fg"
          >
            <span className="flex-1">{s}</span>
            <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover/s:opacity-100" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function MessageList() {
  const messages = useChat((s) => s.messages);
  const historyLoaded = useChat((s) => s.historyLoaded);
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The welcome screen reads top-down; conversations stick to the newest message.
    if (messages.length === 0) el.scrollTop = 0;
    else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, historyLoaded]);

  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      }}
      className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-4"
    >
      {!historyLoaded ? (
        <div className="space-y-3 pt-2">
          {[70, 90, 55].map((w) => (
            <div key={w} className="h-3 animate-pulse rounded bg-hover" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : messages.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-5">
          {messages.map((m, i) => (
            <Message key={m.id} m={m} isLast={i === messages.length - 1} />
          ))}
        </div>
      )}
    </div>
  );
}

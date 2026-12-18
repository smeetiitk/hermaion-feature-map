import { useReactFlow } from '@xyflow/react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Cable, Check, CloudAlert, Download, FileJson, FileWarning, Filter, ImageDown, Keyboard, LoaderCircle, Maximize, Moon,
  MoreHorizontal, Orbit, Plus, Redo2, RotateCcw, Search, Sun, Undo2, Upload,
} from 'lucide-react';
import { useState } from 'react';
import { FEATURE_GROUPS } from '../../../shared/groups';
import { exportImage, exportJson, importJson, openAddDialog, relayout, resetToSeed } from '../../lib/actions';
import { fitAll } from '../../lib/focus';
import { retrySave, useMap } from '../../store/mapStore';
import { useUi } from '../../store/uiStore';
import { MenuItem, MenuLabel, MenuSeparator, Popover } from '../ui/Popover';
import { cn, GroupDot, IconButton } from '../ui/primitives';
import { SearchBox } from './SearchBox';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';

function Divider() {
  return <div className="mx-1 h-5 w-px shrink-0 bg-line" />;
}

function GroupFilter() {
  const graph = useMap((s) => s.graph);
  const hidden = useMap((s) => s.hiddenGroups);
  const toggle = useMap((s) => s.toggleGroup);
  const showAll = useMap((s) => s.showAllGroups);
  const counts = new Map<string, number>();
  graph?.nodes.forEach((n) => counts.set(n.group, (counts.get(n.group) ?? 0) + 1));

  return (
    <Popover
      align="start"
      trigger={({ open, toggle: t }) => (
        <IconButton label="Filter by group" active={open || hidden.length > 0} onClick={t}>
          <Filter className="size-4" />
          {hidden.length > 0 && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-coral" />}
        </IconButton>
      )}
    >
      {() => (
        <div className="w-[236px]">
          <MenuLabel>Show groups</MenuLabel>
          {FEATURE_GROUPS.map((g) => {
            const on = !hidden.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => toggle(g.id)}
                className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-fg transition-colors hover:bg-hover"
              >
                <span
                  className={cn('flex size-4 items-center justify-center rounded-[5px] border transition-colors', on ? 'border-transparent' : 'border-line-strong')}
                  style={on ? { background: g.color } : undefined}
                >
                  {on && <Check className="size-3 text-black/80" strokeWidth={3} />}
                </span>
                <span className={cn('flex-1', !on && 'text-muted')}>{g.label}</span>
                <span className="text-[11px] tabular-nums text-subtle">{counts.get(g.id) ?? 0}</span>
              </button>
            );
          })}
          <MenuSeparator />
          <MenuItem icon={<RotateCcw />} onSelect={showAll}>
            Show all
          </MenuItem>
        </div>
      )}
    </Popover>
  );
}

export function Toolbar() {
  const rf = useReactFlow();
  const canUndo = useMap((s) => s.past.length > 0);
  const canRedo = useMap((s) => s.future.length > 0);
  const connectActive = useMap((s) => s.connect.active);
  const [mobileSearch, setMobileSearch] = useState(false);
  const setShortcutsOpen = useUi((s) => s.setShortcutsOpen);

  const toggleConnect = () => {
    const s = useMap.getState();
    if (s.connect.active) s.cancelConnect();
    else s.startConnect();
  };

  return (
    <div className="pointer-events-auto relative">
      <div className="glass flex h-11 items-center gap-0.5 rounded-[14px] px-1.5">
        <SearchBox className="hidden w-[224px] md:block" />
        <IconButton label="Search" className="md:hidden" onClick={() => setMobileSearch((v) => !v)} active={mobileSearch}>
          <Search className="size-4" />
        </IconButton>
        <GroupFilter />
        <Divider />
        <IconButton label="Add bubble" shortcut="N" onClick={openAddDialog}>
          <Plus className="size-[17px]" />
        </IconButton>
        <IconButton label={connectActive ? 'Cancel connect' : 'Connect two bubbles'} shortcut="K" active={connectActive} onClick={toggleConnect}>
          <Cable className="size-4" />
        </IconButton>
        <Divider />
        <IconButton label="Undo" shortcut={`${MOD} Z`} disabled={!canUndo} onClick={() => useMap.getState().undo()}>
          <Undo2 className="size-4" />
        </IconButton>
        <IconButton label="Redo" shortcut={`${MOD} ⇧ Z`} disabled={!canRedo} onClick={() => useMap.getState().redo()} className="hidden sm:inline-flex">
          <Redo2 className="size-4" />
        </IconButton>
        <Divider />
        <IconButton label="Re-layout" shortcut="L" onClick={() => relayout(rf)} className="hidden sm:inline-flex">
          <Orbit className="size-4" />
        </IconButton>
        <IconButton label="Fit view" shortcut="F" onClick={() => fitAll(rf, 500)} className="hidden sm:inline-flex">
          <Maximize className="size-[15px]" />
        </IconButton>
        <Popover
          align="end"
          trigger={({ open, toggle }) => (
            <IconButton label="Export, import and more" active={open} onClick={toggle}>
              <MoreHorizontal className="size-4" />
            </IconButton>
          )}
        >
          {(close) => {
            const run = (fn: () => void) => () => {
              close();
              fn();
            };
            return (
              <div className="w-[230px]">
                <div className="sm:hidden">
                  <MenuItem icon={<Redo2 />} onSelect={run(() => useMap.getState().redo())}>
                    Redo
                  </MenuItem>
                  <MenuItem icon={<Orbit />} onSelect={run(() => relayout(rf))}>
                    Re-layout
                  </MenuItem>
                  <MenuItem icon={<Maximize />} onSelect={run(() => fitAll(rf, 500))}>
                    Fit view
                  </MenuItem>
                  <MenuSeparator />
                </div>
                <MenuLabel>Export</MenuLabel>
                <MenuItem icon={<ImageDown />} onSelect={run(() => exportImage(rf))}>
                  Export as PNG
                </MenuItem>
                <MenuItem icon={<FileJson />} onSelect={run(exportJson)}>
                  Export JSON
                </MenuItem>
                <MenuItem icon={<Upload />} onSelect={run(() => importJson(rf))}>
                  Import JSON…
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={<Download />} onSelect={run(() => resetToSeed(rf))}>
                  Reset to seed data
                </MenuItem>
                <MenuItem icon={<Keyboard />} hint="?" onSelect={run(() => setShortcutsOpen(true))}>
                  Keyboard shortcuts
                </MenuItem>
              </div>
            );
          }}
        </Popover>
      </div>

      <AnimatePresence>
        {mobileSearch && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="glass absolute left-0 right-0 top-[calc(100%+8px)] rounded-[14px] p-1.5 md:hidden"
          >
            <SearchBox autoFocus onDone={() => setMobileSearch(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SaveStatus() {
  const saveState = useMap((s) => s.saveState);
  const fileError = useMap((s) => s.fileError);
  const live = useMap((s) => s.live);
  if (fileError) {
    return (
      <button
        type="button"
        onClick={() => useUi.getState().setClaudeOpen(true)}
        title={fileError.message}
        className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] text-[#ff7a6b] hover:bg-hover"
      >
        <FileWarning className="size-3.5" /> graph.json has errors
      </button>
    );
  }
  if (saveState === 'idle') return null;
  return (
    <div
      className="flex h-8 items-center gap-1.5 px-2 text-[12px] text-subtle"
      aria-live="polite"
      title={live === 'live' ? 'Saved to data/graph.json, and watching it for changes' : 'Saved to data/graph.json (live updates are off)'}
    >
      {saveState === 'saving' && (
        <>
          <LoaderCircle className="size-3.5 animate-spin" /> Saving
        </>
      )}
      {saveState === 'saved' && (
        <>
          <Check className="size-3.5 text-teal" /> Saved
        </>
      )}
      {saveState === 'error' && (
        <button type="button" onClick={retrySave} className="flex items-center gap-1.5 text-[#ff7a6b] hover:underline">
          <CloudAlert className="size-3.5" /> Not saved · Retry
        </button>
      )}
    </div>
  );
}

export function ThemeToggle() {
  const theme = useUi((s) => s.theme);
  const toggle = useUi((s) => s.toggleTheme);
  return (
    <IconButton label={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={toggle}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.18 }}
          className="flex"
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </motion.span>
      </AnimatePresence>
    </IconButton>
  );
}

export function Brand() {
  return (
    <div className="glass flex h-11 items-center gap-2.5 rounded-[14px] pl-2 pr-3.5">
      <img src="/favicon.svg" alt="" className="size-7 rounded-[8px]" />
      <div className="leading-tight">
        <div className="text-[13px] font-semibold tracking-[-0.01em] text-fg">Vulcan Ventureworks</div>
        <div className="text-[11px] text-subtle">Feature map</div>
      </div>
    </div>
  );
}

export { GroupDot };

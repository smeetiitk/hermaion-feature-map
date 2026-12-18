import { useReactFlow } from '@xyflow/react';
import { useEffect } from 'react';
import { openAddDialog, relayout } from '../lib/actions';
import { fitAll } from '../lib/focus';
import { copyContext } from '../lib/claude';
import { useMap } from '../store/mapStore';
import { useUi } from '../store/uiStore';

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Global keyboard shortcuts. Dialogs and popovers handle their own Escape first. */
export function useShortcuts() {
  const rf = useReactFlow();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map = useMap.getState();
      const ui = useUi.getState();
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (map.dialog) return; // the dialog owns the keyboard

      if (mod && key === 'z') {
        if (isTyping(e.target)) return; // let inputs undo their own text
        e.preventDefault();
        if (e.shiftKey) map.redo();
        else map.undo();
        return;
      }
      if (mod && key === 'y') {
        if (isTyping(e.target)) return;
        e.preventDefault();
        map.redo();
        return;
      }

      if (e.key === 'Escape') {
        if (ui.shortcutsOpen) return ui.setShortcutsOpen(false);
        if (map.connect.active) return map.cancelConnect();
        if (map.search) return map.setSearch('');
        if (map.selectedId) return map.select(null);
        if (ui.claudeOpen) return ui.setClaudeOpen(false);
        return;
      }

      if (mod || e.altKey || isTyping(e.target)) return;

      if (e.key === 'C' && e.shiftKey) {
        e.preventDefault();
        const node = map.selectedId ? map.graph?.nodes.find((n) => n.id === map.selectedId) : undefined;
        void copyContext(node);
        return;
      }

      switch (key) {
        case '/':
          e.preventDefault();
          ui.focusSearch();
          break;
        case 'c':
          e.preventDefault();
          ui.toggleClaude();
          break;
        case 'n':
          e.preventDefault();
          openAddDialog();
          break;
        case 'k':
          e.preventDefault();
          if (map.connect.active) map.cancelConnect();
          else map.startConnect();
          break;
        case 'f':
          e.preventDefault();
          fitAll(rf, 500);
          break;
        case 'l':
          e.preventDefault();
          relayout(rf);
          break;
        case '?':
          e.preventDefault();
          ui.setShortcutsOpen(!ui.shortcutsOpen);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rf]);
}

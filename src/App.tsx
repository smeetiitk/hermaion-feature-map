import { ReactFlowProvider } from '@xyflow/react';
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { FeatureCanvas } from './components/canvas/FeatureCanvas';
import { ClaudeFab, ClaudePanel } from './components/ClaudePanel';
import { DetailPanel } from './components/DetailPanel';
import { LiveSync } from './components/LiveSync';
import { NodeDialog } from './components/NodeDialog';
import { ConnectBanner, EmptyMapHint, ErrorScreen, LoadingScreen, ShortcutsDialog } from './components/Overlays';
import { Brand, SaveStatus, ThemeToggle, Toolbar } from './components/toolbar/Toolbar';
import { useShortcuts } from './hooks/useShortcuts';
import { useMap } from './store/mapStore';
import { useUi } from './store/uiStore';

function Workspace() {
  useShortcuts();
  return (
    <div className="relative h-full w-full overflow-hidden">
      <FeatureCanvas />

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto hidden lg:block">
          <Brand />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-2 lg:absolute lg:left-1/2 lg:top-3 lg:-translate-x-1/2">
          <Toolbar />
          <ConnectBanner />
        </div>
        <div className="glass pointer-events-auto hidden h-11 items-center gap-0.5 rounded-[14px] px-1.5 sm:flex">
          <SaveStatus />
          <ThemeToggle />
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 top-3 z-20 sm:hidden">
        <div className="pointer-events-auto absolute right-0 top-14">
          <div className="glass rounded-[12px] p-0.5">
            <ThemeToggle />
          </div>
        </div>
      </div>

      <DetailPanel />
      <EmptyMapHint />
      <ClaudeFab />
      <ClaudePanel />
      <NodeDialog />
      <ShortcutsDialog />
    </div>
  );
}

export default function App() {
  const status = useMap((s) => s.status);
  const loadError = useMap((s) => s.loadError);
  const load = useMap((s) => s.load);
  const theme = useUi((s) => s.theme);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ReactFlowProvider>
      <LiveSync />
      {status === 'loading' && <LoadingScreen />}
      {status === 'error' && <ErrorScreen error={loadError} onRetry={load} />}
      {status === 'ready' && <Workspace />}
      <Toaster
        theme={theme}
        position="top-center"
        offset={68}
        mobileOffset={{ top: 64 }}
        toastOptions={{
          style: {
            background: 'var(--elevated)',
            border: '1px solid var(--line-strong)',
            color: 'var(--fg)',
            backdropFilter: 'blur(16px)',
            fontFamily: 'inherit',
            fontSize: '13px',
          },
        }}
      />
    </ReactFlowProvider>
  );
}

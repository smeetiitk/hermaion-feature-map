import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { memo, type CSSProperties } from 'react';
import { GROUPS, lighten } from '../../../shared/groups';
import type { FeatureNode } from '../../../shared/types';
import { iconFor } from '../../lib/icons';

export interface BubbleData extends Record<string, unknown> {
  node: FeatureNode;
  /** Seconds to wait before the entrance animation (first load only). */
  enterDelay: number;
  /** Timestamp of the latest pulse request; changes re-trigger the pulse ring. */
  pulseAt?: number;
  isConnectSource: boolean;
}

export type BubbleNode = Node<BubbleData, 'hub' | 'major' | 'minor'>;

const spring = { type: 'spring', stiffness: 260, damping: 22, mass: 0.8 } as const;

function Handles() {
  return (
    <>
      <Handle type="target" position={Position.Top} className="hidden-handle" isConnectable={false} />
      <Handle type="source" position={Position.Bottom} className="hidden-handle" isConnectable={false} />
    </>
  );
}

function colorVars(node: FeatureNode): CSSProperties {
  const c = GROUPS[node.group].color;
  return { '--c': c, '--c-light': lighten(c, 0.35) } as CSSProperties;
}

function Pulse({ at }: { at?: number }) {
  if (!at || Date.now() - at > 6000) return null;
  return <span key={at} className="pulse-ring" />;
}

export const HubNode = memo(function HubNode({ data }: NodeProps<BubbleNode>) {
  const { node } = data;
  return (
    <motion.div
      className="bubble bubble-hub"
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ ...spring, delay: data.enterDelay }}
      style={{ '--c': '#8b7cf6' } as CSSProperties}
      title={node.label}
    >
      <Handles />
      <div className="hub-glow" />
      <div className="hub-ring" />
      <div className="hub-core">
        <div className="flex flex-col items-center gap-2 px-6">
          <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden className="opacity-95">
            <defs>
              <linearGradient id="hub-mark" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#FF6B5B" />
                <stop offset=".5" stopColor="#8B7CF6" />
                <stop offset="1" stopColor="#2DD4BF" />
              </linearGradient>
            </defs>
            <circle cx="16" cy="16" r="13" fill="none" stroke="url(#hub-mark)" strokeWidth="2.5" />
            <path d="M11 10.5l5 11 5-11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="text-[17px] font-semibold leading-tight tracking-[-0.02em] text-fg">{node.label}</div>
          <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted">Feature map</div>
        </div>
      </div>
      <Pulse at={data.pulseAt} />
    </motion.div>
  );
});

export const MajorNode = memo(function MajorNode({ data }: NodeProps<BubbleNode>) {
  const { node } = data;
  const Icon = iconFor(node);
  return (
    <motion.div
      className={`bubble bubble-major ${data.isConnectSource ? 'is-source' : ''}`}
      initial={{ scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ ...spring, delay: data.enterDelay }}
      style={colorVars(node)}
    >
      <Handles />
      <div className="flex w-full flex-col items-center gap-1.5 px-3.5">
        <Icon className="icon size-[22px]" strokeWidth={1.75} aria-hidden />
        <div className="line-clamp-3 text-[13.5px] font-semibold leading-[1.18] tracking-[-0.015em]">{node.label}</div>
        {node.tagline && <div className="line-clamp-2 text-[10.5px] font-medium leading-tight text-muted">{node.tagline}</div>}
      </div>
      <Pulse at={data.pulseAt} />
    </motion.div>
  );
});

export const MinorNode = memo(function MinorNode({ data }: NodeProps<BubbleNode>) {
  const { node } = data;
  const Icon = iconFor(node);
  return (
    <motion.div
      className={`bubble bubble-minor ${data.isConnectSource ? 'is-source' : ''}`}
      initial={{ scale: 0.3, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ ...spring, delay: data.enterDelay }}
      style={colorVars(node)}
    >
      <Handles />
      <Icon className="icon size-[22px]" strokeWidth={1.75} aria-hidden />
      <div className="minor-label">{node.label}</div>
      <Pulse at={data.pulseAt} />
    </motion.div>
  );
});

export const nodeTypes = { hub: HubNode, major: MajorNode, minor: MinorNode };

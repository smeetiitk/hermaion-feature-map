import type { GroupId } from './types.ts';

export interface GroupMeta {
  id: GroupId;
  label: string;
  color: string;
  /** Default icon key for bubbles in this group. */
  icon: string;
}

export const GROUPS: Record<GroupId, GroupMeta> = {
  core: { id: 'core', label: 'Vulcan Ventureworks', color: '#E8E8EC', icon: 'sparkles' },
  offers: { id: 'offers', label: 'Offers', color: '#FF6B5B', icon: 'package' },
  ai: { id: 'ai', label: 'AI engine', color: '#8B7CF6', icon: 'cpu' },
  delivery: { id: 'delivery', label: 'Delivery and data', color: '#2DD4BF', icon: 'database' },
  acquisition: { id: 'acquisition', label: 'Customer acquisition', color: '#FBBF24', icon: 'magnet' },
  team: { id: 'team', label: 'Team', color: '#38BDF8', icon: 'users' },
  guardrails: { id: 'guardrails', label: 'Guardrails', color: '#94A3B8', icon: 'shield-check' },
};

export const FEATURE_GROUPS = Object.values(GROUPS).filter((g) => g.id !== 'core');

/** Blend a hex colour with white (amount 0..1) for the lighter minor-bubble tone. */
export function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

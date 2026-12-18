/** Icon keys a bubble can use. The client maps each key to a lucide-react icon. */
export const ICON_KEYS = [
  'sparkles', 'package', 'cpu', 'database', 'magnet', 'users', 'shield-check',
  'scan-search', 'rocket', 'repeat', 'graduation-cap', 'puzzle', 'bot',
  'microscope', 'target', 'building-2', 'send', 'triangle-alert', 'file-check',
  'crosshair', 'presentation', 'list-checks', 'mails', 'calendar-check', 'notebook-pen',
  'chart-column', 'file-text', 'megaphone', 'contact', 'signature', 'chart-line',
  'kanban', 'clipboard-check', 'calendar-range', 'database-zap', 'layout-template',
  'user-round-check', 'landmark', 'folder-lock', 'search', 'briefcase', 'palette',
  'flask-conical', 'send-horizontal', 'handshake', 'map-pin', 'message-square-text',
  'quote', 'stethoscope', 'users-round', 'zap', 'award', 'user-check', 'ban', 'scale',
  'phone', 'at-sign', 'telescope', 'brain', 'bot-message-square', 'pen-tool', 'coins',
  'lightbulb', 'globe', 'heart-handshake', 'trophy', 'wallet', 'line-chart', 'gauge',
  'calendar', 'mail', 'video', 'book-open', 'wrench', 'factory', 'cog',
] as const;

export type IconKey = (typeof ICON_KEYS)[number];

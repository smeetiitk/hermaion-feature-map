import {
  AtSign, Award, Ban, BookOpen, Bot, BotMessageSquare, Brain, Briefcase, Building2, Calendar, CalendarCheck,
  CalendarRange, ChartColumn, ChartLine, ClipboardCheck, Cog, Coins, Contact, Cpu, Crosshair, Database, DatabaseZap,
  Factory, FileCheck, FileText, FlaskConical, FolderLock, Gauge, Globe, GraduationCap, Handshake, HeartHandshake,
  Kanban, Landmark, LayoutTemplate, Lightbulb, ListChecks, Magnet, Mail, Mails, MapPin, Megaphone, MessageSquareText,
  Microscope, NotebookPen, Package, Palette, PenTool, Phone, Presentation, Puzzle, Quote, Repeat, Rocket, Scale,
  ScanSearch, Search, Send, SendHorizontal, ShieldCheck, Signature, Sparkles, Stethoscope, Target, Telescope,
  TriangleAlert, Trophy, UserCheck, UserRoundCheck, Users, UsersRound, Video, Wallet, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react';
import { GROUPS } from '../../shared/groups';
import type { IconKey } from '../../shared/icons';
import type { FeatureNode } from '../../shared/types';

export const ICONS: Record<IconKey, LucideIcon> = {
  sparkles: Sparkles, package: Package, cpu: Cpu, database: Database, magnet: Magnet, users: Users,
  'shield-check': ShieldCheck, 'scan-search': ScanSearch, rocket: Rocket, repeat: Repeat,
  'graduation-cap': GraduationCap, puzzle: Puzzle, bot: Bot, microscope: Microscope, target: Target,
  'building-2': Building2, send: Send, 'triangle-alert': TriangleAlert, 'file-check': FileCheck,
  crosshair: Crosshair, presentation: Presentation, 'list-checks': ListChecks, mails: Mails,
  'calendar-check': CalendarCheck, 'notebook-pen': NotebookPen, 'chart-column': ChartColumn,
  'file-text': FileText, megaphone: Megaphone, contact: Contact, signature: Signature, 'chart-line': ChartLine,
  kanban: Kanban, 'clipboard-check': ClipboardCheck, 'calendar-range': CalendarRange, 'database-zap': DatabaseZap,
  'layout-template': LayoutTemplate, 'user-round-check': UserRoundCheck, landmark: Landmark,
  'folder-lock': FolderLock, search: Search, briefcase: Briefcase, palette: Palette, 'flask-conical': FlaskConical,
  'send-horizontal': SendHorizontal, handshake: Handshake, 'map-pin': MapPin,
  'message-square-text': MessageSquareText, quote: Quote, stethoscope: Stethoscope, 'users-round': UsersRound,
  zap: Zap, award: Award, 'user-check': UserCheck, ban: Ban, scale: Scale, phone: Phone, 'at-sign': AtSign,
  telescope: Telescope, brain: Brain, 'bot-message-square': BotMessageSquare, 'pen-tool': PenTool, coins: Coins,
  lightbulb: Lightbulb, globe: Globe, 'heart-handshake': HeartHandshake, trophy: Trophy, wallet: Wallet,
  'line-chart': ChartLine, gauge: Gauge, calendar: Calendar, mail: Mail, video: Video, 'book-open': BookOpen,
  wrench: Wrench, factory: Factory, cog: Cog,
};

export function iconFor(node: Pick<FeatureNode, 'icon' | 'group'>): LucideIcon {
  return ICONS[node.icon as IconKey] ?? ICONS[GROUPS[node.group].icon as IconKey] ?? Sparkles;
}

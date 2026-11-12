import type { ComponentType } from 'react';
import {
  ArrowUpRight, Bell, Calendar, ChartColumn, ChevronDown, ChevronLeft, ChevronRight, CircleCheck,
  ClipboardCheck, Download, EllipsisVertical, FileSearch, FileText, Funnel, House, LayoutDashboard,
  Plus, Search, Settings, ShieldCheck, SlidersHorizontal, TrendingDown, TrendingUp, TriangleAlert,
  Users, X,
} from 'lucide-react';

const ICONS = {
  'arrow-up-right': ArrowUpRight, bell: Bell, calendar: Calendar, 'chart-column': ChartColumn,
  'chevron-down': ChevronDown, 'chevron-left': ChevronLeft, 'chevron-right': ChevronRight,
  'circle-check': CircleCheck, 'clipboard-check': ClipboardCheck, download: Download,
  'ellipsis-vertical': EllipsisVertical, 'file-search': FileSearch, 'file-text': FileText, funnel: Funnel,
  house: House, 'layout-dashboard': LayoutDashboard, plus: Plus, search: Search, settings: Settings,
  'shield-check': ShieldCheck, 'sliders-horizontal': SlidersHorizontal, 'trending-down': TrendingDown,
  'trending-up': TrendingUp, 'triangle-alert': TriangleAlert, users: Users, x: X,
} as const;

export type IconName = keyof typeof ICONS;
/** Ícone do design system (por nome) ou qualquer componente do lucide-react. */
export type IconLike = IconName | ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

export interface IconProps { name: IconLike; size?: number; strokeWidth?: number; title?: string; className?: string }

/** Ícone de traço (Lucide), cor = currentColor, traço 1,75. */
export function Icon({ name, size = 20, strokeWidth = 1.75, title, className }: IconProps) {
  const C = typeof name === 'string' ? ICONS[name] : name;
  return (
    <C
      size={size}
      strokeWidth={strokeWidth}
      className={['ma-icon', className].filter(Boolean).join(' ')}
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    />
  );
}

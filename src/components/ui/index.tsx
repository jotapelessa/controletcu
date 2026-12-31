import React from 'react';

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

/**
 * Container padrão de página para todas as 12 abas do TCU Auditor.
 * Garante ritmo vertical uniforme (`space-y-6`) e zero overflow horizontal.
 */
export const PageContainer: React.FC<PageContainerProps> = ({ children, className = '', id }) => (
  <div id={id} className={`w-full min-w-0 space-y-5 sm:space-y-6 ${className}`.trim()}>
    {children}
  </div>
);

interface SectionHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Cabeçalho simétrico de seção com título à esquerda e ações alinhadas à direita.
 */
export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  badge,
  actions,
  className = '',
}) => (
  <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E293B] ${className}`.trim()}>
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base sm:text-lg font-display font-semibold text-white tracking-tight truncate">
          {title}
        </h2>
        {badge}
      </div>
      {subtitle && <p className="text-xs text-[#94A3B8] leading-relaxed">{subtitle}</p>}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
      </div>
    )}
  </div>
);

interface SurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  highlight?: boolean;
  id?: string;
}

/**
 * Card principal padronizado (Opção A — Operacional/Denso: `rounded-xl p-4 sm:p-5 h-full flex flex-col`).
 */
export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  children,
  className = '',
  highlight = false,
  id,
}) => (
  <div
    id={id}
    className={`bg-[#0F172A] border ${
      highlight ? 'border-[#C5A059]/40' : 'border-[#1E293B]'
    } rounded-xl p-4 sm:p-5 h-full flex flex-col min-w-0 ${className}`.trim()}
  >
    {children}
  </div>
);

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  unit?: React.ReactNode;
  description?: React.ReactNode;
  accent?: 'gold' | 'emerald' | 'sky' | 'rose' | 'white';
  className?: string;
}

const ACCENT_MAP: Record<NonNullable<KpiCardProps['accent']>, string> = {
  gold: 'text-[#C5A059]',
  emerald: 'text-emerald-400',
  sky: 'text-sky-400',
  rose: 'text-rose-400',
  white: 'text-white',
};

/**
 * Card de indicador simétrico com alinhamento tabular (`tabular-nums`) e rodapé alinhado na base.
 */
export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  unit,
  description,
  accent = 'gold',
  className = '',
}) => (
  <SurfaceCard className={`hover:border-[#C5A059]/30 transition-colors ${className}`.trim()}>
    <span className="text-[10px] font-mono font-bold text-[#94A3B8] uppercase tracking-widest block">
      {label}
    </span>
    <div className="flex items-baseline gap-2 mt-2">
      <p className={`text-2xl sm:text-3xl font-bold font-display tabular-nums ${ACCENT_MAP[accent]}`}>
        {value}
      </p>
      {unit && <span className="text-xs text-[#94A3B8] font-mono">{unit}</span>}
    </div>
    {description && (
      <p className="text-[11px] text-[#94A3B8] leading-relaxed mt-auto pt-2 font-mono">
        {description}
      </p>
    )}
  </SurfaceCard>
);

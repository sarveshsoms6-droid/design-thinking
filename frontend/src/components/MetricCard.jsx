import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { SourceBadge, formatRelativeTime } from './StatusBadge';

export default function MetricCard({
  title,
  subtitle,
  value,
  unit = '',
  icon: Icon,
  progress = null,
  statusLabel,
  statusTone = 'normal', // 'normal' | 'warning' | 'critical' | 'neutral'
  lastUpdated,
  source = 'DEMO',
  isSimulated = false,
  accentClass = 'bg-agro-100 text-agro-700',
  barColorClass = 'bg-agro-500',
  extraFooter = null,
}) {
  const { t } = useLanguage();

  const toneStyles = {
    normal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    critical: 'bg-rose-50 text-rose-700 border-rose-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const hasValidValue = value !== null && value !== undefined && !Number.isNaN(value);
  const isLongTextValue = hasValidValue && String(value).length > 8;

  return (
    <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {Icon && (
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accentClass}`}>
                <Icon className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-semibold leading-snug text-slate-800">{title}</h3>
              {subtitle && <p className="text-xs leading-snug text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <SourceBadge source={source} isSimulated={isSimulated} />
        </div>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span
              className={`tabular-nums font-bold tracking-tight text-slate-900 ${
                isLongTextValue ? 'text-xl leading-tight' : 'text-3xl'
              }`}
            >
              {hasValidValue ? value : '--'}
            </span>
            {hasValidValue && unit && (
              <span className="text-sm font-semibold text-slate-500">{unit}</span>
            )}
          </div>
          {statusLabel && (
            <span
              className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                toneStyles[statusTone] || toneStyles.neutral
              }`}
            >
              {statusLabel}
            </span>
          )}
        </div>

        {progress !== null && (
          <div className="mt-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColorClass}`}
                style={{ width: `${Math.max(0, Math.min(100, Number(progress) || 0))}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span>
          {t('common.lastUpdated')}:{' '}
          <strong className="font-medium text-slate-700">
            {formatRelativeTime(lastUpdated, t)}
          </strong>
        </span>
        {extraFooter}
      </div>
    </div>
  );
}

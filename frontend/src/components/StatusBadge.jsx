import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

export function SourceBadge({ source = 'DEMO', isSimulated = false }) {
  const { t } = useLanguage();

  if (isSimulated) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-indigo-700">
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
        {t('common.simulated')}
      </span>
    );
  }

  if (source === 'LIVE') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-emerald-700">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
        {t('common.live')}
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      {t('common.demo')}
    </span>
  );
}

export function ConnectionBadge({ status = 'disconnected' }) {
  const { t } = useLanguage();
  const norm = String(status).toLowerCase();

  if (norm === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
        {t('common.connected')}
      </span>
    );
  }

  if (norm === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
        <span className="h-2 w-2 animate-ping rounded-full bg-amber-500" />
        {t('common.reconnecting')}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
      <span className="h-2 w-2 rounded-full bg-rose-500" />
      {t('common.disconnected')}
    </span>
  );
}

export function SeverityBadge({ severity = 'info' }) {
  const { t } = useLanguage();
  const norm = String(severity).toLowerCase();

  if (norm === 'critical') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
        {t('alerts.sevCritical')}
      </span>
    );
  }
  if (norm === 'warning') {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        {t('alerts.sevWarning')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
      {t('alerts.sevInfo')}
    </span>
  );
}

export function formatRelativeTime(isoString, t) {
  if (!isoString) return t('common.never');
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return t('common.never');
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 5) return t('common.justNow');
  if (diffSec < 60) return t('common.secondsAgo', { n: diffSec });
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t('common.minutesAgo', { n: diffMin });
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

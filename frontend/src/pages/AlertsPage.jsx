import React, { useState } from 'react';
import { Bell, CheckCheck, AlertTriangle, AlertCircle, Info } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { SeverityBadge, SourceBadge, formatRelativeTime } from '../components/StatusBadge';
import { api } from '../services/api';

export default function AlertsPage({ alerts = [], onRefreshAlerts }) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const filtered = alerts.filter((a) => {
    if (unreadOnly && a.acknowledged) return false;
    if (filter !== 'ALL' && String(a.severity).toUpperCase() !== filter) return false;
    return true;
  });

  const handleAck = async (id) => {
    try {
      await api.acknowledgeAlert(id);
      if (onRefreshAlerts) onRefreshAlerts();
    } catch {
      // handled silently
    }
  };

  const handleAckAll = async () => {
    try {
      await api.acknowledgeAllAlerts();
      if (onRefreshAlerts) onRefreshAlerts();
    } catch {
      // handled silently
    }
  };

  const iconFor = (sev) => {
    const s = String(sev).toLowerCase();
    if (s === 'critical') return <AlertCircle className="h-5 w-5 text-rose-600" />;
    if (s === 'warning') return <AlertTriangle className="h-5 w-5 text-amber-600" />;
    return <Info className="h-5 w-5 text-sky-600" />;
  };

  return (
    <div className="space-y-6">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL', label: t('alerts.filterAll') },
            { id: 'CRITICAL', label: t('alerts.filterCritical') },
            { id: 'WARNING', label: t('alerts.filterWarning') },
            { id: 'INFO', label: t('alerts.filterInfo') },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-agro-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <label className="ml-2 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded border-slate-300 text-agro-600 focus:ring-agro-500"
            />
            {t('alerts.unreadOnly')}
          </label>
        </div>

        <button
          onClick={handleAckAll}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <CheckCheck className="h-4 w-4 text-agro-600" />
          {t('common.clearAll')}
        </button>
      </div>

      {/* Alert List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-center shadow-sm">
            <Bell className="h-8 w-8 text-agro-400" />
            <p className="mt-2 text-sm font-medium text-slate-600">{t('alerts.noAlerts')}</p>
          </div>
        ) : (
          filtered.map((alert) => {
            const title = t(`alerts.types.${alert.alert_type}.title`);
            const body = t(`alerts.types.${alert.alert_type}.body`, alert.params || {});
            return (
              <div
                key={alert.id}
                className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 shadow-xs transition-opacity ${
                  alert.acknowledged
                    ? 'border-slate-200 bg-white/70 opacity-70'
                    : String(alert.severity).toLowerCase() === 'critical'
                    ? 'border-rose-200 bg-rose-50/40'
                    : 'border-amber-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">{iconFor(alert.severity)}</div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {title !== `alerts.types.${alert.alert_type}.title` ? title : alert.alert_type}
                      </span>
                      <SeverityBadge severity={alert.severity} />
                      <SourceBadge source={alert.mode || 'DEMO'} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {body !== `alerts.types.${alert.alert_type}.body` ? body : alert.message}
                    </p>
                    <div className="mt-1.5 text-[11px] text-slate-400">
                      {formatRelativeTime(alert.created_at, t)} ·{' '}
                      {alert.created_at ? new Date(alert.created_at).toLocaleString() : ''}
                    </div>
                  </div>
                </div>

                {!alert.acknowledged && (
                  <button
                    onClick={() => handleAck(alert.id)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {t('common.acknowledge')}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

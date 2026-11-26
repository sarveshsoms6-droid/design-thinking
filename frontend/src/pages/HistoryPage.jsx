import React, { useEffect, useState } from 'react';
import { Download, Filter, Info, History } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { SourceBadge } from '../components/StatusBadge';

export default function HistoryPage() {
  const { t } = useLanguage();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [modeFilter, setModeFilter] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await api.getIrrigationHistory({
        start_date: startDate,
        end_date: endDate,
        mode: modeFilter,
      });
      setSessions(data.sessions || []);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [startDate, endDate, modeFilter]);

  const formatDuration = (sec) => {
    if (sec === null || sec === undefined) return '--';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  };

  const translateOutcome = (outcome) => {
    if (outcome === 'RUNNING') return t('history.runningNow');
    if (outcome === 'SAFETY_STOP') return t('history.stoppedSafety');
    if (outcome === 'EMERGENCY_STOP') return t('history.stoppedEmergency');
    if (outcome === 'MANUAL_STOP') return t('history.stoppedManual');
    return t('history.completed');
  };

  const csvUrl = api.getHistoryCsvUrl({
    start_date: startDate,
    end_date: endDate,
    mode: modeFilter,
  });

  return (
    <div className="space-y-6">
      {/* Water Estimate Disclaimer */}
      <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-950">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
        <p className="text-xs font-medium leading-relaxed">{t('history.waterDisclaimer')}</p>
      </div>

      {/* Filters & CSV Export */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              {t('history.dateFrom')}
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              {t('history.dateTo')}
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Filter className="h-3.5 w-3.5" />
                {t('history.modeFilter')}
              </span>
            </label>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="mt-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            >
              <option value="">{t('history.allModes')}</option>
              <option value="LIVE">{t('common.live')}</option>
              <option value="DEMO">{t('common.demo')}</option>
            </select>
          </div>
        </div>

        <a
          href={csvUrl}
          download="agrosage_irrigation_history.csv"
          className="inline-flex items-center gap-2 rounded-xl bg-agro-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-agro-700"
        >
          <Download className="h-4 w-4" />
          {t('common.exportCsv')}
        </a>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-5 w-5 text-agro-600" />
          <h3 className="text-base font-bold text-slate-900">{t('history.title')}</h3>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
        ) : sessions.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">{t('history.noHistory')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-3">{t('history.colDate')}</th>
                  <th className="py-3 pr-3">{t('history.colStart')}</th>
                  <th className="py-3 pr-3">{t('history.colEnd')}</th>
                  <th className="py-3 pr-3">{t('history.colDuration')}</th>
                  <th className="py-3 pr-3">{t('history.colStatus')}</th>
                  <th className="py-3 pr-3">{t('history.colBefore')}</th>
                  <th className="py-3 pr-3">{t('history.colAfter')}</th>
                  <th className="py-3 pr-3">{t('history.colWater')}</th>
                  <th className="py-3">{t('history.colSource')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 tabular-nums font-medium text-slate-800">
                      {row.start_time ? new Date(row.start_time).toLocaleDateString() : '--'}
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-slate-600">
                      {row.start_time ? new Date(row.start_time).toLocaleTimeString() : '--'}
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-slate-600">
                      {row.end_time ? new Date(row.end_time).toLocaleTimeString() : '--'}
                    </td>
                    <td className="py-3 pr-3 tabular-nums font-semibold text-slate-800">
                      {formatDuration(row.duration_seconds)}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.outcome === 'RUNNING'
                            ? 'bg-emerald-100 text-emerald-800'
                            : row.outcome === 'SAFETY_STOP' || row.outcome === 'EMERGENCY_STOP'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {translateOutcome(row.outcome)}
                      </span>
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-slate-700">
                      {row.moisture_before !== null && row.moisture_before !== undefined
                        ? `${Number(row.moisture_before).toFixed(1)}%`
                        : '--'}
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-slate-700">
                      {row.moisture_after !== null && row.moisture_after !== undefined
                        ? `${Number(row.moisture_after).toFixed(1)}%`
                        : '--'}
                    </td>
                    <td className="py-3 pr-3 tabular-nums">
                      <span className="font-semibold text-slate-800">
                        ~{Number(row.estimated_water_liters ?? 0).toFixed(1)} {t('common.unitLiters')}
                      </span>
                      <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        {row.flow_sensor_connected ? t('common.hardware') : t('common.estimated')}
                      </span>
                    </td>
                    <td className="py-3">
                      <SourceBadge source={row.mode || 'DEMO'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

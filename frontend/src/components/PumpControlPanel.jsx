import React from 'react';
import { Power, Loader2, ShieldAlert, OctagonAlert, Clock } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { SourceBadge } from './StatusBadge';

export default function PumpControlPanel({
  pumpOn,
  pendingCommand,
  pumpError,
  runtimeSeconds = 0,
  mode,
  canStartPump = true,
  blockReason = '',
  onRequestStart,
  onRequestStop,
  onRequestEmergencyStop,
}) {
  const { t } = useLanguage();

  const formatDuration = (sec) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">{t('dashboard.pumpControlTitle')}</h3>
          <SourceBadge source={mode} />
        </div>

        {/* Status box */}
        <div
          className={`mt-4 flex items-center justify-between rounded-xl border p-4 ${
            pendingCommand
              ? 'border-amber-200 bg-amber-50'
              : pumpOn
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                pendingCommand
                  ? 'bg-amber-100 text-amber-700'
                  : pumpOn
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {pendingCommand ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Power className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {pendingCommand
                  ? t('common.pendingAck')
                  : pumpOn
                  ? t('common.on')
                  : t('common.off')}
              </div>
              <div className="text-xs text-slate-600">
                {pumpOn ? t('dashboard.pumpRunningNote') : t('dashboard.pumpStoppedNote')}
              </div>
            </div>
          </div>

          {pumpOn && (
            <div className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-emerald-700 shadow-xs">
              <Clock className="h-3.5 w-3.5" />
              <span className="tabular-nums">{formatDuration(runtimeSeconds)}</span>
            </div>
          )}
        </div>

        {/* Safety block warning */}
        {!pumpOn && !canStartPump && blockReason && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{blockReason}</span>
          </div>
        )}

        {/* Command acknowledgement / error banner */}
        {pumpError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{pumpError}</span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="mt-5 space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={onRequestStart}
            disabled={Boolean(pendingCommand) || pumpOn || !canStartPump}
            className="flex items-center justify-center gap-2 rounded-xl bg-agro-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-agro-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Power className="h-4 w-4" />
            {t('dashboard.startPump')}
          </button>
          <button
            onClick={onRequestStop}
            disabled={Boolean(pendingCommand) || !pumpOn}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Power className="h-4 w-4" />
            {t('dashboard.stopPump')}
          </button>
        </div>

        <button
          onClick={onRequestEmergencyStop}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100"
        >
          <OctagonAlert className="h-4 w-4" />
          {t('common.emergencyStop')}
        </button>

        <p className="text-[11px] text-slate-500">{t('dashboard.quickSafetyNote')}</p>
      </div>
    </div>
  );
}

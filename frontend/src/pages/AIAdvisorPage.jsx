import React from 'react';
import {
  BrainCircuit,
  ShieldCheck,
  ShieldAlert,
  Droplets,
  Clock,
  CloudRain,
  Power,
  Cpu,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { SourceBadge } from '../components/StatusBadge';

export default function AIAdvisorPage({
  dashboardData,
  pendingCommand,
  onRequestStartPump,
  onRequestStopPump,
}) {
  const { t } = useLanguage();
  const advisor = dashboardData?.advisor || {};
  const reading = dashboardData?.reading || {};
  const weather = dashboardData?.weather || {};
  const mode = dashboardData?.mode || 'DEMO';
  const pumpOn = Boolean(reading.pump_status);

  const safetyChecks = advisor.safety_checks || [];
  const features = advisor.feature_vector || {};

  const actionColor =
    advisor.action_code === 'IRRIGATE_NOW' || advisor.action_code === 'CONTINUE_IRRIGATION'
      ? 'border-agro-300 bg-agro-50/70'
      : advisor.action_code?.startsWith('STOP_')
      ? 'border-rose-300 bg-rose-50/70'
      : 'border-sky-200 bg-sky-50/60';

  return (
    <div className="space-y-6">
      {/* Engine Honesty Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4 text-indigo-950">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 font-bold text-sm">
            <BrainCircuit className="h-5 w-5 text-indigo-600" />
            <span>{t('advisor.engineBadge')}</span>
          </div>
          <SourceBadge source={mode} />
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-indigo-900">
          {t('advisor.engineDisclaimer')}
        </p>
      </div>

      {/* Prominent Recommendation Hero Card */}
      <div className={`rounded-2xl border p-6 shadow-sm ${actionColor}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t('advisor.recommendedAction')}
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              {advisor.action_code ? t(`advisor.actions.${advisor.action_code}`) : '--'}
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
              {advisor.reason_key
                ? t(`advisor.reasons.${advisor.reason_key}`, advisor.reason_params || {})
                : ''}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-xs border border-slate-200">
              {t('advisor.priority')}:{' '}
              {advisor.priority === 'HIGH'
                ? t('common.priorityHigh')
                : advisor.priority === 'MEDIUM'
                ? t('common.priorityMedium')
                : advisor.priority === 'LOW'
                ? t('common.priorityLow')
                : t('common.priorityNone')}
            </span>

            {advisor.should_irrigate && !pumpOn && advisor.can_start_pump && (
              <button
                onClick={onRequestStartPump}
                disabled={Boolean(pendingCommand)}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-agro-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-agro-700 disabled:opacity-50"
              >
                <Power className="h-4 w-4" />
                {t('advisor.applyRecommendation')}
              </button>
            )}

            {pumpOn && !advisor.should_irrigate && (
              <button
                onClick={onRequestStopPump}
                disabled={Boolean(pendingCommand)}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
              >
                <Power className="h-4 w-4" />
                {t('advisor.stopRecommendation')}
              </button>
            )}
          </div>
        </div>

        {/* Metrics row */}
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-5">
          <div className="rounded-xl bg-white p-3.5 shadow-xs border border-slate-100">
            <div className="text-xs text-slate-500">{t('sensors.soilMoisture')}</div>
            <div className="mt-1 tabular-nums text-xl font-bold text-slate-900">
              {reading.soil_moisture !== null && reading.soil_moisture !== undefined
                ? `${Number(reading.soil_moisture).toFixed(1)}%`
                : '--'}
            </div>
          </div>
          <div className="rounded-xl bg-white p-3.5 shadow-xs border border-slate-100">
            <div className="text-xs text-slate-500">{t('sensors.temperature')}</div>
            <div className="mt-1 tabular-nums text-xl font-bold text-slate-900">
              {reading.temperature !== null && reading.temperature !== undefined
                ? `${Number(reading.temperature).toFixed(1)}°C`
                : '--'}
            </div>
          </div>
          <div className="rounded-xl bg-white p-3.5 shadow-xs border border-slate-100">
            <div className="text-xs text-slate-500">{t('sensors.humidity')}</div>
            <div className="mt-1 tabular-nums text-xl font-bold text-slate-900">
              {reading.humidity !== null && reading.humidity !== undefined
                ? `${Number(reading.humidity).toFixed(1)}%`
                : '--'}
            </div>
          </div>
          <div className="rounded-xl bg-white p-3.5 shadow-xs border border-slate-100">
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <CloudRain className="h-3.5 w-3.5 text-sky-500" />
              {t('advisor.rainProbability')}
            </div>
            <div className="mt-1 tabular-nums text-xl font-bold text-slate-900">
              {weather?.current?.rain_probability ?? 0}%
            </div>
          </div>
          <div className="rounded-xl bg-white p-3.5 shadow-xs border border-slate-100">
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <Droplets className="h-3.5 w-3.5 text-agro-600" />
              {t('advisor.estimatedWater')}
            </div>
            <div className="mt-1 tabular-nums text-xl font-bold text-slate-900">
              ~{advisor.estimated_water_liters ?? 0} {t('common.unitLiters')}
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
              <Clock className="h-3 w-3" />
              {advisor.recommended_duration_min ?? 0} {t('common.unitMinutes')}
            </div>
          </div>
        </div>
      </div>

      {/* 6 Mandatory Safety Conditions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">{t('advisor.safetyChecksTitle')}</h3>
        <p className="text-xs text-slate-500">{t('advisor.safetyChecksSubtitle')}</p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {safetyChecks.map((rule) => (
            <div
              key={rule.key}
              className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                rule.passed
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-rose-200 bg-rose-50/70'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {rule.passed ? (
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                )}
                <span className="text-sm font-medium text-slate-800">
                  {t(`advisor.safetyRules.${rule.key}`)}
                </span>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  rule.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                {rule.passed ? t('advisor.passed') : t('advisor.triggered')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Random Forest Integration Readiness Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-slate-600" />
          <h3 className="text-sm font-bold text-slate-900">{t('advisor.rfReadyTitle')}</h3>
        </div>
        <p className="mt-1 text-xs text-slate-500">{t('advisor.rfFeaturesLabel')}:</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(features).map(([k, v]) => (
            <div
              key={k}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700"
            >
              {k}: <strong className="text-slate-900">{String(v)}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

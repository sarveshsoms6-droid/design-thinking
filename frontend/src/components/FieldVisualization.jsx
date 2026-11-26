import React from 'react';
import { Sun, CloudRain, Droplets, Sprout, Power } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export default function FieldVisualization({
  soilMoisture = 45,
  waterLevel = 70,
  pumpOn = false,
  rainProbability = 15,
  temperature = 29,
  threshold = 35,
}) {
  const { t } = useLanguage();

  const isRainy = rainProbability >= 60;
  const isDry = soilMoisture !== null && soilMoisture < threshold;
  const tankSafe = Math.max(0, Math.min(100, Number(waterLevel ?? 0)));
  const moistureSafe = Math.max(0, Math.min(100, Number(soilMoisture ?? 0)));

  const fieldStatusLabel =
    soilMoisture === null
      ? t('common.statusInvalid')
      : isDry
      ? t('dashboard.fieldDry')
      : soilMoisture > 75
      ? t('dashboard.fieldWet')
      : t('dashboard.fieldOptimal');

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">{t('dashboard.fieldVizTitle')}</h3>
          <p className="text-xs text-slate-500">{t('dashboard.fieldVizSubtitle')}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            isDry
              ? 'bg-amber-100 text-amber-800'
              : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          <Sprout className="h-3.5 w-3.5" />
          {fieldStatusLabel}
        </span>
      </div>

      {/* Visual Farm Scene */}
      <div className="mt-4 grid grid-cols-1 gap-4 rounded-2xl bg-gradient-to-b from-sky-50 via-agro-50/40 to-earth-100/70 p-4 sm:grid-cols-3 sm:items-end border border-slate-100">
        {/* 1. Water Tank */}
        <div className="flex flex-col items-center rounded-xl bg-white/80 p-3 shadow-xs border border-slate-100">
          <span className="text-xs font-semibold text-slate-600">{t('sensors.waterLevel')}</span>
          <div className="relative mt-2 h-28 w-20 overflow-hidden rounded-xl border-2 border-slate-300 bg-slate-100">
            <div
              className={`absolute bottom-0 left-0 right-0 transition-all duration-700 ${
                tankSafe <= 20
                  ? 'bg-rose-400'
                  : tankSafe <= 40
                  ? 'bg-amber-400'
                  : 'bg-sky-500'
              }`}
              style={{ height: `${tankSafe}%` }}
            />
            <div className="relative z-10 flex h-full items-center justify-center">
              <span className="rounded-md bg-white/85 px-1.5 py-0.5 tabular-nums text-xs font-bold text-slate-900 shadow-xs">
                {waterLevel ?? '--'}%
              </span>
            </div>
          </div>
          <span className="mt-2 text-[11px] text-slate-500">HC-SR04</span>
        </div>

        {/* 2. Weather + Pump Flow Link */}
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl bg-white/80 p-3 shadow-xs border border-slate-100">
          <div className="flex items-center gap-2">
            {isRainy ? (
              <CloudRain className="h-7 w-7 text-sky-600" />
            ) : (
              <Sun className="h-7 w-7 text-amber-500" />
            )}
            <div className="text-left">
              <div className="tabular-nums text-sm font-bold text-slate-800">
                {temperature ?? '--'}°C
              </div>
              <div className="text-[11px] text-slate-500">
                {t('weather.rainProbability')}: {rainProbability}%
              </div>
            </div>
          </div>

          {/* Animated pipe / pump indicator */}
          <div className="flex w-full flex-col items-center">
            <div className="relative flex w-full items-center justify-center">
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                {pumpOn && (
                  <div className="h-full w-full animate-pulse bg-gradient-to-r from-sky-400 via-sky-500 to-agro-500" />
                )}
              </div>
              <div
                className={`absolute flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-sm transition-colors ${
                  pumpOn
                    ? 'border-emerald-600 bg-emerald-500 text-white'
                    : 'border-slate-300 bg-white text-slate-500'
                }`}
              >
                <Power className="h-4 w-4" />
              </div>
            </div>
            <span
              className={`mt-3 text-xs font-bold ${
                pumpOn ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {pumpOn ? t('common.on') : t('common.off')}
            </span>
          </div>
        </div>

        {/* 3. Soil & Crop Bed */}
        <div className="flex flex-col items-center rounded-xl bg-white/80 p-3 shadow-xs border border-slate-100">
          <span className="text-xs font-semibold text-slate-600">{t('sensors.soilMoisture')}</span>
          <div className="mt-2 flex h-28 w-full flex-col justify-end overflow-hidden rounded-xl border border-earth-200 bg-sky-50/50">
            {/* Crop icons */}
            <div className="flex items-end justify-center gap-3 pb-1">
              <Sprout className={`h-7 w-7 ${isDry ? 'text-amber-600' : 'text-agro-600'}`} />
              <Sprout className={`h-9 w-9 ${isDry ? 'text-amber-600' : 'text-agro-500'}`} />
              <Droplets
                className={`h-5 w-5 ${
                  pumpOn ? 'animate-bounce text-sky-500' : 'text-sky-300'
                }`}
              />
            </div>
            {/* Soil layer colored by hydration */}
            <div
              className="flex h-12 items-center justify-center transition-colors duration-500"
              style={{
                backgroundColor:
                  moistureSafe < 30 ? '#b3804c' : moistureSafe < 55 ? '#815334' : '#523420',
              }}
            >
              <span className="rounded-md bg-white/90 px-2 py-0.5 tabular-nums text-xs font-bold text-slate-900">
                {soilMoisture ?? '--'}%
              </span>
            </div>
          </div>
          <span className="mt-2 text-[11px] text-slate-500">GPIO34 ADC</span>
        </div>
      </div>
    </div>
  );
}

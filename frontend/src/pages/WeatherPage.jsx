import React from 'react';
import { CloudRain, Thermometer, Droplets, Wind, MapPin, Umbrella } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import { SourceBadge } from '../components/StatusBadge';

export default function WeatherPage({ dashboardData }) {
  const { t } = useLanguage();
  const weather = dashboardData?.weather || {};
  const current = weather.current || {};
  const forecast = weather.forecast || [];
  const isLiveApi = weather.source === 'OPENWEATHERMAP';

  const rainProb = current.rain_probability ?? 0;
  const conditionKey = current.condition || 'Partly Cloudy';
  const conditionText = t(`weather.conditions.${conditionKey}`);

  return (
    <div className="space-y-6">
      {/* Weather source banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
          isLiveApi
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-amber-200 bg-amber-50 text-amber-900'
        }`}
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <CloudRain className="h-5 w-5" />
          <span>{isLiveApi ? t('weather.sourceApi') : t('weather.sourceDemo')}</span>
        </div>
        <SourceBadge source={isLiveApi ? 'LIVE' : 'DEMO'} />
      </div>

      {/* Current Weather Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <MapPin className="h-4 w-4 text-agro-600" />
            {t('weather.location')}
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">{weather.location || 'Chennai'}</div>
          <div className="mt-1 text-xs font-medium text-agro-700">{conditionText}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Thermometer className="h-4 w-4 text-orange-500" />
            {t('sensors.temperature')}
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {current.temperature ?? '--'} {t('common.unitCelsius')}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Droplets className="h-4 w-4 text-sky-500" />
            {t('sensors.humidity')}
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {current.humidity ?? '--'} {t('common.unitPercent')}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Umbrella className="h-4 w-4 text-indigo-500" />
            {t('weather.rainProbability')}
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {rainProb} {t('common.unitPercent')}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {t('weather.expectedRain')}: {current.expected_rain_mm ?? 0} {t('common.unitMm')}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Wind className="h-4 w-4 text-teal-600" />
            {t('weather.windSpeed')}
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {current.wind_speed ?? '--'} {t('common.unitKmh')}
          </div>
        </div>
      </div>

      {/* Irrigation Impact Card */}
      <div
        className={`rounded-2xl border p-4 ${
          rainProb >= 60
            ? 'border-sky-200 bg-sky-50 text-sky-900'
            : 'border-agro-200 bg-agro-50 text-agro-900'
        }`}
      >
        <div className="text-sm font-bold">{t('weather.advisorImpactTitle')}</div>
        <p className="mt-1 text-xs leading-relaxed">
          {rainProb >= 60 ? t('weather.advisorImpactRain') : t('weather.advisorImpactDry')}
        </p>
      </div>

      {/* Forecast Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-900">{t('weather.forecastTitle')}</h3>
          <p className="text-xs text-slate-500">{t('weather.forecastSubtitle')}</p>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={forecast}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#64748b" />
              <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#0284c7" />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[15, 45]}
                tick={{ fontSize: 11 }}
                stroke="#ea580c"
              />
              <Tooltip />
              <Legend />
              <Bar
                yAxisId="left"
                dataKey="rain_probability"
                name={`${t('weather.rainProbability')} (%)`}
                fill="#38bdf8"
                radius={[6, 6, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="temperature"
                name={`${t('sensors.temperature')} (°C)`}
                stroke="#ea580c"
                strokeWidth={2.5}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

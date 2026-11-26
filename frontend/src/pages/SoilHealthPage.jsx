import React from 'react';
import { Sprout, Info, Droplets } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import MetricCard from '../components/MetricCard';

export default function SoilHealthPage({ dashboardData }) {
  const { t } = useLanguage();
  const reading = dashboardData?.reading || {};
  const settings = dashboardData?.settings || {};
  const mode = dashboardData?.mode || 'DEMO';
  const simFlags = reading.simulated_sensors || {};
  const threshold = settings.soil_moisture_threshold ?? 35;

  const n = reading.npk_n ?? 42;
  const p = reading.npk_p ?? 28;
  const k = reading.npk_k ?? 35;
  const moisture = reading.soil_moisture;

  const npkSimulated = simFlags.npk !== false;

  const npkData = [
    { name: t('sensors.npkN'), value: n, color: '#16a34a' },
    { name: t('sensors.npkP'), value: p, color: '#d97706' },
    { name: t('sensors.npkK'), value: k, color: '#0284c7' },
  ];

  const getNutrientStatus = (val, minGood) =>
    val >= minGood ? t('soil.condGood') : t('soil.condLow');

  const moistureCond =
    moisture === null || moisture === undefined
      ? t('common.statusInvalid')
      : moisture < threshold
      ? t('soil.condDry')
      : moisture > 75
      ? t('soil.condWet')
      : t('soil.condOptimal');

  return (
    <div className="space-y-6">
      {/* Honest simulated notice */}
      {npkSimulated && (
        <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-indigo-950">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <p className="text-xs leading-relaxed font-medium">{t('soil.simulatedBanner')}</p>
        </div>
      )}

      {/* Soil Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title={t('sensors.npkN')}
          subtitle="RS485 NPK (Future)"
          value={n}
          unit={t('common.unitPpm')}
          icon={Sprout}
          progress={(n / 100) * 100}
          statusLabel={getNutrientStatus(n, 35)}
          statusTone={n >= 35 ? 'normal' : 'warning'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={npkSimulated}
          accentClass="bg-emerald-100 text-emerald-700"
          barColorClass="bg-emerald-500"
        />

        <MetricCard
          title={t('sensors.npkP')}
          subtitle="RS485 NPK (Future)"
          value={p}
          unit={t('common.unitPpm')}
          icon={Sprout}
          progress={(p / 80) * 100}
          statusLabel={getNutrientStatus(p, 20)}
          statusTone={p >= 20 ? 'normal' : 'warning'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={npkSimulated}
          accentClass="bg-amber-100 text-amber-700"
          barColorClass="bg-amber-500"
        />

        <MetricCard
          title={t('sensors.npkK')}
          subtitle="RS485 NPK (Future)"
          value={k}
          unit={t('common.unitPpm')}
          icon={Sprout}
          progress={(k / 100) * 100}
          statusLabel={getNutrientStatus(k, 25)}
          statusTone={k >= 25 ? 'normal' : 'warning'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={npkSimulated}
          accentClass="bg-sky-100 text-sky-700"
          barColorClass="bg-sky-500"
        />

        <MetricCard
          title={t('sensors.soilMoisture')}
          subtitle={t('sensors.soilMoistureDesc')}
          value={moisture !== null && moisture !== undefined ? Number(moisture).toFixed(1) : null}
          unit={t('common.unitPercent')}
          icon={Droplets}
          progress={moisture}
          statusLabel={moistureCond}
          statusTone={moisture < threshold ? 'warning' : 'normal'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={Boolean(simFlags.soil_moisture)}
          accentClass="bg-agro-100 text-agro-700"
          barColorClass="bg-agro-500"
        />
      </div>

      {/* NPK Chart + Disclaimer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            {t('soil.nutrientChartTitle')}
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={npkData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#64748b" />
                <YAxis tick={{ fontSize: 11 }} stroke="#64748b" domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                  {npkData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-earth-200 bg-earth-50 p-5 shadow-sm">
          <div>
            <h3 className="text-base font-bold text-slate-900">{t('soil.summaryTitle')}</h3>
            <div className="mt-3 rounded-xl bg-white p-3.5 text-sm font-semibold text-agro-800 border border-earth-200/80">
              {moistureCond} · N-P-K: {n}-{p}-{k} {t('common.unitPpm')}
            </div>
            <h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-earth-700">
              {t('soil.generalGuidanceTitle')}
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              {t('soil.generalGuidanceNote')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

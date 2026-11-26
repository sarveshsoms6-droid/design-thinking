import React from 'react';
import { BatteryCharging, Zap, Cpu, Info } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import MetricCard from '../components/MetricCard';

export default function EnergyMonitoringPage({ dashboardData, historySeries }) {
  const { t } = useLanguage();
  const reading = dashboardData?.reading || {};
  const mode = dashboardData?.mode || 'DEMO';
  const simFlags = reading.simulated_sensors || {};
  const batterySim = simFlags.battery !== false;

  const voltage = Number(reading.battery_voltage ?? 12.1);
  const current = Number(reading.battery_current ?? (reading.pump_status ? 1.45 : 0.35));
  const batteryPct = Number(reading.battery_level ?? 78);
  const pumpWatts = reading.pump_status ? Number((voltage * Math.max(0, current - 0.32)).toFixed(1)) : 0;
  const espWatts = Number((voltage * 0.32).toFixed(1));
  const totalWatts = Number((voltage * current).toFixed(1));

  const chartData = (historySeries || []).slice(-24).map((item) => {
    const v = Number(item.battery_voltage ?? 12.0);
    const c = Number(item.battery_current ?? 0.4);
    return {
      time: item.timestamp
        ? new Date(item.timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
      voltage: Number(v.toFixed(2)),
      watts: Number((v * c).toFixed(1)),
    };
  });

  return (
    <div className="space-y-6">
      {batterySim && (
        <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-indigo-950">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <p className="text-xs font-medium leading-relaxed">{t('energy.simulatedBanner')}</p>
        </div>
      )}

      {/* Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          title={t('energy.batteryVoltage')}
          subtitle="INA219 I2C"
          value={voltage.toFixed(2)}
          unit={t('common.unitVolt')}
          icon={BatteryCharging}
          progress={((voltage - 10.5) / 2.2) * 100}
          statusLabel={voltage < 11.4 ? t('common.statusLow') : t('common.statusNormal')}
          statusTone={voltage < 11.4 ? 'warning' : 'normal'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={batterySim}
          accentClass="bg-indigo-100 text-indigo-700"
          barColorClass="bg-indigo-500"
        />

        <MetricCard
          title={t('energy.batteryCurrent')}
          subtitle="INA219 Shunt"
          value={current.toFixed(2)}
          unit={t('common.unitAmp')}
          icon={Zap}
          progress={(current / 3) * 100}
          statusLabel={reading.pump_status ? t('common.active') : t('common.statusNormal')}
          statusTone="normal"
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={batterySim}
          accentClass="bg-amber-100 text-amber-700"
          barColorClass="bg-amber-500"
        />

        <MetricCard
          title={t('energy.estimatedBattery')}
          subtitle="12V Lead/LiFePO4"
          value={batteryPct.toFixed(0)}
          unit={t('common.unitPercent')}
          icon={BatteryCharging}
          progress={batteryPct}
          statusLabel={batteryPct <= 25 ? t('common.statusLow') : t('common.statusNormal')}
          statusTone={batteryPct <= 25 ? 'critical' : 'normal'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={batterySim}
          accentClass="bg-emerald-100 text-emerald-700"
          barColorClass="bg-emerald-500"
        />

        <MetricCard
          title={t('energy.pumpPower')}
          subtitle="Relay Load"
          value={pumpWatts.toFixed(1)}
          unit={t('common.unitWatt')}
          icon={Zap}
          progress={(pumpWatts / 30) * 100}
          statusLabel={reading.pump_status ? t('common.on') : t('common.off')}
          statusTone={reading.pump_status ? 'normal' : 'neutral'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={batterySim}
          accentClass="bg-sky-100 text-sky-700"
          barColorClass="bg-sky-500"
        />

        <MetricCard
          title={t('energy.devicePower')}
          subtitle="ESP32 + Sensors"
          value={espWatts.toFixed(1)}
          unit={t('common.unitWatt')}
          icon={Cpu}
          progress={(espWatts / 10) * 100}
          statusLabel={`${totalWatts.toFixed(1)} W total`}
          statusTone="normal"
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={batterySim}
          accentClass="bg-teal-100 text-teal-700"
          barColorClass="bg-teal-500"
        />
      </div>

      {/* Historical Voltage & Power Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-base font-bold text-slate-900">{t('energy.chartTitle')}</h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11 }} stroke="#64748b" />
              <YAxis yAxisId="left" domain={[10, 14]} tick={{ fontSize: 11 }} stroke="#4f46e5" />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 30]}
                tick={{ fontSize: 11 }}
                stroke="#d97706"
              />
              <Tooltip />
              <Legend />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="voltage"
                name={`${t('energy.batteryVoltage')} (V)`}
                stroke="#4f46e5"
                fill="#e0e7ff"
                strokeWidth={2}
              />
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="watts"
                name={`${t('energy.pumpPower')} + ESP32 (W)`}
                stroke="#d97706"
                fill="#fef3c7"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

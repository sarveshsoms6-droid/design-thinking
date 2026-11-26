import React from 'react';
import { Activity, Cpu } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import { SourceBadge } from '../components/StatusBadge';

export default function LiveMonitoringPage({ dashboardData, historySeries, streamConnected }) {
  const { t } = useLanguage();
  const reading = dashboardData?.reading || {};
  const device = dashboardData?.device || {};
  const mode = dashboardData?.mode || 'DEMO';
  const simFlags = reading.simulated_sensors || {};
  const sensorStatus = device.sensor_status || {};

  const chartData = (historySeries || []).slice(-30).map((item) => ({
    time: item.timestamp
      ? new Date(item.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : '',
    soil: item.soil_moisture,
    tank: item.water_level,
    temp: item.temperature,
    humidity: item.humidity,
  }));

  const hardwareMatrix = [
    {
      key: 'soil_moisture',
      name: t('sensors.soilMoisture'),
      bus: 'ADC (GPIO34)',
      primary: true,
      simulated: Boolean(simFlags.soil_moisture),
      value:
        reading.soil_moisture !== null && reading.soil_moisture !== undefined
          ? `${Number(reading.soil_moisture).toFixed(1)} %`
          : '--',
      status: sensorStatus.soil_moisture || (reading.soil_moisture !== null ? 'OK' : 'FAULT'),
    },
    {
      key: 'dht22_temp',
      name: t('sensors.temperature'),
      bus: 'GPIO4 (DHT22)',
      primary: true,
      simulated: Boolean(simFlags.temperature),
      value:
        reading.temperature !== null && reading.temperature !== undefined
          ? `${Number(reading.temperature).toFixed(1)} °C`
          : '--',
      status: sensorStatus.dht22 || (reading.temperature !== null ? 'OK' : 'FAULT'),
    },
    {
      key: 'dht22_hum',
      name: t('sensors.humidity'),
      bus: 'GPIO4 (DHT22)',
      primary: true,
      simulated: Boolean(simFlags.humidity),
      value:
        reading.humidity !== null && reading.humidity !== undefined
          ? `${Number(reading.humidity).toFixed(1)} %`
          : '--',
      status: sensorStatus.dht22 || (reading.humidity !== null ? 'OK' : 'FAULT'),
    },
    {
      key: 'water_level',
      name: t('sensors.waterLevel'),
      bus: 'TRIG GPIO5 / ECHO GPIO18',
      primary: true,
      simulated: Boolean(simFlags.water_level),
      value:
        reading.water_level !== null && reading.water_level !== undefined
          ? `${Number(reading.water_level).toFixed(0)} %`
          : '--',
      status: sensorStatus.water_level || (reading.water_level !== null ? 'OK' : 'FAULT'),
    },
    {
      key: 'relay_pump',
      name: t('sensors.pumpStatus'),
      bus: 'GPIO26 (Relay Module)',
      primary: true,
      simulated: mode === 'DEMO',
      value: reading.pump_status ? t('common.on') : t('common.off'),
      status: device.connection_status === 'connected' || mode === 'DEMO' ? 'OK' : 'OFFLINE',
    },
    {
      key: 'npk',
      name: `${t('sensors.npkN')} / P / K`,
      bus: 'RS485 / UART (Future)',
      primary: false,
      simulated: simFlags.npk !== false,
      value: `${reading.npk_n ?? '--'} / ${reading.npk_p ?? '--'} / ${reading.npk_k ?? '--'}`,
      status: simFlags.npk === false ? 'OK' : 'SIMULATED',
    },
    {
      key: 'ina219',
      name: t('sensors.batteryLevel'),
      bus: 'I2C SDA/SCL (INA219 Future)',
      primary: false,
      simulated: simFlags.battery !== false,
      value: `${Number(reading.battery_voltage ?? 0).toFixed(2)} V · ${Number(
        reading.battery_current ?? 0
      ).toFixed(2)} A`,
      status: simFlags.battery === false ? 'OK' : 'SIMULATED',
    },
    {
      key: 'flow',
      name: t('sensors.flowRate'),
      bus: 'Pulse Input (Optional Future)',
      primary: false,
      simulated: simFlags.flow !== false,
      value: reading.pump_status ? '~12.0 L/min' : '0.0 L/min',
      status: simFlags.flow === false ? 'OK' : 'ESTIMATED',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-agro-100 text-agro-700">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{t('liveMonitoring.streamStatus')}</div>
            <div className="text-xs text-slate-500">
              {streamConnected ? t('liveMonitoring.streamActive') : t('liveMonitoring.streamPaused')}
            </div>
          </div>
        </div>
        <SourceBadge source={mode} />
      </div>

      {/* Live Dual Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-bold text-slate-900">
            {t('liveMonitoring.moistureChartTitle')}
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#64748b" />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="soil"
                  name={`${t('sensors.soilMoisture')} (%)`}
                  stroke="#247845"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="tank"
                  name={`${t('sensors.waterLevel')} (%)`}
                  stroke="#0891b2"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-bold text-slate-900">
            {t('liveMonitoring.climateChartTitle')}
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#64748b" />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="temp"
                  name={`${t('sensors.temperature')} (°C)`}
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="humidity"
                  name={`${t('sensors.humidity')} (%)`}
                  stroke="#0284c7"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Hardware Integration Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2.5">
          <Cpu className="h-5 w-5 text-agro-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {t('liveMonitoring.hardwareMatrixTitle')}
            </h3>
            <p className="text-xs text-slate-500">{t('liveMonitoring.hardwareMatrixSubtitle')}</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 pr-4">{t('liveMonitoring.sensorNameCol')}</th>
                <th className="py-3 pr-4">{t('liveMonitoring.interfaceCol')}</th>
                <th className="py-3 pr-4">{t('liveMonitoring.sourceCol')}</th>
                <th className="py-3 pr-4">{t('liveMonitoring.readingCol')}</th>
                <th className="py-3">{t('liveMonitoring.statusCol')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hardwareMatrix.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-slate-800">{row.name}</div>
                    <span
                      className={`inline-block mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        row.primary
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {row.primary ? t('liveMonitoring.primaryBadge') : t('liveMonitoring.futureBadge')}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-slate-600">{row.bus}</td>
                  <td className="py-3 pr-4">
                    <SourceBadge source={mode} isSimulated={row.simulated} />
                  </td>
                  <td className="py-3 pr-4 tabular-nums font-bold text-slate-900">{row.value}</td>
                  <td className="py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        row.status === 'OK'
                          ? 'bg-emerald-100 text-emerald-800'
                          : row.status === 'FAULT' || row.status === 'OFFLINE'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

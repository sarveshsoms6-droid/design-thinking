import React from 'react';
import {
  Droplets,
  Thermometer,
  Wind,
  Database,
  BatteryCharging,
  Power,
  BrainCircuit,
  AlertCircle,
  ArrowRight,
  Radio,
  FlaskConical,
} from 'lucide-react';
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
import FieldVisualization from '../components/FieldVisualization';
import PumpControlPanel from '../components/PumpControlPanel';
import { SourceBadge } from '../components/StatusBadge';

export default function DashboardPage({
  dashboardData,
  historySeries,
  pendingCommand,
  pumpError,
  onNavigate,
  onRequestStartPump,
  onRequestStopPump,
  onRequestEmergencyStop,
}) {
  const { t } = useLanguage();

  const reading = dashboardData?.reading || {};
  const device = dashboardData?.device || {};
  const settings = dashboardData?.settings || {};
  const advisor = dashboardData?.advisor || {};
  const weather = dashboardData?.weather || {};
  const mode = dashboardData?.mode || 'DEMO';

  const threshold = settings.soil_moisture_threshold ?? 35;
  const minTank = settings.min_tank_level ?? 15;
  const simFlags = reading.simulated_sensors || {};

  const soilMoisture = reading.soil_moisture;
  const temperature = reading.temperature;
  const humidity = reading.humidity;
  const waterLevel = reading.water_level;
  const batteryLevel = reading.battery_level;
  const pumpOn = Boolean(reading.pump_status);

  const moistureTone =
    soilMoisture === null || soilMoisture === undefined
      ? 'critical'
      : soilMoisture < threshold
      ? 'warning'
      : 'normal';

  const moistureStatus =
    soilMoisture === null || soilMoisture === undefined
      ? t('common.statusInvalid')
      : soilMoisture < threshold
      ? t('common.statusLow')
      : t('common.statusNormal');

  const tankTone =
    waterLevel === null || waterLevel === undefined
      ? 'critical'
      : waterLevel <= minTank
      ? 'critical'
      : waterLevel <= 30
      ? 'warning'
      : 'normal';

  const tankStatus =
    waterLevel === null || waterLevel === undefined
      ? t('common.statusInvalid')
      : waterLevel <= minTank
      ? t('common.statusCritical')
      : waterLevel <= 30
      ? t('common.statusLow')
      : t('common.statusNormal');

  const batteryTone =
    batteryLevel === null || batteryLevel === undefined
      ? 'neutral'
      : batteryLevel <= 20
      ? 'critical'
      : batteryLevel <= 35
      ? 'warning'
      : 'normal';

  const canStartPump = Boolean(advisor?.can_start_pump ?? true) &&
    !(mode === 'LIVE' && device.connection_status === 'disconnected');

  let blockReason = '';
  if (mode === 'LIVE' && device.connection_status === 'disconnected') {
    blockReason = t('dashboard.liveDisconnectedWarn');
  } else if (advisor?.block_reason_key) {
    blockReason = t(`advisor.reasons.${advisor.block_reason_key}`, advisor.reason_params || {});
  }

  const chartData = (historySeries || []).slice(-24).map((item) => ({
    time: item.timestamp
      ? new Date(item.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : '',
    soil: item.soil_moisture,
    temp: item.temperature,
    humidity: item.humidity,
  }));

  const priorityBadge = (priority) => {
    if (priority === 'HIGH') {
      return 'bg-rose-100 text-rose-800 border-rose-200';
    }
    if (priority === 'MEDIUM') {
      return 'bg-amber-100 text-amber-800 border-amber-200';
    }
    if (priority === 'LOW') {
      return 'bg-sky-100 text-sky-800 border-sky-200';
    }
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  };

  const priorityLabel = (priority) => {
    if (priority === 'HIGH') return t('common.priorityHigh');
    if (priority === 'MEDIUM') return t('common.priorityMedium');
    if (priority === 'LOW') return t('common.priorityLow');
    return t('common.priorityNone');
  };

  return (
    <div className="space-y-6">
      {/* Mode / Connection Context Banner */}
      {mode === 'DEMO' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-amber-900">
          <div className="flex items-start gap-3">
            <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <div className="text-sm font-bold">{t('dashboard.demoBannerTitle')}</div>
              <p className="text-xs text-amber-800">{t('dashboard.demoBannerDesc')}</p>
            </div>
          </div>
          <SourceBadge source="DEMO" />
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
            device.connection_status === 'connected'
              ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
              : 'border-rose-200 bg-rose-50/90 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-3">
            {device.connection_status === 'connected' ? (
              <Radio className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            )}
            <div>
              <div className="text-sm font-bold">{t('dashboard.liveBannerTitle')}</div>
              <p className="text-xs opacity-90">
                {device.connection_status === 'connected'
                  ? t('dashboard.liveBannerDesc', { deviceId: device.device_id || 'AGROSAGE_ESP32_01' })
                  : t('dashboard.liveDisconnectedWarn')}
              </p>
            </div>
          </div>
          <SourceBadge source="LIVE" />
        </div>
      )}

      {/* 6 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          title={t('sensors.soilMoisture')}
          subtitle={t('sensors.soilMoistureDesc')}
          value={soilMoisture !== null && soilMoisture !== undefined ? Number(soilMoisture).toFixed(1) : null}
          unit={t('common.unitPercent')}
          icon={Droplets}
          progress={soilMoisture}
          statusLabel={moistureStatus}
          statusTone={moistureTone}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={Boolean(simFlags.soil_moisture)}
          accentClass="bg-agro-100 text-agro-700"
          barColorClass={soilMoisture < threshold ? 'bg-amber-500' : 'bg-agro-500'}
        />

        <MetricCard
          title={t('sensors.temperature')}
          subtitle={t('sensors.temperatureDesc')}
          value={temperature !== null && temperature !== undefined ? Number(temperature).toFixed(1) : null}
          unit={t('common.unitCelsius')}
          icon={Thermometer}
          progress={temperature !== null && temperature !== undefined ? (temperature / 50) * 100 : 0}
          statusLabel={
            temperature === null || temperature === undefined
              ? t('common.statusInvalid')
              : temperature > 38
              ? t('common.statusHigh')
              : t('common.statusNormal')
          }
          statusTone={temperature === null ? 'critical' : temperature > 38 ? 'warning' : 'normal'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={Boolean(simFlags.temperature)}
          accentClass="bg-orange-100 text-orange-700"
          barColorClass="bg-orange-500"
        />

        <MetricCard
          title={t('sensors.humidity')}
          subtitle={t('sensors.humidityDesc')}
          value={humidity !== null && humidity !== undefined ? Number(humidity).toFixed(1) : null}
          unit={t('common.unitPercent')}
          icon={Wind}
          progress={humidity}
          statusLabel={
            humidity === null || humidity === undefined
              ? t('common.statusInvalid')
              : t('common.statusNormal')
          }
          statusTone={humidity === null ? 'critical' : 'normal'}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={Boolean(simFlags.humidity)}
          accentClass="bg-sky-100 text-sky-700"
          barColorClass="bg-sky-500"
        />

        <MetricCard
          title={t('sensors.waterLevel')}
          subtitle={t('sensors.waterLevelDesc')}
          value={waterLevel !== null && waterLevel !== undefined ? Number(waterLevel).toFixed(0) : null}
          unit={t('common.unitPercent')}
          icon={Database}
          progress={waterLevel}
          statusLabel={tankStatus}
          statusTone={tankTone}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={Boolean(simFlags.water_level)}
          accentClass="bg-cyan-100 text-cyan-700"
          barColorClass={waterLevel <= minTank ? 'bg-rose-500' : 'bg-cyan-500'}
        />

        <MetricCard
          title={t('sensors.batteryLevel')}
          subtitle={t('sensors.batteryLevelDesc')}
          value={batteryLevel !== null && batteryLevel !== undefined ? Number(batteryLevel).toFixed(0) : null}
          unit={t('common.unitPercent')}
          icon={BatteryCharging}
          progress={batteryLevel}
          statusLabel={
            batteryLevel <= 20 ? t('common.statusLow') : t('common.statusNormal')
          }
          statusTone={batteryTone}
          lastUpdated={reading.timestamp}
          source={mode}
          isSimulated={simFlags.battery !== false}
          accentClass="bg-indigo-100 text-indigo-700"
          barColorClass={batteryLevel <= 20 ? 'bg-rose-500' : 'bg-indigo-500'}
          extraFooter={
            reading.battery_voltage ? (
              <span className="tabular-nums font-semibold text-slate-600">
                {Number(reading.battery_voltage).toFixed(2)}V
              </span>
            ) : null
          }
        />

        <MetricCard
          title={t('sensors.pumpStatus')}
          subtitle={t('sensors.pumpStatusDesc')}
          value={
            pendingCommand
              ? '...'
              : pumpOn
              ? t('common.on')
              : t('common.off')
          }
          icon={Power}
          progress={pumpOn ? 100 : 0}
          statusLabel={
            pendingCommand
              ? t('common.pendingAck')
              : pumpOn
              ? t('common.active')
              : t('common.inactive')
          }
          statusTone={pendingCommand ? 'warning' : pumpOn ? 'normal' : 'neutral'}
          lastUpdated={reading.timestamp}
          source={mode}
          accentClass={pumpOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}
          barColorClass={pumpOn ? 'bg-emerald-500' : 'bg-slate-300'}
        />
      </div>

      {/* Field Visualization + AI Advisor Summary + Pump Control */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <FieldVisualization
            soilMoisture={soilMoisture}
            waterLevel={waterLevel}
            pumpOn={pumpOn}
            rainProbability={weather?.current?.rain_probability ?? 0}
            temperature={temperature}
            threshold={threshold}
          />

          {/* Prominent Irrigation Recommendation Card */}
          <div className="rounded-2xl border border-agro-200 bg-gradient-to-br from-white to-agro-50/70 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-agro-600 text-white">
                  <BrainCircuit className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {t('advisor.recommendationHeader')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('advisor.engineBadge')}</p>
                </div>
              </div>
              {advisor?.priority && (
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${priorityBadge(
                    advisor.priority
                  )}`}
                >
                  {priorityLabel(advisor.priority)}
                </span>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-white p-4">
              <div className="text-base font-bold text-agro-800">
                {advisor?.action_code
                  ? t(`advisor.actions.${advisor.action_code}`)
                  : t('common.loading')}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {advisor?.reason_key
                  ? t(`advisor.reasons.${advisor.reason_key}`, advisor.reason_params || {})
                  : ''}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap gap-4 text-xs">
                  <div>
                    <span className="text-slate-500">{t('advisor.recommendedDuration')}: </span>
                    <strong className="text-slate-800">
                      {advisor?.recommended_duration_min ?? 0} {t('common.unitMinutes')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t('advisor.estimatedWater')}: </span>
                    <strong className="text-slate-800">
                      ~{advisor?.estimated_water_liters ?? 0} {t('common.unitLiters')}
                    </strong>{' '}
                    <span className="text-[10px] text-slate-400">({t('common.estimated')})</span>
                  </div>
                </div>

                <button
                  onClick={() => onNavigate('advisor')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-agro-700 hover:text-agro-800"
                >
                  {t('nav.aiAdvisor')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Pump Control */}
        <PumpControlPanel
          pumpOn={pumpOn}
          pendingCommand={pendingCommand}
          pumpError={pumpError}
          runtimeSeconds={dashboardData?.pump_runtime_seconds || 0}
          mode={mode}
          canStartPump={canStartPump}
          blockReason={blockReason}
          onRequestStart={onRequestStartPump}
          onRequestStop={onRequestStopPump}
          onRequestEmergencyStop={onRequestEmergencyStop}
        />
      </div>

      {/* Recent Sensor Trend Chart */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">{t('dashboard.recentTrendTitle')}</h3>
            <p className="text-xs text-slate-500">{t('dashboard.recentTrendSubtitle')}</p>
          </div>
          <SourceBadge source={mode} />
        </div>
        <div className="h-72 w-full">
          {chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              {t('common.noData')}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="soilGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#339659" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#339659" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="humGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis tick={{ fontSize: 11 }} stroke="#64748b" domain={[0, 100]} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="soil"
                  name={`${t('sensors.soilMoisture')} (%)`}
                  stroke="#339659"
                  strokeWidth={2.5}
                  fill="url(#soilGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="humidity"
                  name={`${t('sensors.humidity')} (%)`}
                  stroke="#0284c7"
                  strokeWidth={2}
                  fill="url(#humGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="temp"
                  name={`${t('sensors.temperature')} (°C)`}
                  stroke="#ea580c"
                  strokeWidth={2}
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

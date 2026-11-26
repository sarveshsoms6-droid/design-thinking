import React, { useState } from 'react';
import { Cpu, Wifi, RefreshCw, Terminal, CheckCircle2, XCircle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { ConnectionBadge, formatRelativeTime } from '../components/StatusBadge';
import { api } from '../services/api';

export default function DeviceManagementPage({ dashboardData, onRefresh }) {
  const { t } = useLanguage();
  const [reconnecting, setReconnecting] = useState(false);
  const [feedback, setFeedback] = useState('');

  const device = dashboardData?.device || {};
  const sensorStatus = device.sensor_status || {};

  const handleReconnect = async () => {
    setReconnecting(true);
    setFeedback(t('device.reconnectingMsg'));
    try {
      await api.reconnectDevice();
      if (onRefresh) await onRefresh();
    } catch {
      // handled
    } finally {
      setTimeout(() => {
        setReconnecting(false);
        setFeedback('');
      }, 1000);
    }
  };

  const sensorRows = [
    { label: t('sensors.soilMoisture'), key: 'soil_moisture', required: true },
    { label: `${t('sensors.temperature')} / ${t('sensors.humidity')} (DHT22)`, key: 'dht22', required: true },
    { label: t('sensors.waterLevel'), key: 'water_level', required: true },
    { label: t('sensors.pumpStatus'), key: 'relay', required: true },
    { label: 'NPK Sensor (RS485 Future)', key: 'npk', required: false },
    { label: 'INA219 Battery Monitor (I2C Future)', key: 'battery', required: false },
    { label: 'Flow Sensor (Pulse Future)', key: 'flow', required: false },
  ];

  return (
    <div className="space-y-6">
      {/* Single ESP32 Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-agro-100 text-agro-700">
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {device.device_name || 'AgroSage Field Controller'}
              </h2>
              <div className="mt-0.5 font-mono text-xs text-slate-500">
                {t('device.deviceId')}: {device.device_id || 'AGROSAGE_ESP32_01'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ConnectionBadge status={device.connection_status || 'disconnected'} />
            <button
              onClick={handleReconnect}
              disabled={reconnecting}
              className="inline-flex items-center gap-2 rounded-xl bg-agro-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-agro-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${reconnecting ? 'animate-spin' : ''}`} />
              {t('device.retryBtn')}
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mt-4 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
            {feedback}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">{t('device.ipAddress')}</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-900">
              {device.ip_address || '--'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <Wifi className="h-3.5 w-3.5 text-agro-600" />
              {t('device.wifiStatus')}
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {device.wifi_rssi ? `${device.wifi_rssi} dBm` : t('common.statusOffline')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">{t('device.lastHeartbeat')}</div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {formatRelativeTime(device.last_heartbeat, t)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">{t('device.firmware')}</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-900">
              {device.firmware_version || 'v1.0.0-esp32'}
            </div>
          </div>
        </div>
      </div>

      {/* Sensor Communication Matrix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            {t('device.sensorHealthTitle')}
          </h3>
          <div className="space-y-2.5">
            {sensorRows.map((s) => {
              const st = sensorStatus[s.key] || (s.required ? 'WAITING' : 'SIMULATED');
              const isOk = st === 'OK';
              return (
                <div
                  key={s.key}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                >
                  <span className="text-sm font-medium text-slate-800">{s.label}</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isOk
                        ? 'bg-emerald-100 text-emerald-800'
                        : st === 'SIMULATED'
                        ? 'bg-indigo-100 text-indigo-800'
                        : st === 'FAULT'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {isOk ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : st === 'FAULT' ? (
                      <XCircle className="h-3.5 w-3.5" />
                    ) : null}
                    {st}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* College Demo Setup Steps */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5 text-agro-600" />
            <h3 className="text-base font-bold text-slate-900">{t('device.setupGuideTitle')}</h3>
          </div>
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-700">
            <li className="rounded-xl bg-agro-50/70 p-3">{t('device.setupStep1')}</li>
            <li className="rounded-xl bg-agro-50/70 p-3">{t('device.setupStep2')}</li>
            <li className="rounded-xl bg-agro-50/70 p-3">{t('device.setupStep3')}</li>
            <li className="rounded-xl bg-agro-50/70 p-3">{t('device.setupStep4')}</li>
          </ol>

          <h4 className="mt-5 text-xs font-bold uppercase tracking-wide text-slate-500">
            {t('device.apiTestTitle')}
          </h4>
          <div className="mt-2 space-y-1.5 rounded-xl bg-slate-900 p-3.5 font-mono text-xs text-emerald-300">
            <div>POST /api/sensor-data</div>
            <div>GET  /api/pump-command?device_id=AGROSAGE_ESP32_01</div>
            <div>POST /api/pump-ack</div>
          </div>
        </div>
      </div>
    </div>
  );
}

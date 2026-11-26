import React, { useEffect, useState } from 'react';
import { Save, OctagonAlert, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { api } from '../services/api';

export default function SettingsPage({
  dashboardData,
  onSettingsUpdated,
  onRequestModeSwitch,
  onRequestEmergencyStop,
}) {
  const { lang, setLang, t } = useLanguage();
  const settings = dashboardData?.settings || {};
  const mode = dashboardData?.mode || 'DEMO';

  const [form, setForm] = useState({
    irrigation_control_mode: 'MANUAL',
    soil_moisture_threshold: 35,
    max_pump_runtime_minutes: 15,
    min_tank_level: 15,
    weather_location: 'Chennai',
    weather_api_key: '',
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm({
      irrigation_control_mode: settings.irrigation_control_mode || 'MANUAL',
      soil_moisture_threshold: settings.soil_moisture_threshold ?? 35,
      max_pump_runtime_minutes: settings.max_pump_runtime_minutes ?? 15,
      min_tank_level: settings.min_tank_level ?? 15,
      weather_location: settings.weather_location || 'Chennai',
      weather_api_key: settings.weather_api_key || '',
    });
  }, [
    settings.irrigation_control_mode,
    settings.soil_moisture_threshold,
    settings.max_pump_runtime_minutes,
    settings.min_tank_level,
    settings.weather_location,
    settings.weather_api_key,
  ]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await api.updateSettings({
        ...form,
        soil_moisture_threshold: Number(form.soil_moisture_threshold),
        max_pump_runtime_minutes: Number(form.max_pump_runtime_minutes),
        min_tank_level: Number(form.min_tank_level),
      });
      if (onSettingsUpdated) await onSettingsUpdated();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {savedNotice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          {t('common.saved')}
        </div>
      )}

      {/* General & Language */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">{t('settings.generalSection')}</h3>

        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('common.language')}
            </label>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  lang === 'en'
                    ? 'border-agro-600 bg-agro-50 text-agro-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('ta')}
                className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  lang === 'ta'
                    ? 'border-agro-600 bg-agro-50 text-agro-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                தமிழ் (Tamil)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.operatingMode')}
            </label>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => mode !== 'DEMO' && onRequestModeSwitch('DEMO')}
                className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  mode === 'DEMO'
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t('common.modeDemoLabel')}
              </button>
              <button
                type="button"
                onClick={() => mode !== 'LIVE' && onRequestModeSwitch('LIVE')}
                className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  mode === 'LIVE'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t('common.modeLiveLabel')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Irrigation & Safety */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">{t('settings.irrigationSection')}</h3>

        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.irrigationControlMode')}
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t('settings.irrigationControlDesc')}
            </p>
            <select
              value={form.irrigation_control_mode}
              onChange={(e) => setForm({ ...form, irrigation_control_mode: e.target.value })}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            >
              <option value="MANUAL">{t('common.manualMode')}</option>
              <option value="AUTO">{t('common.autoMode')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.moistureThreshold')}:{' '}
              <strong className="text-agro-700">{form.soil_moisture_threshold}%</strong>
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t('settings.moistureThresholdDesc')}
            </p>
            <input
              type="range"
              min="15"
              max="75"
              value={form.soil_moisture_threshold}
              onChange={(e) => setForm({ ...form, soil_moisture_threshold: Number(e.target.value) })}
              className="mt-3 w-full accent-agro-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.maxRuntime')}
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">{t('settings.maxRuntimeDesc')}</p>
            <input
              type="number"
              min="1"
              max="120"
              value={form.max_pump_runtime_minutes}
              onChange={(e) => setForm({ ...form, max_pump_runtime_minutes: Number(e.target.value) })}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.minTankLevel')}
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">{t('settings.minTankLevelDesc')}</p>
            <input
              type="number"
              min="5"
              max="50"
              value={form.min_tank_level}
              onChange={(e) => setForm({ ...form, min_tank_level: Number(e.target.value) })}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Weather API */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">{t('settings.weatherSection')}</h3>
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.weatherLocation')}
            </label>
            <input
              type="text"
              value={form.weather_location}
              onChange={(e) => setForm({ ...form, weather_location: e.target.value })}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('settings.weatherApiKey')}
            </label>
            <input
              type="password"
              value={form.weather_api_key}
              placeholder={t('settings.weatherApiKeyPlaceholder')}
              onChange={(e) => setForm({ ...form, weather_api_key: e.target.value })}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-agro-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">{t('settings.apiKeyNote')}</p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-agro-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-agro-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </div>

      {/* Emergency Stop Control */}
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6">
        <h3 className="text-base font-bold text-rose-900">{t('settings.dangerSection')}</h3>
        <p className="mt-1 text-xs text-rose-800">{t('common.emergencyStopTooltip')}</p>
        <button
          type="button"
          onClick={onRequestEmergencyStop}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
        >
          <OctagonAlert className="h-4 w-4" />
          {t('common.emergencyStop')}
        </button>
      </div>
    </form>
  );
}

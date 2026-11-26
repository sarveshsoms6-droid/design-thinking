import React from 'react';
import { Menu, Globe, OctagonAlert, Radio, FlaskConical } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { ConnectionBadge } from './StatusBadge';

export default function TopBar({
  pageTitle,
  mode,
  connectionStatus,
  onOpenMobileMenu,
  onRequestModeSwitch,
  onEmergencyStop,
  pumpBusy = false,
}) {
  const { lang, setLang, t } = useLanguage();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: mobile menu + page heading */}
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{pageTitle}</h1>
          </div>
        </div>

        {/* Right: Mode switcher, ESP32 status, Emergency stop, Language switcher */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* LIVE vs DEMO toggle pill */}
          <button
            onClick={() => onRequestModeSwitch(mode === 'LIVE' ? 'DEMO' : 'LIVE')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-xs transition-all ${
              mode === 'LIVE'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
            title={mode === 'LIVE' ? t('common.switchToDemo') : t('common.switchToLive')}
          >
            {mode === 'LIVE' ? (
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
            ) : (
              <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
            )}
            <span>{mode === 'LIVE' ? t('common.modeLiveLabel') : t('common.modeDemoLabel')}</span>
          </button>

          {/* ESP32 connection badge */}
          <div className="hidden sm:block">
            <ConnectionBadge status={connectionStatus} />
          </div>

          {/* Emergency Stop Button */}
          <button
            onClick={onEmergencyStop}
            disabled={pumpBusy}
            title={t('common.emergencyStopTooltip')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:opacity-60"
          >
            <OctagonAlert className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('common.emergencyStop')}</span>
          </button>

          {/* Bilingual English / Tamil Switcher */}
          <div
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5"
            role="group"
            aria-label={t('common.language')}
          >
            <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-slate-500" />
            <button
              onClick={() => setLang('en')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                lang === 'en'
                  ? 'bg-white text-agro-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              onClick={() => setLang('ta')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                lang === 'ta'
                  ? 'bg-white text-agro-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              தமிழ்
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

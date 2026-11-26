import React from 'react';
import {
  LayoutDashboard,
  Activity,
  BrainCircuit,
  CloudRain,
  Sprout,
  BatteryCharging,
  History,
  Bell,
  Cpu,
  Settings,
  Leaf,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export const NAV_ITEMS = [
  { id: 'dashboard', key: 'nav.dashboard', icon: LayoutDashboard },
  { id: 'live', key: 'nav.liveMonitoring', icon: Activity },
  { id: 'advisor', key: 'nav.aiAdvisor', icon: BrainCircuit },
  { id: 'weather', key: 'nav.weather', icon: CloudRain },
  { id: 'soil', key: 'nav.soilHealth', icon: Sprout },
  { id: 'energy', key: 'nav.energy', icon: BatteryCharging },
  { id: 'history', key: 'nav.history', icon: History },
  { id: 'alerts', key: 'nav.alerts', icon: Bell },
  { id: 'device', key: 'nav.device', icon: Cpu },
  { id: 'settings', key: 'nav.settings', icon: Settings },
];

export default function Sidebar({ activePage, onNavigate, unreadAlerts = 0, mobileOpen, onCloseMobile }) {
  const { t } = useLanguage();

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/90">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-agro-600 to-agro-500 text-white shadow-sm">
            <Leaf className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight text-slate-900">
              {t('brand.name')}
            </div>
            <div className="text-[11px] font-medium text-agro-700">
              {t('brand.tagline')}
            </div>
          </div>
        </div>
        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                if (onCloseMobile) onCloseMobile();
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                isActive
                  ? 'bg-agro-50 text-agro-800 font-semibold shadow-sm ring-1 ring-agro-200/80'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-agro-600' : 'text-slate-400'}`} />
                <span className="leading-snug">{t(item.key)}</span>
              </span>
              {item.id === 'alerts' && unreadAlerts > 0 && (
                <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                  {unreadAlerts > 99 ? '99+' : unreadAlerts}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* College credit footer */}
      <div className="border-t border-slate-100 p-4">
        <div className="rounded-xl bg-earth-50 p-3 text-[11px] leading-snug text-earth-700 border border-earth-200/70">
          {t('brand.credits')}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}

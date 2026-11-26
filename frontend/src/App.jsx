import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { api } from './services/api';
import Sidebar, { NAV_ITEMS } from './components/Sidebar';
import TopBar from './components/TopBar';
import ConfirmModal from './components/ConfirmModal';
import DashboardPage from './pages/DashboardPage';
import LiveMonitoringPage from './pages/LiveMonitoringPage';
import AIAdvisorPage from './pages/AIAdvisorPage';
import WeatherPage from './pages/WeatherPage';
import SoilHealthPage from './pages/SoilHealthPage';
import EnergyMonitoringPage from './pages/EnergyMonitoringPage';
import HistoryPage from './pages/HistoryPage';
import AlertsPage from './pages/AlertsPage';
import DeviceManagementPage from './pages/DeviceManagementPage';
import SettingsPage from './pages/SettingsPage';

function AgroSageShell() {
  const { t } = useLanguage();
  const [activePage, setActivePage] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [historySeries, setHistorySeries] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [backendError, setBackendError] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);

  const [pendingCommand, setPendingCommand] = useState(null);
  const [pumpError, setPumpError] = useState('');
  const [confirmModal, setConfirmModal] = useState(null);

  const pollCmdTimerRef = useRef(null);

  const fetchAll = useCallback(async () => {
    try {
      const [dash, hist, alertRes] = await Promise.all([
        api.getDashboard(),
        api.getReadingHistory(40),
        api.getAlerts(false),
      ]);
      setDashboardData(dash);
      setHistorySeries(hist.readings || []);
      setAlerts(alertRes.alerts || []);
      setBackendError(false);

      if (dash.pending_command) {
        setPendingCommand(dash.pending_command);
      } else {
        setPendingCommand(null);
      }
    } catch {
      setBackendError(true);
    }
  }, []);

  // Initial load + periodic sync fallback
  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 4000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  // Real-time Server-Sent Events (SSE) stream for live telemetry updates
  useEffect(() => {
    let evtSource = null;
    try {
      evtSource = new EventSource('/api/stream');
      evtSource.onopen = () => setStreamConnected(true);
      evtSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload && payload.reading) {
            setDashboardData(payload);
            setBackendError(false);
            setStreamConnected(true);
            setPendingCommand(payload.pending_command || null);
            setHistorySeries((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (!last || last.timestamp !== payload.reading.timestamp) {
                next.push(payload.reading);
              }
              return next.slice(-40);
            });
          }
        } catch {
          // ignore malformed keepalive
        }
      };
      evtSource.onerror = () => {
        setStreamConnected(false);
      };
    } catch {
      setStreamConnected(false);
    }

    return () => {
      if (evtSource) evtSource.close();
    };
  }, []);

  // Poll pending pump command acknowledgement until confirmed or timed out
  useEffect(() => {
    if (pollCmdTimerRef.current) {
      clearInterval(pollCmdTimerRef.current);
      pollCmdTimerRef.current = null;
    }
    if (!pendingCommand?.command_id) return;

    pollCmdTimerRef.current = setInterval(async () => {
      try {
        const res = await api.getPumpCommandStatus(pendingCommand.command_id);
        if (res.status === 'ACKNOWLEDGED') {
          setPendingCommand(null);
          setPumpError('');
          fetchAll();
        } else if (res.status === 'TIMEOUT' || res.status === 'FAILED') {
          setPendingCommand(null);
          setPumpError(
            res.error ||
              t('alerts.types.PUMP_ACK_TIMEOUT.body', {
                command: pendingCommand.command,
              })
          );
          fetchAll();
        }
      } catch {
        // retry on next tick
      }
    }, 700);

    return () => {
      if (pollCmdTimerRef.current) clearInterval(pollCmdTimerRef.current);
    };
  }, [pendingCommand?.command_id, fetchAll, t]);

  const executePumpCommand = async (command, emergency = false) => {
    setPumpError('');
    try {
      const res = await api.controlPump(command, emergency);
      if (res.command_id) {
        setPendingCommand({
          command_id: res.command_id,
          command,
          status: res.status || 'PENDING',
        });
      }
      await fetchAll();
    } catch (err) {
      setPumpError(err.message || t('common.errorOccurred'));
    }
  };

  const handleRequestStartPump = () => {
    setConfirmModal({
      title: t('confirm.startPumpTitle'),
      message: t('confirm.startPumpBody'),
      confirmLabel: t('dashboard.startPump'),
      danger: false,
      onConfirm: () => {
        setConfirmModal(null);
        executePumpCommand('ON', false);
      },
    });
  };

  const handleRequestStopPump = () => {
    setConfirmModal({
      title: t('confirm.stopPumpTitle'),
      message: t('confirm.stopPumpBody'),
      confirmLabel: t('dashboard.stopPump'),
      danger: false,
      onConfirm: () => {
        setConfirmModal(null);
        executePumpCommand('OFF', false);
      },
    });
  };

  const handleRequestEmergencyStop = () => {
    setConfirmModal({
      title: t('confirm.emergencyStopTitle'),
      message: t('confirm.emergencyStopBody'),
      confirmLabel: t('common.emergencyStop'),
      danger: true,
      onConfirm: () => {
        setConfirmModal(null);
        executePumpCommand('OFF', true);
      },
    });
  };

  const handleRequestModeSwitch = (targetMode) => {
    setConfirmModal({
      title: t('confirm.switchModeTitle'),
      message:
        targetMode === 'LIVE'
          ? t('confirm.switchModeLiveBody')
          : t('confirm.switchModeDemoBody'),
      confirmLabel:
        targetMode === 'LIVE' ? t('common.switchToLive') : t('common.switchToDemo'),
      danger: false,
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          await api.setMode(targetMode);
          await fetchAll();
        } catch (err) {
          setPumpError(err.message);
        }
      },
    });
  };

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];
  const unreadAlerts = alerts.filter((a) => !a.acknowledged).length;

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return (
          <DashboardPage
            dashboardData={dashboardData}
            historySeries={historySeries}
            pendingCommand={pendingCommand}
            pumpError={pumpError}
            onNavigate={setActivePage}
            onRequestStartPump={handleRequestStartPump}
            onRequestStopPump={handleRequestStopPump}
            onRequestEmergencyStop={handleRequestEmergencyStop}
          />
        );
      case 'live':
        return (
          <LiveMonitoringPage
            dashboardData={dashboardData}
            historySeries={historySeries}
            streamConnected={streamConnected}
          />
        );
      case 'advisor':
        return (
          <AIAdvisorPage
            dashboardData={dashboardData}
            pendingCommand={pendingCommand}
            onRequestStartPump={handleRequestStartPump}
            onRequestStopPump={handleRequestStopPump}
          />
        );
      case 'weather':
        return <WeatherPage dashboardData={dashboardData} />;
      case 'soil':
        return <SoilHealthPage dashboardData={dashboardData} />;
      case 'energy':
        return (
          <EnergyMonitoringPage
            dashboardData={dashboardData}
            historySeries={historySeries}
          />
        );
      case 'history':
        return <HistoryPage />;
      case 'alerts':
        return <AlertsPage alerts={alerts} onRefreshAlerts={fetchAll} />;
      case 'device':
        return <DeviceManagementPage dashboardData={dashboardData} onRefresh={fetchAll} />;
      case 'settings':
        return (
          <SettingsPage
            dashboardData={dashboardData}
            onSettingsUpdated={fetchAll}
            onRequestModeSwitch={handleRequestModeSwitch}
            onRequestEmergencyStop={handleRequestEmergencyStop}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex min-h-screen bg-[#f4f8f5] text-slate-800">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        unreadAlerts={unreadAlerts}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          pageTitle={t(activeNavItem.key)}
          mode={dashboardData?.mode || 'DEMO'}
          connectionStatus={dashboardData?.device?.connection_status || 'disconnected'}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRequestModeSwitch={handleRequestModeSwitch}
          onEmergencyStop={handleRequestEmergencyStop}
          pumpBusy={Boolean(pendingCommand)}
        />

        <main className="flex-1 p-4 sm:p-6">
          {backendError && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              <span>{t('common.backendOffline')}</span>
              <button
                onClick={fetchAll}
                className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-700"
              >
                {t('common.retry')}
              </button>
            </div>
          )}

          {renderPage()}
        </main>
      </div>

      <ConfirmModal
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        message={confirmModal?.message}
        confirmLabel={confirmModal?.confirmLabel}
        danger={confirmModal?.danger}
        onConfirm={confirmModal?.onConfirm}
        onCancel={() => setConfirmModal(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AgroSageShell />
    </LanguageProvider>
  );
}

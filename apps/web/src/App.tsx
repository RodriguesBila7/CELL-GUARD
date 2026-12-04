import { useState } from 'react';
import { useMobiGuardSocket } from './hooks/useSocket';
import { AppLayout, NavSection } from './layouts/AppLayout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DevicesPage } from './pages/DevicesPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { PhoneAgentPage } from './pages/PhoneAgentPage';
import { RecoveryPage } from './pages/RecoveryPage';
import { SettingsPage } from './pages/SettingsPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { TrackingPage } from './pages/TrackingPage';
import { UsersPage } from './pages/UsersPage';
import { LocationPoint } from './services/mobiguard.api';
import { AuthProvider, useAuth } from './stores/auth.context';

function ConsoleShell() {
  const { user, loading } = useAuth();
  const [section, setSection] = useState<NavSection>('dashboard');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('deviceId');
  });
  const [phoneAgentMode, setPhoneAgentMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      new URLSearchParams(window.location.search).get('mode') === 'phone-agent'
    );
  });
  const [livePoint, setLivePoint] = useState<LocationPoint | null>(null);
  const [streamRealtimeActive, setStreamRealtimeActive] = useState(false);

  const { connected } = useMobiGuardSocket(
    Boolean(user) && !phoneAgentMode,
    selectedDeviceId,
    {
      onLocationUpdated: (point) => setLivePoint(point),
    },
  );

  if (loading) {
    return (
      <div className="mg-auth-container">
        <div style={{ color: '#f8fafc', fontSize: 14 }}>
          A carregar sessão MobiGuard...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (phoneAgentMode) {
    return (
      <PhoneAgentPage
        initialDeviceId={selectedDeviceId}
        onExitAgentMode={() => {
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
          setPhoneAgentMode(false);
        }}
      />
    );
  }

  return (
    <AppLayout
      section={section}
      onNavigate={setSection}
      wsConnected={connected || streamRealtimeActive}
    >
      {section === 'dashboard' && (
        <DashboardPage
          onNavigate={setSection}
          onSelectDevice={setSelectedDeviceId}
        />
      )}
      {section === 'devices' && (
        <DevicesPage
          onNavigate={setSection}
          onSelectDevice={setSelectedDeviceId}
        />
      )}
      {section === 'tracking' && (
        <TrackingPage
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={setSelectedDeviceId}
          livePoint={livePoint}
          wsConnected={connected}
          onLiveStreamActiveChange={setStreamRealtimeActive}
        />
      )}
      {section === 'monitoring' && (
        <MonitoringPage
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={setSelectedDeviceId}
          onNavigate={setSection}
        />
      )}
      {section === 'recovery' && (
        <RecoveryPage
          onSelectDevice={setSelectedDeviceId}
          onNavigate={setSection}
        />
      )}
      {section === 'subscriptions' && <SubscriptionsPage />}
      {section === 'users' && <UsersPage />}
      {section === 'settings' && <SettingsPage />}
    </AppLayout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ConsoleShell />
    </AuthProvider>
  );
}

export default App;

import { useState } from 'react';
import { useMobiGuardSocket } from './hooks/useSocket';
import { AppLayout, NavSection } from './layouts/AppLayout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DevicesPage } from './pages/DevicesPage';
import { MonitoringPage } from './pages/MonitoringPage';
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
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [livePoint, setLivePoint] = useState<LocationPoint | null>(null);
  const [streamRealtimeActive, setStreamRealtimeActive] = useState(false);

  const { connected } = useMobiGuardSocket(
    Boolean(user),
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

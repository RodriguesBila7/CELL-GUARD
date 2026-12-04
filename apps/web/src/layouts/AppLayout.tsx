import { ReactNode } from 'react';
import {
  Activity,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  Shield,
  ShieldAlert,
  Smartphone,
  Users,
} from 'lucide-react';
import { UserRole } from '@mobiguard/shared-types';
import { useAuth } from '../stores/auth.context';

export type NavSection =
  | 'dashboard'
  | 'devices'
  | 'tracking'
  | 'monitoring'
  | 'recovery'
  | 'subscriptions'
  | 'users'
  | 'settings';

export function AppLayout({
  section,
  onNavigate,
  wsConnected,
  children,
}: {
  section: NavSection;
  onNavigate: (next: NavSection) => void;
  wsConnected: boolean;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const isStaff =
    user?.role === UserRole.ADMIN ||
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.SUPPORT_OPERATOR;

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: ReactNode;
    visible: boolean;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard size={16} />,
      visible: true,
    },
    {
      id: 'devices',
      label: 'Dispositivos',
      icon: <Smartphone size={16} />,
      visible: true,
    },
    {
      id: 'tracking',
      label: 'Localização',
      icon: <MapPin size={16} />,
      visible: true,
    },
    {
      id: 'monitoring',
      label: 'Monitorização',
      icon: <Activity size={16} />,
      visible: true,
    },
    {
      id: 'recovery',
      label: 'Recuperação',
      icon: <ShieldAlert size={16} />,
      visible: true,
    },
    {
      id: 'subscriptions',
      label: 'Subscrições',
      icon: <CreditCard size={16} />,
      visible: true,
    },
    {
      id: 'users',
      label: 'Clientes',
      icon: <Users size={16} />,
      visible: Boolean(isStaff),
    },
    {
      id: 'settings',
      label: 'Configurações',
      icon: <Settings size={16} />,
      visible: true,
    },
  ];

  return (
    <div className="mg-shell">
      <aside className="mg-sidebar">
        <div className="mg-brand">
          <div className="mg-brand-title">
            <Shield size={18} />
            MobiGuard
          </div>
          <div className="mg-brand-sub">Enterprise Device Protection</div>
        </div>
        <nav className="mg-nav">
          {navItems
            .filter((item) => item.visible)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                className={`mg-nav-btn ${section === item.id ? 'active' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
        </nav>
        <div className="mg-sidebar-footer">
          <div style={{ fontWeight: 600 }}>{user?.fullName}</div>
          <div style={{ color: '#94a3b8', marginTop: 2 }}>{user?.phoneNumber}</div>
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              style={{ width: '100%' }}
              onClick={() => void logout()}
            >
              <LogOut size={14} />
              Terminar sessão
            </button>
          </div>
        </div>
      </aside>

      <div className="mg-main">
        <header className="mg-topbar">
          <div style={{ fontWeight: 600, color: '#0f172a' }}>
            Consola Central de Segurança
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className={`mg-badge ${wsConnected ? 'mg-badge-green' : 'mg-badge-blue'}`}
            >
              {wsConnected ? 'Tempo real activo' : 'API Activa (Sync HTTP)'}
            </span>
            <span className="mg-badge mg-badge-neutral">{user?.role}</span>
          </div>
        </header>
        <main className="mg-content">{children}</main>
      </div>
    </div>
  );
}

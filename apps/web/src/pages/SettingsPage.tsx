import { FormEvent, useEffect, useState } from 'react';
import { UserRole } from '@mobiguard/shared-types';
import { AuditLogRecord, mobiguardApi } from '../services/mobiguard.api';
import { useAuth } from '../stores/auth.context';

export function SettingsPage() {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAdmin =
    user?.role === UserRole.ADMIN || user?.role === UserRole.SUPER_ADMIN;

  useEffect(() => {
    setFullName(user?.fullName ?? '');
    setEmail(user?.email ?? '');
  }, [user]);

  useEffect(() => {
    if (!isAdmin) return;
    void (async () => {
      try {
        const res = await mobiguardApi.listAuditLogs(1, 25);
        setAuditLogs(res.items);
      } catch {
        // ignore if permissions restrict
      }
    })();
  }, [isAdmin]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await mobiguardApi.updateMe({
        fullName,
        email: email.trim() ? email.trim() : null,
      });
      await refreshProfile();
      setInfo('Perfil actualizado com sucesso.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao actualizar perfil.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Configurações & Segurança</h1>
          <p className="mg-page-subtitle">
            Preferências da conta e auditoria administrativa
          </p>
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Dados do utilizador</h2>
        <form onSubmit={(e) => void handleSaveProfile(e)}>
          <div className="mg-form-grid">
            <div className="mg-field">
              <label className="mg-label">Nome completo</label>
              <input
                className="mg-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">E-mail (opcional)</label>
              <input
                className="mg-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" className="mg-btn mg-btn-primary" disabled={busy}>
            {busy ? 'A guardar...' : 'Guardar alterações'}
          </button>
        </form>
      </div>

      {isAdmin && (
        <div className="mg-panel">
          <h2 className="mg-panel-title">Registos de Auditoria ({auditLogs.length})</h2>
          <div className="mg-table-wrap">
            <table className="mg-table">
              <thead>
                <tr>
                  <th>Data/Hora</th>
                  <th>Acção</th>
                  <th>Recurso</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.createdAt).toLocaleString()}</td>
                    <td>
                      <code>{log.action}</code>
                    </td>
                    <td>
                      {log.resourceType}{' '}
                      {log.resourceId ? `(${log.resourceId})` : ''}
                    </td>
                    <td>{log.actorUserId ?? 'Sistema'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

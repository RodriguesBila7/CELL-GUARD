import { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@mobiguard/shared-types';
import { StatusBadge } from '../components/StatusBadge';
import { mobiguardApi, UserProfile } from '../services/mobiguard.api';
import { useAuth } from '../stores/auth.context';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setError(null);
    try {
      const res = await mobiguardApi.listUsers(1, 50);
      setUsers(res.items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao listar utilizadores.',
      );
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setError(null);
    setInfo(null);
    try {
      await mobiguardApi.updateUserRole(userId, role);
      setInfo('Perfil RBAC actualizado.');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar perfil.');
    }
  };

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Clientes & Utilizadores</h1>
          <p className="mg-page-subtitle">
            Gestão administrativa de contas e permissões RBAC
          </p>
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      <div className="mg-panel">
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Telefone</th>
                <th>E-mail</th>
                <th>Estado</th>
                <th>Perfil</th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => (
                <tr key={item.id}>
                  <td>{item.fullName}</td>
                  <td>{item.phoneNumber}</td>
                  <td>{item.email ?? '—'}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    {currentUser?.role === UserRole.SUPER_ADMIN &&
                    item.id !== currentUser.id ? (
                      <select
                        className="mg-select"
                        style={{ width: 180 }}
                        value={item.role}
                        onChange={(e) =>
                          void handleRoleChange(
                            item.id,
                            e.target.value as UserRole,
                          )
                        }
                      >
                        {Object.values(UserRole).map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="mg-badge mg-badge-blue">{item.role}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

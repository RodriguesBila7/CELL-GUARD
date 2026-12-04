import { useCallback, useEffect, useState } from 'react';
import type { HealthCheckResponse } from '@mobiguard/api-contracts';
import { DeviceConnectivityStatus, RecoveryCaseStatus } from '@mobiguard/shared-types';
import { StatusBadge } from '../components/StatusBadge';
import { NavSection } from '../layouts/AppLayout';
import {
  DeviceRecord,
  mobiguardApi,
  RecoveryCaseRecord,
  SubscriptionSummary,
} from '../services/mobiguard.api';

export function DashboardPage({
  onNavigate,
  onSelectDevice,
}: {
  onNavigate: (section: NavSection) => void;
  onSelectDevice: (deviceId: string) => void;
}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [cases, setCases] = useState<RecoveryCaseRecord[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionSummary | null>(
    null,
  );
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [devRes, caseRes, subRes, healthRes] = await Promise.all([
        mobiguardApi.listDevices(1, 50),
        mobiguardApi.listRecoveryCases(1, 50),
        mobiguardApi.getMySubscription(),
        mobiguardApi.getHealth(),
      ]);
      setDevices(devRes.items);
      setCases(caseRes.items);
      setSubscription(subRes);
      setHealth(healthRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar dados do dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const onlineCount = devices.filter(
    (d) => d.connectivityStatus === DeviceConnectivityStatus.ONLINE,
  ).length;
  const openCasesCount = cases.filter(
    (c) =>
      c.status === RecoveryCaseStatus.OPEN ||
      c.status === RecoveryCaseStatus.IN_PROGRESS,
  ).length;

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Dashboard</h1>
          <p className="mg-page-subtitle">
            Resumo operacional em tempo real com dados directos da API
          </p>
        </div>
        <button
          type="button"
          className="mg-btn mg-btn-secondary"
          onClick={() => void loadData()}
          disabled={loading}
        >
          Actualizar
        </button>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}

      <div className="mg-kpi-grid">
        <div className="mg-kpi">
          <div className="mg-kpi-label">Dispositivos registados</div>
          <div className="mg-kpi-value">{devices.length}</div>
        </div>
        <div className="mg-kpi">
          <div className="mg-kpi-label">Equipamentos Online</div>
          <div className="mg-kpi-value">{onlineCount}</div>
        </div>
        <div className="mg-kpi">
          <div className="mg-kpi-label">Ocorrências activas</div>
          <div className="mg-kpi-value">{openCasesCount}</div>
        </div>
        <div className="mg-kpi">
          <div className="mg-kpi-label">Plano / Quota</div>
          <div className="mg-kpi-value" style={{ fontSize: 18 }}>
            {subscription?.subscription?.plan?.name ?? 'Free'} (
            {subscription?.activeDeviceCount ?? devices.length}/
            {subscription?.maxDevices ?? 1})
          </div>
        </div>
      </div>

      <div className="mg-panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 className="mg-panel-title" style={{ margin: 0 }}>
            Dispositivos associados
          </h2>
          <button
            type="button"
            className="mg-btn mg-btn-primary"
            onClick={() => onNavigate('devices')}
          >
            Gerir dispositivos
          </button>
        </div>

        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Equipamento</th>
                <th>Conectividade</th>
                <th>Estado</th>
                <th>Última comunicação</th>
                <th>Acção</th>
              </tr>
            </thead>
            <tbody>
              {devices.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: '#475569' }}>
                    {loading
                      ? 'A carregar dispositivos...'
                      : 'Nenhum dispositivo registado ainda.'}
                  </td>
                </tr>
              ) : (
                devices.map((device) => (
                  <tr key={device.id}>
                    <td>
                      <code>{device.deviceCode}</code>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>
                        {device.brand} {device.model}
                        {device.nickname ? ` (${device.nickname})` : ''}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        {device.platform}
                        {device.networkGeneration
                          ? ` · ${device.networkGeneration}`
                          : ''}{' '}
                        {device.osVersion ? `· ${device.osVersion}` : ''}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={device.connectivityStatus} />
                    </td>
                    <td>
                      <StatusBadge status={device.businessStatus} />
                    </td>
                    <td>
                      {device.lastSeenAt
                        ? new Date(device.lastSeenAt).toLocaleString()
                        : 'Sem comunicação'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="mg-btn mg-btn-secondary"
                        onClick={() => {
                          onSelectDevice(device.id);
                          onNavigate('tracking');
                        }}
                      >
                        Ver localização
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {health && (
        <div className="mg-panel">
          <h2 className="mg-panel-title">Estado da Plataforma</h2>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <span>
              API: <StatusBadge status={health.status.toUpperCase()} />
            </span>
            <span>
              PostgreSQL:{' '}
              <StatusBadge status={health.dependencies.database.status.toUpperCase()} />
            </span>
            <span>
              Redis:{' '}
              <StatusBadge status={health.dependencies.redis.status.toUpperCase()} />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

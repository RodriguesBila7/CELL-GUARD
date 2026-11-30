import { useCallback, useEffect, useState } from 'react';
import { LocationMap } from '../components/LocationMap';
import { StatusBadge } from '../components/StatusBadge';
import {
  DeviceRecord,
  LatestLocationResponse,
  LocationPoint,
  LocationStatusResponse,
  mobiguardApi,
} from '../services/mobiguard.api';

export function TrackingPage({
  selectedDeviceId,
  onSelectDevice,
  livePoint,
}: {
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  livePoint: LocationPoint | null;
}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [latest, setLatest] = useState<LatestLocationResponse | null>(null);
  const [history, setHistory] = useState<LocationPoint[]>([]);
  const [locStatus, setLocStatus] = useState<LocationStatusResponse | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await mobiguardApi.listDevices(1, 50);
        setDevices(res.items);
        if (!selectedDeviceId && res.items.length > 0) {
          onSelectDevice(res.items[0].id);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar dispositivos.',
        );
      }
    })();
  }, [selectedDeviceId, onSelectDevice]);

  const loadTracking = useCallback(async (deviceId: string) => {
    setLoading(true);
    setError(null);
    try {
      const [latestRes, historyRes, statusRes] = await Promise.all([
        mobiguardApi.getLatestLocation(deviceId),
        mobiguardApi.getLocationHistory(deviceId, 1, 30),
        mobiguardApi.getLocationStatus(deviceId),
      ]);
      setLatest(latestRes);
      setHistory(historyRes.items);
      setLocStatus(statusRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao consultar localização do dispositivo.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedDeviceId) {
      void loadTracking(selectedDeviceId);
    }
  }, [selectedDeviceId, loadTracking]);

  useEffect(() => {
    if (livePoint && livePoint.deviceId === selectedDeviceId) {
      setLatest((prev) =>
        prev
          ? {
              ...prev,
              hasLocation: true,
              connectivityStatus: prev.connectivityStatus,
              location: livePoint,
            }
          : prev,
      );
      setHistory((prev) => [
        livePoint,
        ...prev.filter((item) => item.id !== livePoint.id),
      ]);
    }
  }, [livePoint, selectedDeviceId]);

  const activePoint = latest?.location ?? null;

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Localização & Mapa</h1>
          <p className="mg-page-subtitle">
            Coordenadas autorizadas, idade da última posição e estado real de GPS
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <select
            className="mg-select"
            style={{ width: 260 }}
            value={selectedDeviceId ?? ''}
            onChange={(e) => onSelectDevice(e.target.value)}
          >
            {devices.length === 0 && (
              <option value="">Sem dispositivos</option>
            )}
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deviceCode} — {d.brand} {d.model}
              </option>
            ))}
          </select>
          {selectedDeviceId && (
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              disabled={loading}
              onClick={() => void loadTracking(selectedDeviceId)}
            >
              Actualizar
            </button>
          )}
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}

      {locStatus && (
        <div className="mg-kpi-grid">
          <div className="mg-kpi">
            <div className="mg-kpi-label">Conectividade</div>
            <div style={{ marginTop: 6 }}>
              <StatusBadge status={locStatus.connectivityStatus} />
            </div>
          </div>
          <div className="mg-kpi">
            <div className="mg-kpi-label">Estado GPS / Permissões</div>
            <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span
                className={`mg-badge ${locStatus.gpsEnabled ? 'mg-badge-green' : 'mg-badge-red'}`}
              >
                {locStatus.gpsEnabled ? 'GPS Activo' : 'GPS Desactivado'}
              </span>
              <span
                className={`mg-badge ${locStatus.backgroundPermissionGranted ? 'mg-badge-green' : 'mg-badge-amber'}`}
              >
                {locStatus.backgroundPermissionGranted
                  ? '2.º Plano OK'
                  : 'Sem 2.º Plano'}
              </span>
            </div>
          </div>
          <div className="mg-kpi">
            <div className="mg-kpi-label">Ligação / Perfil</div>
            <div style={{ marginTop: 6, fontWeight: 600 }}>
              {locStatus.connectionType ?? 'N/D'} · {locStatus.trackingProfile}
            </div>
          </div>
          <div className="mg-kpi">
            <div className="mg-kpi-label">Idade da coordenada</div>
            <div style={{ marginTop: 6 }}>
              {activePoint ? (
                <span
                  className={`mg-badge ${activePoint.isStale ? 'mg-badge-amber' : 'mg-badge-green'}`}
                >
                  {activePoint.ageSeconds}s{' '}
                  {activePoint.isStale ? '(Antiga)' : '(Recente)'}
                </span>
              ) : (
                <span className="mg-badge mg-badge-neutral">Sem coordenadas</span>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Mapa de Posicionamento</h2>
        <LocationMap latest={activePoint} history={history} />
        {activePoint && (
          <div style={{ marginTop: 10, fontSize: 12, color: '#475569' }}>
            Coordenadas: <code>{activePoint.latitude.toFixed(6)}</code>,{' '}
            <code>{activePoint.longitude.toFixed(6)}</code> · Precisão:{' '}
            {activePoint.accuracyMeters} m · Recolhida em:{' '}
            {new Date(activePoint.recordedAt).toLocaleString()}
          </div>
        )}
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">Histórico de localizações ({history.length})</h2>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Recolha</th>
                <th>Latitude</th>
                <th>Longitude</th>
                <th>Precisão</th>
                <th>Ligação</th>
                <th>Bateria</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: '#475569' }}>
                    Sem histórico de coordenadas disponível.
                  </td>
                </tr>
              ) : (
                history.map((point) => (
                  <tr key={point.id}>
                    <td>{new Date(point.recordedAt).toLocaleString()}</td>
                    <td>
                      <code>{point.latitude.toFixed(6)}</code>
                    </td>
                    <td>
                      <code>{point.longitude.toFixed(6)}</code>
                    </td>
                    <td>{point.accuracyMeters} m</td>
                    <td>{point.connectionType}</td>
                    <td>
                      {point.batteryLevel !== null
                        ? `${point.batteryLevel}%`
                        : 'N/D'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

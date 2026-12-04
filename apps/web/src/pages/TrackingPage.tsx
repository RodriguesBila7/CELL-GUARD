import { useCallback, useEffect, useMemo, useState } from 'react';
import { DevicePlatform } from '@mobiguard/shared-types';
import { LocationMap } from '../components/LocationMap';
import { StatusBadge } from '../components/StatusBadge';
import {
  DeviceRecord,
  LatestLocationResponse,
  LocationPoint,
  LocationStatusResponse,
  mobiguardApi,
} from '../services/mobiguard.api';
import {
  buildExternalMapLinks,
  captureCurrentBrowserLocation,
  PLATFORM_LOCATOR_SERVICES,
  reverseGeocodeCoordinates,
} from '../utils/location-services';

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
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId],
  );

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
    if (!selectedDeviceId || !autoRefresh) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadTracking(selectedDeviceId);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [selectedDeviceId, autoRefresh, loadTracking]);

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

  useEffect(() => {
    if (!activePoint) {
      setResolvedAddress(null);
      return;
    }
    const controller = new AbortController();
    void reverseGeocodeCoordinates(
      activePoint.latitude,
      activePoint.longitude,
      controller.signal,
    ).then((address) => {
      if (!controller.signal.aborted) {
        setResolvedAddress(address);
      }
    });
    return () => controller.abort();
  }, [activePoint]);

  const handleCaptureAndSendGps = async () => {
    if (!selectedDeviceId) {
      return;
    }
    setError(null);
    setInfo(null);
    setLocating(true);
    try {
      const gpsPayload = await captureCurrentBrowserLocation();
      const saved = await mobiguardApi.checkInDeviceLocation(
        selectedDeviceId,
        gpsPayload,
      );
      setInfo(
        `Posição GPS real registada (${saved.latitude.toFixed(6)}, ${saved.longitude.toFixed(6)} · ±${saved.accuracyMeters} m · ${saved.provider}).`,
      );
      await loadTracking(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível captar a localização GPS real.',
      );
    } finally {
      setLocating(false);
    }
  };

  const handleCopyCoordinates = async () => {
    if (!activePoint || !navigator.clipboard) {
      return;
    }
    const coordsText = `${activePoint.latitude.toFixed(6)}, ${activePoint.longitude.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(coordsText);
      setInfo(`Coordenadas copiadas: ${coordsText}`);
    } catch {
      setInfo(`Coordenadas: ${coordsText}`);
    }
  };

  const externalLinks = activePoint
    ? buildExternalMapLinks(
        activePoint.latitude,
        activePoint.longitude,
        selectedDevice
          ? `${selectedDevice.brand} ${selectedDevice.model} (${selectedDevice.deviceCode})`
          : 'MobiGuard',
      )
    : null;

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Localização &amp; Mapa</h1>
          <p className="mg-page-subtitle">
            {selectedDevice
              ? `${selectedDevice.brand} ${selectedDevice.model} · ${selectedDevice.platform}${selectedDevice.networkGeneration ? ` · ${selectedDevice.networkGeneration}` : ''} · ${selectedDevice.osVersion ?? 'SO N/D'}`
              : 'Coordenadas autorizadas, serviços Google Maps / iOS Find My e estado real de GPS'}
          </p>
        </div>
        <div className="mg-toolbar">
          <select
            className="mg-select"
            style={{ width: 280 }}
            value={selectedDeviceId ?? ''}
            onChange={(e) => onSelectDevice(e.target.value)}
          >
            {devices.length === 0 && (
              <option value="">Sem dispositivos</option>
            )}
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deviceCode} — {d.brand} {d.model} ({d.platform}
                {d.networkGeneration ? ` ${d.networkGeneration}` : ''})
              </option>
            ))}
          </select>
          {selectedDeviceId && (
            <>
              <button
                type="button"
                className="mg-btn mg-btn-primary"
                disabled={locating}
                onClick={() => void handleCaptureAndSendGps()}
              >
                {locating ? 'A obter GPS...' : 'Localizar Agora (GPS Real)'}
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={loading}
                onClick={() => void loadTracking(selectedDeviceId)}
              >
                Actualizar
              </button>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: '#475569',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                />
                Auto 15s
              </label>
            </>
          )}
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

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
                  : '1.º Plano / Web'}
              </span>
            </div>
          </div>
          <div className="mg-kpi">
            <div className="mg-kpi-label">Ligação / Bateria</div>
            <div style={{ marginTop: 6, fontWeight: 600 }}>
              {locStatus.connectionType ?? 'N/D'} · {locStatus.trackingProfile}
              {activePoint?.batteryLevel !== null &&
              activePoint?.batteryLevel !== undefined
                ? ` · ${activePoint.batteryLevel}% bat.`
                : ''}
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
        <div
          className="mg-toolbar"
          style={{ justifyContent: 'space-between', marginBottom: 12 }}
        >
          <h2 className="mg-panel-title" style={{ margin: 0 }}>
            Mapa de Posicionamento &amp; Serviços Google / iOS
          </h2>
          <div className="mg-toolbar">
            {(!selectedDevice ||
              selectedDevice.platform === DevicePlatform.ANDROID) && (
              <a
                href={PLATFORM_LOCATOR_SERVICES.googleFindDeviceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                Google Encontrar Dispositivo
              </a>
            )}
            {(!selectedDevice ||
              selectedDevice.platform === DevicePlatform.IOS) && (
              <a
                href={PLATFORM_LOCATOR_SERVICES.appleFindMyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                iCloud Buscar (Find My)
              </a>
            )}
          </div>
        </div>

        <LocationMap
          latest={activePoint}
          history={history}
          deviceLabel={
            selectedDevice
              ? `${selectedDevice.brand} ${selectedDevice.model} (${selectedDevice.deviceCode})`
              : undefined
          }
        />

        {activePoint && externalLinks && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, color: '#0f172a', marginBottom: 8 }}>
              <strong>Coordenadas:</strong>{' '}
              <code>
                {activePoint.latitude.toFixed(6)},{' '}
                {activePoint.longitude.toFixed(6)}
              </code>{' '}
              · <strong>Precisão:</strong> ±{activePoint.accuracyMeters} m ·{' '}
              <strong>Provedor:</strong> <code>{activePoint.provider}</code> ·{' '}
              <strong>Recolhida:</strong>{' '}
              {new Date(activePoint.recordedAt).toLocaleString()}
              {resolvedAddress && (
                <div style={{ marginTop: 4, color: '#475569', fontSize: 12 }}>
                  <strong>Endereço aproximado:</strong> {resolvedAddress}
                </div>
              )}
            </div>

            <div className="mg-toolbar">
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                onClick={() => void handleCopyCoordinates()}
              >
                Copiar Coordenadas
              </button>
              <a
                href={externalLinks.googleMapsPinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                Google Maps (Local)
              </a>
              <a
                href={externalLinks.googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                Google Maps (Rota)
              </a>
              <a
                href={externalLinks.googleStreetViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                Street View
              </a>
              <a
                href={externalLinks.appleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                Apple Maps (iOS)
              </a>
            </div>
          </div>
        )}
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">
          Histórico de localizações ({history.length})
        </h2>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Recolha</th>
                <th>Latitude</th>
                <th>Longitude</th>
                <th>Precisão</th>
                <th>Provedor</th>
                <th>Ligação</th>
                <th>Bateria</th>
                <th>Mapa</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ color: '#475569' }}>
                    Sem histórico de coordenadas disponível.
                  </td>
                </tr>
              ) : (
                history.map((point) => {
                  const rowLinks = buildExternalMapLinks(
                    point.latitude,
                    point.longitude,
                    selectedDevice?.deviceCode ?? 'MobiGuard',
                  );
                  return (
                    <tr key={point.id}>
                      <td>{new Date(point.recordedAt).toLocaleString()}</td>
                      <td>
                        <code>{point.latitude.toFixed(6)}</code>
                      </td>
                      <td>
                        <code>{point.longitude.toFixed(6)}</code>
                      </td>
                      <td>{point.accuracyMeters} m</td>
                      <td>
                        <code>{point.provider}</code>
                      </td>
                      <td>{point.connectionType}</td>
                      <td>
                        {point.batteryLevel !== null
                          ? `${point.batteryLevel}%`
                          : 'N/D'}
                      </td>
                      <td>
                        <a
                          href={rowLinks.googleMapsPinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mg-btn mg-btn-secondary"
                          style={{ padding: '4px 8px', fontSize: 12 }}
                        >
                          Google Maps
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

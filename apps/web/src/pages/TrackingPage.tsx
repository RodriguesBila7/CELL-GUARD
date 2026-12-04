import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectionType, DevicePlatform } from '@mobiguard/shared-types';
import { LocationMap } from '../components/LocationMap';
import { StatusBadge } from '../components/StatusBadge';
import { useLocationStream } from '../hooks/useLocationStream';
import {
  DeviceRecord,
  LatestLocationResponse,
  LocationPoint,
  LocationStatusResponse,
  mobiguardApi,
} from '../services/mobiguard.api';
import {
  assessGpsPrecision,
  buildExternalMapLinks,
  captureCurrentBrowserLocation,
  PLATFORM_LOCATOR_SERVICES,
  reverseGeocodeCoordinates,
  startLiveGpsBroadcast,
} from '../utils/location-services';

export function TrackingPage({
  selectedDeviceId,
  onSelectDevice,
  livePoint,
  wsConnected = false,
  onLiveStreamActiveChange,
}: {
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  livePoint: LocationPoint | null;
  wsConnected?: boolean;
  onLiveStreamActiveChange?: (active: boolean) => void;
}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [latest, setLatest] = useState<LatestLocationResponse | null>(null);
  const [history, setHistory] = useState<LocationPoint[]>([]);
  const [locStatus, setLocStatus] = useState<LocationStatusResponse | null>(
    null,
  );
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [streamEnabled, setStreamEnabled] = useState(true);
  const [followLive, setFollowLive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [calibrationStatus, setCalibrationStatus] = useState<string | null>(
    null,
  );

  // Continuous live GPS transmitter state
  const [broadcasting, setBroadcasting] = useState(false);
  const [liveTxCount, setLiveTxCount] = useState(0);
  const [lastLiveTxAt, setLastLiveTxAt] = useState<string | null>(null);
  const broadcasterRef = useRef<{ stop: () => void } | null>(null);

  // Full CRUD form & interactive map pin state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPointId, setEditingPointId] = useState<string | null>(null);
  const [draftLat, setDraftLat] = useState('-25.969200');
  const [draftLng, setDraftLng] = useState('32.573200');
  const [draftAccuracy, setDraftAccuracy] = useState('5');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftConnType, setDraftConnType] = useState<ConnectionType>(
    ConnectionType.WIFI,
  );
  const [savingPoint, setSavingPoint] = useState(false);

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

  const mergeIncomingRealtimePoint = useCallback((point: LocationPoint) => {
    setLatest((prev) =>
      prev
        ? {
            ...prev,
            hasLocation: true,
            connectivityStatus: prev.connectivityStatus,
            location: point,
          }
        : prev,
    );
    setHistory((prev) => [point, ...prev.filter((item) => item.id !== point.id)]);
  }, []);

  const { streamState, lastEventAt } = useLocationStream(
    selectedDeviceId,
    streamEnabled && !editorOpen,
    {
      onSnapshot: (point) => {
        if (point && point.deviceId === selectedDeviceId) {
          mergeIncomingRealtimePoint(point);
        }
      },
      onLocation: (point) => {
        if (point.deviceId === selectedDeviceId) {
          mergeIncomingRealtimePoint(point);
        }
      },
    },
  );

  useEffect(() => {
    onLiveStreamActiveChange?.(streamState === 'live' || broadcasting);
    return () => {
      onLiveStreamActiveChange?.(false);
    };
  }, [streamState, broadcasting, onLiveStreamActiveChange]);

  const stopLiveBroadcast = useCallback(() => {
    broadcasterRef.current?.stop();
    broadcasterRef.current = null;
    setBroadcasting(false);
  }, []);

  useEffect(() => {
    if (selectedDeviceId) {
      stopLiveBroadcast();
      setEditorOpen(false);
      setEditingPointId(null);
      setLiveTxCount(0);
      setLastLiveTxAt(null);
      void loadTracking(selectedDeviceId);
    }
  }, [selectedDeviceId, loadTracking, stopLiveBroadcast]);

  useEffect(() => () => stopLiveBroadcast(), [stopLiveBroadcast]);

  useEffect(() => {
    if (livePoint && livePoint.deviceId === selectedDeviceId) {
      mergeIncomingRealtimePoint(livePoint);
    }
  }, [livePoint, selectedDeviceId, mergeIncomingRealtimePoint]);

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

  const handleToggleLiveBroadcast = () => {
    if (broadcasting) {
      stopLiveBroadcast();
      setInfo('Transmissão GPS em tempo real terminada.');
      return;
    }
    if (!selectedDeviceId) return;

    setError(null);
    setInfo(null);
    setLiveTxCount(0);
    setBroadcasting(true);

    try {
      broadcasterRef.current = startLiveGpsBroadcast({
        minIntervalMs: 5000,
        minDistanceMeters: 3,
        onFix: async (payload, meta) => {
          const saved = await mobiguardApi.checkInDeviceLocation(
            selectedDeviceId,
            {
              ...payload,
              notes: meta.isFirst
                ? 'Início transmissão GPS ao vivo'
                : meta.distanceMovedMeters > 0
                  ? `Movimento ao vivo (+${meta.distanceMovedMeters} m)`
                  : 'Actualização contínua ao vivo',
            },
          );
          mergeIncomingRealtimePoint(saved);
          setLiveTxCount((count) => count + 1);
          setLastLiveTxAt(new Date().toLocaleTimeString());
        },
        onError: (err) => {
          setError(err.message);
          stopLiveBroadcast();
        },
      });
    } catch (err) {
      setBroadcasting(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o rastreio GPS em tempo real.',
      );
    }
  };

  const parsedDraftCoords = useMemo(() => {
    const lat = Number(draftLat);
    const lng = Number(draftLng);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return { latitude: lat, longitude: lng };
    }
    return null;
  }, [draftLat, draftLng]);

  const handlePickCoordinates = useCallback(
    (coords: { latitude: number; longitude: number }) => {
      setDraftLat(coords.latitude.toFixed(6));
      setDraftLng(coords.longitude.toFixed(6));
      setDraftAccuracy('5');
    },
    [],
  );

  const openNewPointEditor = () => {
    setError(null);
    setInfo(null);
    setEditingPointId(null);
    if (activePoint) {
      setDraftLat(activePoint.latitude.toFixed(6));
      setDraftLng(activePoint.longitude.toFixed(6));
      setDraftAccuracy('5');
    }
    setDraftNotes('');
    setDraftConnType(ConnectionType.WIFI);
    setEditorOpen(true);
  };

  const openEditPointEditor = (point: LocationPoint) => {
    setError(null);
    setInfo(null);
    setEditingPointId(point.id);
    setDraftLat(point.latitude.toFixed(6));
    setDraftLng(point.longitude.toFixed(6));
    setDraftAccuracy(String(Math.min(point.accuracyMeters, 15)));
    setDraftNotes(point.notes ?? '');
    setDraftConnType(point.connectionType);
    setEditorOpen(true);
  };

  const handleCaptureAndSendGps = async () => {
    if (!selectedDeviceId) return;
    setError(null);
    setInfo(null);
    setLocating(true);
    setCalibrationStatus('A iniciar leitura GNSS / GPS multi-amostra...');
    try {
      const gpsPayload = await captureCurrentBrowserLocation({
        onProgress: ({ sampleCount, accuracyMeters }) => {
          setCalibrationStatus(
            `A convergir sinal exacto... amostra ${sampleCount} · melhor raio ±${accuracyMeters} m`,
          );
        },
      });
      const saved = await mobiguardApi.checkInDeviceLocation(
        selectedDeviceId,
        gpsPayload,
      );
      const assessment = assessGpsPrecision(
        saved.accuracyMeters,
        saved.provider,
      );
      setInfo(
        `Posição registada (${saved.latitude.toFixed(6)}, ${saved.longitude.toFixed(6)} · ${assessment.label}).`,
      );
      if (assessment.needsCalibrationHint) {
        setDraftLat(saved.latitude.toFixed(6));
        setDraftLng(saved.longitude.toFixed(6));
      }
      await loadTracking(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível captar a localização GPS real.',
      );
    } finally {
      setLocating(false);
      setCalibrationStatus(null);
    }
  };

  const handleSavePointCrud = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDeviceId) return;
    const latitude = Number(draftLat);
    const longitude = Number(draftLng);
    const accuracyMeters = Number(draftAccuracy);

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      setError(
        'Coordenadas inválidas. Latitude deve estar entre -90 e 90 e Longitude entre -180 e 180.',
      );
      return;
    }
    if (!Number.isFinite(accuracyMeters) || accuracyMeters < 1) {
      setError('A precisão deve ser pelo menos 1 metro.');
      return;
    }

    setError(null);
    setInfo(null);
    setSavingPoint(true);
    try {
      if (editingPointId) {
        await mobiguardApi.updateDeviceLocation(
          selectedDeviceId,
          editingPointId,
          {
            latitude,
            longitude,
            accuracyMeters,
            connectionType: draftConnType,
            provider: 'manual-calibration',
            notes: draftNotes.trim() || null,
          },
        );
        setInfo(
          `Ponto calibrado e actualizado (${latitude.toFixed(6)}, ${longitude.toFixed(6)} · ±${accuracyMeters} m).`,
        );
      } else {
        await mobiguardApi.createDeviceLocation(selectedDeviceId, {
          latitude,
          longitude,
          accuracyMeters,
          connectionType: draftConnType,
          provider: 'manual-calibration',
          ...(draftNotes.trim() ? { notes: draftNotes.trim() } : {}),
          recordedAt: new Date().toISOString(),
        });
        setInfo(
          `Novo ponto exacto registado (${latitude.toFixed(6)}, ${longitude.toFixed(6)}).`,
        );
      }
      setEditorOpen(false);
      setEditingPointId(null);
      await loadTracking(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Falha ao guardar o ponto de localização.',
      );
    } finally {
      setSavingPoint(false);
    }
  };

  const handleDeletePoint = async (locationId: string) => {
    if (!selectedDeviceId) return;
    setError(null);
    setInfo(null);
    try {
      await mobiguardApi.deleteDeviceLocation(selectedDeviceId, locationId);
      if (editingPointId === locationId) {
        setEditorOpen(false);
        setEditingPointId(null);
      }
      setInfo('Registo de localização removido do histórico.');
      await loadTracking(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível eliminar o registo.',
      );
    }
  };

  const handleClearHistory = async () => {
    if (!selectedDeviceId || history.length === 0) return;
    if (
      !window.confirm(
        'Tem a certeza que pretende limpar todo o histórico de coordenadas deste dispositivo?',
      )
    ) {
      return;
    }
    setError(null);
    setInfo(null);
    try {
      const res =
        await mobiguardApi.clearDeviceLocationHistory(selectedDeviceId);
      setEditorOpen(false);
      setEditingPointId(null);
      setInfo(`Histórico limpo (${res.deletedCount} registo(s) removidos).`);
      await loadTracking(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao limpar histórico de coordenadas.',
      );
    }
  };

  const handleCopyCoordinates = async () => {
    if (!activePoint || !navigator.clipboard) return;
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

  const precisionAssessment = activePoint
    ? assessGpsPrecision(activePoint.accuracyMeters, activePoint.provider)
    : null;

  const speedKmh =
    activePoint?.speedMps !== null && activePoint?.speedMps !== undefined
      ? (activePoint.speedMps * 3.6).toFixed(1)
      : null;

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Localização em Tempo Real</h1>
          <p className="mg-page-subtitle">
            {selectedDevice
              ? `${selectedDevice.brand} ${selectedDevice.model} · ${selectedDevice.platform}${selectedDevice.networkGeneration ? ` · ${selectedDevice.networkGeneration}` : ''} · ${selectedDevice.osVersion ?? 'SO N/D'}`
              : 'Stream contínuo (SSE + WebSocket), transmissão GPS ao vivo e calibração de pino'}
          </p>
        </div>
        <div className="mg-toolbar">
          <select
            className="mg-select"
            style={{ width: 250 }}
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
                className={`mg-btn ${broadcasting ? 'mg-btn-danger' : 'mg-btn-primary'}`}
                onClick={handleToggleLiveBroadcast}
              >
                {broadcasting
                  ? 'Parar Tempo Real'
                  : 'Iniciar Rastreio Ao Vivo'}
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={locating}
                onClick={() => void handleCaptureAndSendGps()}
              >
                {locating ? 'A calibrar...' : 'Check-in Único'}
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                onClick={openNewPointEditor}
              >
                + Calibrar Ponto
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={loading}
                onClick={() => void loadTracking(selectedDeviceId)}
              >
                Actualizar
              </button>
            </>
          )}
        </div>
      </div>

      {selectedDeviceId && (
        <div className="mg-panel" style={{ padding: '12px 16px' }}>
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <div className="mg-toolbar" style={{ gap: 10 }}>
              <span
                className={`mg-badge ${streamState === 'live' || wsConnected ? 'mg-badge-green' : streamState === 'reconnecting' ? 'mg-badge-amber' : 'mg-badge-neutral'}`}
              >
                {wsConnected && streamState === 'live'
                  ? 'Stream SSE + WebSocket Ao Vivo'
                  : streamState === 'live'
                    ? 'Stream SSE Ao Vivo'
                    : wsConnected
                      ? 'WebSocket Ao Vivo'
                      : streamState === 'connecting' ||
                          streamState === 'reconnecting'
                        ? 'A ligar stream ao vivo...'
                        : 'Stream em pausa'}
              </span>
              {broadcasting && (
                <span className="mg-badge mg-badge-green">
                  Emissor GPS Activo · {liveTxCount} envio(s)
                  {lastLiveTxAt ? ` · último ${lastLiveTxAt}` : ''}
                </span>
              )}
              {speedKmh !== null && (
                <span className="mg-badge mg-badge-blue">
                  Velocidade: {speedKmh} km/h
                  {activePoint?.headingDegrees !== null &&
                  activePoint?.headingDegrees !== undefined
                    ? ` · Rumo ${Math.round(activePoint.headingDegrees)}°`
                    : ''}
                </span>
              )}
              {lastEventAt && (
                <span style={{ fontSize: 12, color: '#475569' }}>
                  Último sinal:{' '}
                  {new Date(lastEventAt).toLocaleTimeString()}
                </span>
              )}
            </div>

            <div className="mg-toolbar" style={{ gap: 12 }}>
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
                  checked={streamEnabled}
                  onChange={(e) => setStreamEnabled(e.target.checked)}
                />
                Receber em tempo real
              </label>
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
                  checked={followLive}
                  onChange={(e) => setFollowLive(e.target.checked)}
                />
                Seguir pino no mapa
              </label>
            </div>
          </div>
          {broadcasting && (
            <div className="mg-hint" style={{ marginTop: 6 }}>
              Transmissão transparente activa neste navegador: enquanto este
              separador permanecer aberto com GPS autorizado, cada deslocação
              igual ou superior a 3 m ou intervalo de 5 s é enviada em tempo
              real para a sua conta MobiGuard.
            </div>
          )}
        </div>
      )}

      {calibrationStatus && (
        <div className="mg-alert mg-alert-info">{calibrationStatus}</div>
      )}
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
            <div
              style={{
                marginTop: 6,
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
              }}
            >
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
            <div className="mg-kpi-label">Qualidade do Sinal</div>
            <div style={{ marginTop: 6 }}>
              {precisionAssessment ? (
                <span className={`mg-badge ${precisionAssessment.badgeClass}`}>
                  {precisionAssessment.label}
                </span>
              ) : (
                <span className="mg-badge mg-badge-neutral">Sem leitura</span>
              )}
            </div>
          </div>
          <div className="mg-kpi">
            <div className="mg-kpi-label">Telemetria &amp; Idade</div>
            <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {activePoint ? (
                <>
                  <span
                    className={`mg-badge ${activePoint.isStale ? 'mg-badge-amber' : 'mg-badge-green'}`}
                  >
                    {activePoint.ageSeconds}s{' '}
                    {activePoint.isStale ? '(Antiga)' : '(Ao vivo)'}
                  </span>
                  {activePoint.batteryLevel !== null && (
                    <span className="mg-badge mg-badge-neutral">
                      Bat. {activePoint.batteryLevel}%
                    </span>
                  )}
                </>
              ) : (
                <span className="mg-badge mg-badge-neutral">
                  Sem coordenadas
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {editorOpen && selectedDeviceId && (
        <div className="mg-panel">
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between', marginBottom: 10 }}
          >
            <h2 className="mg-panel-title" style={{ margin: 0 }}>
              {editingPointId
                ? 'Editar & Calibrar Ponto de Localização'
                : 'Registar Ponto Calibrado / Exacto'}
            </h2>
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => {
                setEditorOpen(false);
                setEditingPointId(null);
              }}
            >
              Fechar editor
            </button>
          </div>
          <p className="mg-hint" style={{ marginBottom: 12 }}>
            Em computadores ou interiores onde a rede Wi-Fi/IP apresenta desvio
            de dezenas de metros, clique no mapa (ou arraste o pino azul na{' '}
            <strong>Vista Satélite</strong>) para fixar a localização exacta.
          </p>
          <form onSubmit={(e) => void handleSavePointCrud(e)}>
            <div className="mg-form-grid">
              <div className="mg-field">
                <label className="mg-label">Latitude (WGS84)</label>
                <input
                  className="mg-input"
                  value={draftLat}
                  onChange={(e) => setDraftLat(e.target.value)}
                  required
                />
              </div>
              <div className="mg-field">
                <label className="mg-label">Longitude (WGS84)</label>
                <input
                  className="mg-input"
                  value={draftLng}
                  onChange={(e) => setDraftLng(e.target.value)}
                  required
                />
              </div>
              <div className="mg-field">
                <label className="mg-label">Precisão (metros)</label>
                <input
                  className="mg-input"
                  type="number"
                  min={1}
                  max={100000}
                  value={draftAccuracy}
                  onChange={(e) => setDraftAccuracy(e.target.value)}
                  required
                />
              </div>
              <div className="mg-field">
                <label className="mg-label">Tipo de ligação</label>
                <select
                  className="mg-select"
                  value={draftConnType}
                  onChange={(e) =>
                    setDraftConnType(e.target.value as ConnectionType)
                  }
                >
                  <option value={ConnectionType.WIFI}>Wi-Fi</option>
                  <option value={ConnectionType.MOBILE_DATA}>
                    Dados Móveis (4G/5G)
                  </option>
                  <option value={ConnectionType.OTHER}>Outra / Manual</option>
                </select>
              </div>
              <div className="mg-field">
                <label className="mg-label">Referência / Nota (opcional)</label>
                <input
                  className="mg-input"
                  maxLength={280}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Ex.: Portão principal / Bloco B / Verificado"
                />
              </div>
            </div>
            <div className="mg-toolbar">
              <button
                type="submit"
                className="mg-btn mg-btn-primary"
                disabled={savingPoint}
              >
                {savingPoint
                  ? 'A guardar...'
                  : editingPointId
                    ? 'Guardar Calibração'
                    : 'Criar Ponto Exacto'}
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={locating}
                onClick={() => void handleCaptureAndSendGps()}
              >
                Recapturar GNSS Agora
              </button>
            </div>
          </form>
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
            {activePoint && !editorOpen && (
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                onClick={() => openEditPointEditor(activePoint)}
              >
                Ajustar Pino Exacto
              </button>
            )}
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
          calibrationMode={editorOpen}
          followLive={followLive}
          draftCoordinates={parsedDraftCoords}
          onPickCoordinates={handlePickCoordinates}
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
              {activePoint.altitudeMeters !== null && (
                <>
                  {' '}
                  · <strong>Altitude:</strong>{' '}
                  {Math.round(activePoint.altitudeMeters)} m
                </>
              )}
              {activePoint.notes && (
                <div style={{ marginTop: 4, color: '#1e3a8a', fontSize: 12 }}>
                  <strong>Nota do operador:</strong> {activePoint.notes}
                </div>
              )}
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
        <div
          className="mg-toolbar"
          style={{ justifyContent: 'space-between', marginBottom: 12 }}
        >
          <h2 className="mg-panel-title" style={{ margin: 0 }}>
            Histórico de localizações ({history.length})
          </h2>
          {history.length > 0 && selectedDeviceId && (
            <button
              type="button"
              className="mg-btn mg-btn-danger"
              onClick={() => void handleClearHistory()}
            >
              Limpar Histórico
            </button>
          )}
        </div>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Recolha</th>
                <th>Latitude</th>
                <th>Longitude</th>
                <th>Precisão</th>
                <th>Provedor</th>
                <th>Referência / Nota</th>
                <th>Acções CRUD</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: '#475569' }}>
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
                  const rowPrecision = assessGpsPrecision(
                    point.accuracyMeters,
                    point.provider,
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
                      <td>
                        <span className={`mg-badge ${rowPrecision.badgeClass}`}>
                          ±{point.accuracyMeters} m
                        </span>
                      </td>
                      <td>
                        <code>{point.provider}</code>
                      </td>
                      <td>{point.notes ?? '—'}</td>
                      <td>
                        <div className="mg-row-actions">
                          <a
                            href={rowLinks.googleMapsPinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mg-btn mg-btn-secondary"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                          >
                            Maps
                          </a>
                          <button
                            type="button"
                            className="mg-btn mg-btn-secondary"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={() => openEditPointEditor(point)}
                          >
                            Calibrar
                          </button>
                          <button
                            type="button"
                            className="mg-btn mg-btn-danger"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={() => void handleDeletePoint(point.id)}
                          >
                            Eliminar
                          </button>
                        </div>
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

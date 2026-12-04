import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  MonitoringSessionStatus,
  MonitoringSessionType,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertStatus,
} from '@mobiguard/shared-types';
import {
  Activity,
  Bell,
  Camera,
  Copy,
  Download,
  FileText,
  Lock,
  Mic,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  Smartphone,
  Trash2,
  Volume2,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type { NavSection } from '../layouts/AppLayout';
import {
  DeviceIntelligenceResponse,
  DeviceRecord,
  IncidentReportDossier,
  mobiguardApi,
} from '../services/mobiguard.api';
import { buildExternalMapLinks } from '../utils/location-services';

type MonitoringTab = 'visual' | 'audio' | 'security' | 'intelligence';

export function MonitoringPage({
  selectedDeviceId,
  onSelectDevice,
  onNavigate,
}: {
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  onNavigate: (next: NavSection) => void;
}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [intel, setIntel] = useState<DeviceIntelligenceResponse | null>(null);
  const [dossier, setDossier] = useState<IncidentReportDossier | null>(null);
  const [tab, setTab] = useState<MonitoringTab>('visual');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Authorized session & remote capture request state
  const [sessionType, setSessionType] = useState<MonitoringSessionType>(
    MonitoringSessionType.DUAL,
  );
  const [sessionDuration, setSessionDuration] = useState(15);
  const [sessionConsent, setSessionConsent] = useState(false);
  const [audioRequestSeconds, setAudioRequestSeconds] = useState(15);

  // Remote security commands (executed remotely on the monitored phone)
  const [alarmSeconds, setAlarmSeconds] = useState(30);
  const [lockMessage, setLockMessage] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [wipeConsent, setWipeConsent] = useState(false);
  const [wipeConfirmation, setWipeConfirmation] = useState('');

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId],
  );

  const activeSession = useMemo(
    () =>
      intel?.sessions.find(
        (s) => s.status === MonitoringSessionStatus.ACTIVE,
      ) ?? null,
    [intel],
  );

  const phoneAgentLink = useMemo(() => {
    if (typeof window === 'undefined' || !selectedDeviceId) return '';
    return `${window.location.origin}/?mode=phone-agent&deviceId=${selectedDeviceId}`;
  }, [selectedDeviceId]);

  const loadDevices = useCallback(async () => {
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
  }, [selectedDeviceId, onSelectDevice]);

  const loadIntelligence = useCallback(async (deviceId: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await mobiguardApi.getDeviceMonitoringIntelligence(deviceId);
      setIntel(data);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar telemetria remota do telemóvel.',
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  useEffect(() => {
    if (selectedDeviceId) {
      setDossier(null);
      setError(null);
      void loadIntelligence(selectedDeviceId);
    }
  }, [selectedDeviceId, loadIntelligence]);

  // Auto-refresh incoming telemetry/captures pushed from the remote phone
  useEffect(() => {
    if (!selectedDeviceId) return;
    const hasPendingWork = Boolean(
      activeSession ||
        intel?.remoteCommands.some(
          (c) =>
            c.status === RemoteCommandStatus.PENDING ||
            c.status === RemoteCommandStatus.DELIVERED,
        ),
    );
    const intervalMs = hasPendingWork ? 3000 : 10000;
    const timer = window.setInterval(() => {
      void loadIntelligence(selectedDeviceId, true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [selectedDeviceId, activeSession, intel?.remoteCommands, loadIntelligence]);

  const handleStartSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDeviceId) return;
    setError(null);
    setInfo(null);
    setBusyAction('session-start');
    try {
      const created = await mobiguardApi.startMonitoringSession(selectedDeviceId, {
        sessionType,
        consentConfirmed: sessionConsent,
        durationMinutes: sessionDuration,
      });
      setSessionConsent(false);
      setInfo(
        `Sessão ${created.sessionType} autorizada para o telemóvel até ${new Date(created.expiresAt).toLocaleTimeString()}.`,
      );
      await loadIntelligence(selectedDeviceId, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao autorizar sessão remota.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopSession = async (sessionId: string) => {
    if (!selectedDeviceId) return;
    setError(null);
    setBusyAction('session-stop');
    try {
      await mobiguardApi.stopMonitoringSession(selectedDeviceId, sessionId);
      setInfo('Sessão remota autorizada encerrada.');
      await loadIntelligence(selectedDeviceId, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao terminar sessão.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCommand = async (
    commandType: RemoteCommandType,
    extra: {
      lockMessage?: string;
      contactPhone?: string;
      alarmDurationSeconds?: number;
      recordDurationSeconds?: number;
      sessionId?: string;
      confirmationCode?: string;
    } = {},
  ) => {
    if (!selectedDeviceId) return;
    setError(null);
    setInfo(null);
    setBusyAction(commandType);
    try {
      const cmd = await mobiguardApi.issueRemoteCommand(selectedDeviceId, {
        commandType,
        ...extra,
      });
      if (commandType === RemoteCommandType.REMOTE_WIPE) {
        setWipeConsent(false);
        setWipeConfirmation('');
      }
      if (commandType === RemoteCommandType.LOCK_SCREEN_MESSAGE) {
        setLockMessage('');
      }
      setInfo(
        `Ordem ${cmd.commandType} enviada para a fila segura do telemóvel (${cmd.status}).`,
      );
      await loadIntelligence(selectedDeviceId, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao enviar comando para o telemóvel.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCapture = async (captureId: string) => {
    if (!selectedDeviceId) return;
    setError(null);
    setBusyAction(captureId);
    try {
      await mobiguardApi.deleteMediaCapture(selectedDeviceId, captureId);
      setInfo('Captura remota eliminada e auditada.');
      await loadIntelligence(selectedDeviceId, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao eliminar captura.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelCommand = async (commandId: string) => {
    if (!selectedDeviceId) return;
    setError(null);
    try {
      await mobiguardApi.cancelRemoteCommand(selectedDeviceId, commandId);
      setInfo('Comando pendente cancelado.');
      await loadIntelligence(selectedDeviceId, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao cancelar comando.',
      );
    }
  };

  const handleEvaluateIntelligence = async () => {
    if (!selectedDeviceId) return;
    setError(null);
    setInfo(null);
    setBusyAction('evaluate');
    try {
      const updated =
        await mobiguardApi.evaluateDeviceIntelligence(selectedDeviceId);
      setIntel(updated);
      setInfo(
        updated.evaluationResult?.connectionAlertCreated
          ? 'Avaliação concluída: alerta de perda de conexão gerado.'
          : 'Estado de conexão do telemóvel avaliado.',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao avaliar inteligência.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateAlert = async (
    alertId: string,
    status: SecurityAlertStatus.ACKNOWLEDGED | SecurityAlertStatus.RESOLVED,
  ) => {
    if (!selectedDeviceId) return;
    setError(null);
    try {
      await mobiguardApi.updateSecurityAlert(selectedDeviceId, alertId, status);
      await loadIntelligence(selectedDeviceId, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao atualizar alerta.',
      );
    }
  };

  const handleGenerateDossier = async () => {
    if (!selectedDeviceId) return;
    setError(null);
    setBusyAction('dossier');
    try {
      const data =
        await mobiguardApi.getMonitoringIncidentReport(selectedDeviceId);
      setDossier(data);
      setTab('intelligence');
      setInfo('Dossiê de incidente gerado com todos os registos do telemóvel.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao gerar dossiê.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportDossierJson = () => {
    if (!dossier) return;
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mobiguard-incidente-${dossier.device.deviceCode}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyAgentLink = async () => {
    if (!phoneAgentLink) return;
    try {
      await navigator.clipboard.writeText(phoneAgentLink);
      setInfo(
        'Ligação do Agente copiada. Abra este link diretamente no telemóvel a monitorizar.',
      );
    } catch {
      setInfo(`Abra no telemóvel monitorado: ${phoneAgentLink}`);
    }
  };

  const latestLoc = intel?.locationIntelligence.latestLocation ?? null;
  const mapLinks = latestLoc
    ? buildExternalMapLinks(
        latestLoc.latitude,
        latestLoc.longitude,
        intel?.device.deviceCode ?? 'MobiGuard',
      )
    : null;

  const canTriggerVisual =
    activeSession?.sessionType === MonitoringSessionType.VISUAL ||
    activeSession?.sessionType === MonitoringSessionType.DUAL;
  const canTriggerAudio =
    activeSession?.sessionType === MonitoringSessionType.AUDIO ||
    activeSession?.sessionType === MonitoringSessionType.DUAL;

  const pendingMediaCommands = useMemo(
    () =>
      (intel?.remoteCommands ?? []).filter(
        (c) =>
          (c.commandType === RemoteCommandType.CAPTURE_PHOTO_FRONT ||
            c.commandType === RemoteCommandType.CAPTURE_PHOTO_REAR ||
            c.commandType === RemoteCommandType.RECORD_AUDIO) &&
          (c.status === RemoteCommandStatus.PENDING ||
            c.status === RemoteCommandStatus.DELIVERED),
      ),
    [intel?.remoteCommands],
  );

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Consola Remota do Telemóvel</h1>
          <p className="mg-page-subtitle">
            Envie ordens autorizadas e visualize capturas, áudio, bloqueio e telemetria SIM vindas do telemóvel monitorado
          </p>
        </div>

        <div className="mg-toolbar">
          <select
            className="mg-select"
            style={{ width: 280 }}
            value={selectedDeviceId ?? ''}
            onChange={(e) => onSelectDevice(e.target.value)}
          >
            {devices.length === 0 ? (
              <option value="">Sem dispositivos</option>
            ) : (
              devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.deviceCode} — {d.brand} {d.model}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            className="mg-btn mg-btn-secondary"
            disabled={!selectedDeviceId}
            onClick={() =>
              selectedDeviceId && void loadIntelligence(selectedDeviceId)
            }
          >
            <RefreshCw size={14} />
            Atualizar
          </button>
          <button
            type="button"
            className="mg-btn mg-btn-secondary"
            disabled={!selectedDeviceId || busyAction === 'evaluate'}
            onClick={() => void handleEvaluateIntelligence()}
          >
            <Activity size={14} />
            Avaliar Conexão
          </button>
          <button
            type="button"
            className="mg-btn mg-btn-primary"
            disabled={!selectedDeviceId || busyAction === 'dossier'}
            onClick={() => void handleGenerateDossier()}
          >
            <FileText size={14} />
            Dossiê Incidente
          </button>
        </div>
      </div>

      <div className="mg-alert mg-alert-info">
        <strong>Execução remota no telemóvel:</strong> este computador funciona apenas como central de comando. Todas as capturas de câmara, gravações de áudio, alarme, bloqueio e leitura SIM correm <strong>exclusivamente no telemóvel monitorado</strong> com a app MobiGuard (Android nativo ou Agente do Telemóvel vinculado) e indicadores visíveis ativos.
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      {/* Device pairing / connection banner */}
      {selectedDeviceId && (
        <div className="mg-panel">
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between', marginBottom: 10 }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <Smartphone size={16} color="#1d4ed8" />
              <strong>{intel?.device.brand} {intel?.device.model}</strong>
              <code>{intel?.device.deviceCode ?? selectedDevice?.deviceCode}</code>
              {intel && <StatusBadge status={intel.device.businessStatus} />}
              {intel && (
                <StatusBadge status={intel.connectionHealth.connectivityStatus} />
              )}
              {intel?.device.activeKey ? (
                <span className="mg-badge mg-badge-green">
                  Agente Criptográfico Activo (v{intel.device.activeKey.keyVersion})
                </span>
              ) : (
                <span className="mg-badge mg-badge-amber">
                  Aguarda vinculação do agente no telemóvel
                </span>
              )}
              {intel?.connectionHealth.isConnectionLost && (
                <span className="mg-badge mg-badge-red">PERDA DE CONEXÃO</span>
              )}
            </div>

            <div className="mg-toolbar">
              {latestLoc && mapLinks && (
                <>
                  <span style={{ fontSize: 12, color: '#475569' }}>
                    {latestLoc.latitude.toFixed(5)}, {latestLoc.longitude.toFixed(5)}{' '}
                    (±{Math.round(latestLoc.accuracyMeters)}m)
                    {latestLoc.notes ? ` · ${latestLoc.notes}` : ''}
                  </span>
                  <a
                    href={mapLinks.googleMapsPinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mg-btn mg-btn-secondary"
                  >
                    Google Maps
                  </a>
                </>
              )}
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                onClick={() => onNavigate('tracking')}
              >
                <Radio size={14} />
                Mapa Tempo Real
              </button>
            </div>
          </div>

          <div
            className="mg-toolbar"
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              padding: '8px 12px',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ fontSize: 12, color: '#334155' }}>
              <strong>Vincular o telemóvel a monitorizar:</strong> use a app Android MobiGuard instalada no smartphone ou abra este link diretamente no telemóvel alvo:{' '}
              <code>{phoneAgentLink}</code>
            </div>
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => void handleCopyAgentLink()}
            >
              <Copy size={13} />
              Copiar Link do Telemóvel
            </button>
          </div>
        </div>
      )}

      {activeSession && (
        <div
          className="mg-alert mg-alert-error"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {canTriggerVisual && (
              <span className="mg-badge mg-badge-red">
                <Camera size={13} /> SESSÃO VISUAL AUTORIZADA NO TELEMÓVEL
              </span>
            )}
            {canTriggerAudio && (
              <span className="mg-badge mg-badge-red">
                <Mic size={13} /> SESSÃO ÁUDIO AUTORIZADA NO TELEMÓVEL
              </span>
            )}
            <span style={{ fontSize: 12 }}>
              Expira às {new Date(activeSession.expiresAt).toLocaleTimeString()} ·{' '}
              Pendentes no telemóvel: {pendingMediaCommands.length}
            </span>
          </div>
          <button
            type="button"
            className="mg-btn mg-btn-secondary"
            onClick={() => void handleStopSession(activeSession.id)}
          >
            Encerrar Sessão no Telemóvel
          </button>
        </div>
      )}

      {/* Console Subtabs */}
      <div className="mg-toolbar" style={{ marginBottom: 16 }}>
        <div className="mg-seg-group">
          <button
            type="button"
            className={`mg-seg-btn ${tab === 'visual' ? 'active' : ''}`}
            onClick={() => setTab('visual')}
          >
            Câmara do Telemóvel ({intel?.visualCaptures.length ?? 0})
          </button>
          <button
            type="button"
            className={`mg-seg-btn ${tab === 'audio' ? 'active' : ''}`}
            onClick={() => setTab('audio')}
          >
            Áudio do Telemóvel ({intel?.audioCaptures.length ?? 0})
          </button>
          <button
            type="button"
            className={`mg-seg-btn ${tab === 'security' ? 'active' : ''}`}
            onClick={() => setTab('security')}
          >
            Segurança Remota ({intel?.remoteCommands.length ?? 0})
          </button>
          <button
            type="button"
            className={`mg-seg-btn ${tab === 'intelligence' ? 'active' : ''}`}
            onClick={() => setTab('intelligence')}
          >
            SIM, Alertas & Dossiê ({intel?.alerts.filter((a) => a.status === SecurityAlertStatus.OPEN).length ?? 0})
          </button>
        </div>
      </div>

      {loading && (
        <div className="mg-alert mg-alert-info">
          A sincronizar telemetria do telemóvel monitorado...
        </div>
      )}

      {/* TAB 1: REMOTE PHONE CAMERA */}
      {tab === 'visual' && (
        <div>
          <div className="mg-panel">
            <h2 className="mg-panel-title">
              1. Autorizar Sessão Remota no Telemóvel
            </h2>
            <form onSubmit={(e) => void handleStartSession(e)}>
              <div className="mg-form-grid">
                <div className="mg-field">
                  <label className="mg-label">Permissão de sessão remota</label>
                  <select
                    className="mg-select"
                    value={sessionType}
                    onChange={(e) =>
                      setSessionType(e.target.value as MonitoringSessionType)
                    }
                  >
                    <option value={MonitoringSessionType.DUAL}>
                      DUAL (Câmara + Microfone do Telemóvel)
                    </option>
                    <option value={MonitoringSessionType.VISUAL}>
                      VISUAL (Apenas Câmara do Telemóvel)
                    </option>
                    <option value={MonitoringSessionType.AUDIO}>
                      AUDIO (Apenas Microfone do Telemóvel)
                    </option>
                  </select>
                </div>
                <div className="mg-field">
                  <label className="mg-label">Janela autorizada</label>
                  <select
                    className="mg-select"
                    value={sessionDuration}
                    onChange={(e) => setSessionDuration(Number(e.target.value))}
                  >
                    <option value={5}>5 minutos</option>
                    <option value={15}>15 minutos</option>
                    <option value={30}>30 minutos</option>
                    <option value={60}>60 minutos</option>
                  </select>
                </div>
              </div>
              <label
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  marginBottom: 12,
                  fontSize: 13,
                }}
              >
                <input
                  type="checkbox"
                  checked={sessionConsent}
                  onChange={(e) => setSessionConsent(e.target.checked)}
                />
                <span>
                  Autorizo explicitamente o telemóvel selecionado a responder a pedidos visuais/áudio com indicador visível ativo no ecrã do telemóvel.
                </span>
              </label>
              <button
                type="submit"
                className="mg-btn mg-btn-primary"
                disabled={
                  !selectedDeviceId ||
                  !sessionConsent ||
                  busyAction === 'session-start'
                }
              >
                Abrir Sessão Autorizada para o Telemóvel
              </button>
            </form>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              2. Solicitar Captura na Câmara do Telemóvel
            </h2>
            <p className="mg-hint" style={{ marginBottom: 12 }}>
              O pedido é colocado na fila segura do telemóvel monitorado. O smartphone ativa o indicador visível, fotografa com a lente escolhida e envia a imagem cifrada por HTTPS para este painel.
            </p>
            <div className="mg-toolbar">
              <button
                type="button"
                className="mg-btn mg-btn-primary"
                disabled={
                  !selectedDeviceId ||
                  !canTriggerVisual ||
                  busyAction === RemoteCommandType.CAPTURE_PHOTO_FRONT
                }
                onClick={() =>
                  void handleCommand(RemoteCommandType.CAPTURE_PHOTO_FRONT, {
                    sessionId: activeSession?.id,
                  })
                }
              >
                <Camera size={14} />
                Solicitar Câmara Frontal no Telemóvel
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={
                  !selectedDeviceId ||
                  !canTriggerVisual ||
                  busyAction === RemoteCommandType.CAPTURE_PHOTO_REAR
                }
                onClick={() =>
                  void handleCommand(RemoteCommandType.CAPTURE_PHOTO_REAR, {
                    sessionId: activeSession?.id,
                  })
                }
              >
                <Camera size={14} />
                Solicitar Câmara Traseira no Telemóvel
              </button>
              {!canTriggerVisual && (
                <span style={{ fontSize: 12, color: '#b45309' }}>
                  Abra primeiro uma sessão VISUAL ou DUAL acima.
                </span>
              )}
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Capturas Recebidas do Telemóvel ({intel?.visualCaptures.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Imagem do Telemóvel</th>
                    <th>Data & Hora</th>
                    <th>Lente</th>
                    <th>Tamanho / SHA-256</th>
                    <th>Origem / Nota</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.visualCaptures.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: '#475569' }}>
                        Ainda não foram recebidas fotografias do telemóvel monitorado.
                      </td>
                    </tr>
                  ) : (
                    intel.visualCaptures.map((cap) => (
                      <tr key={cap.id}>
                        <td>
                          <img
                            src={cap.dataUrl}
                            alt={`Captura remota ${cap.lens ?? ''}`}
                            style={{
                              width: 96,
                              height: 64,
                              objectFit: 'cover',
                              borderRadius: 4,
                              border: '1px solid #cbd5e1',
                            }}
                          />
                        </td>
                        <td>{new Date(cap.capturedAt).toLocaleString()}</td>
                        <td>
                          <StatusBadge status={cap.captureType} />
                        </td>
                        <td>
                          {Math.round(cap.fileSizeBytes / 1024)} KB ·{' '}
                          <code>{cap.checksumSha256.slice(0, 10)}</code>
                        </td>
                        <td>{cap.notes ?? 'Recebida do agente no telemóvel'}</td>
                        <td>
                          <div className="mg-row-actions">
                            <a
                              href={cap.dataUrl}
                              download={`mobiguard-${cap.id.slice(0, 8)}.jpg`}
                              className="mg-btn mg-btn-secondary"
                            >
                              <Download size={13} />
                            </a>
                            <button
                              type="button"
                              className="mg-btn mg-btn-danger"
                              disabled={busyAction === cap.id}
                              onClick={() => void handleDeleteCapture(cap.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REMOTE PHONE AUDIO */}
      {tab === 'audio' && (
        <div>
          <div className="mg-panel">
            <div
              className="mg-toolbar"
              style={{ justifyContent: 'space-between', marginBottom: 12 }}
            >
              <h2 className="mg-panel-title" style={{ margin: 0 }}>
                Solicitar Gravação ao Microfone do Telemóvel
              </h2>
              <span
                className={`mg-badge ${
                  canTriggerAudio ? 'mg-badge-green' : 'mg-badge-neutral'
                }`}
              >
                <Mic size={13} />
                {canTriggerAudio
                  ? 'Sessão áudio autorizada ativa no telemóvel'
                  : 'Requer sessão AUDIO ou DUAL autorizada'}
              </span>
            </div>

            <div className="mg-toolbar">
              <select
                className="mg-select"
                style={{ width: 170 }}
                value={audioRequestSeconds}
                onChange={(e) => setAudioRequestSeconds(Number(e.target.value))}
              >
                <option value={10}>10 segundos</option>
                <option value={15}>15 segundos</option>
                <option value={30}>30 segundos</option>
                <option value={60}>60 segundos</option>
              </select>
              <button
                type="button"
                className="mg-btn mg-btn-primary"
                disabled={
                  !selectedDeviceId ||
                  !canTriggerAudio ||
                  busyAction === RemoteCommandType.RECORD_AUDIO
                }
                onClick={() =>
                  void handleCommand(RemoteCommandType.RECORD_AUDIO, {
                    sessionId: activeSession?.id,
                    recordDurationSeconds: audioRequestSeconds,
                  })
                }
              >
                <Mic size={14} />
                Solicitar Gravação no Telemóvel ({audioRequestSeconds}s)
              </button>
              {!canTriggerAudio && (
                <button
                  type="button"
                  className="mg-btn mg-btn-secondary"
                  onClick={() => setTab('visual')}
                >
                  Autorizar Sessão AUDIO / DUAL
                </button>
              )}
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Gravações Recebidas do Telemóvel ({intel?.audioCaptures.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Data & Hora</th>
                    <th>Reprodução</th>
                    <th>Duração / Tamanho</th>
                    <th>Nota</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.audioCaptures.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ color: '#475569' }}>
                        Ainda não foram recebidos clipes de áudio do telemóvel monitorado.
                      </td>
                    </tr>
                  ) : (
                    intel.audioCaptures.map((clip) => (
                      <tr key={clip.id}>
                        <td>{new Date(clip.capturedAt).toLocaleString()}</td>
                        <td>
                          <audio
                            controls
                            preload="metadata"
                            src={clip.dataUrl}
                            style={{ height: 32, maxWidth: 260 }}
                          />
                        </td>
                        <td>
                          {clip.durationSeconds ?? '—'}s ·{' '}
                          {Math.round(clip.fileSizeBytes / 1024)} KB
                        </td>
                        <td>{clip.notes ?? 'Gravado remotamente no telemóvel'}</td>
                        <td>
                          <div className="mg-row-actions">
                            <a
                              href={clip.dataUrl}
                              download={`mobiguard-audio-${clip.id.slice(0, 8)}.webm`}
                              className="mg-btn mg-btn-secondary"
                            >
                              <Download size={13} />
                            </a>
                            <button
                              type="button"
                              className="mg-btn mg-btn-danger"
                              disabled={busyAction === clip.id}
                              onClick={() => void handleDeleteCapture(clip.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REMOTE PHONE SECURITY */}
      {tab === 'security' && (
        <div>
          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Ordens de Segurança Remota para o Telemóvel
            </h2>
            <div className="mg-toolbar" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className="mg-btn mg-btn-primary"
                disabled={
                  !selectedDeviceId ||
                  busyAction === RemoteCommandType.REMOTE_LOCK
                }
                onClick={() => void handleCommand(RemoteCommandType.REMOTE_LOCK)}
              >
                <Lock size={14} />
                Bloqueio Remoto no Telemóvel
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={
                  !selectedDeviceId ||
                  busyAction === RemoteCommandType.DATA_PROTECTION
                }
                onClick={() =>
                  void handleCommand(RemoteCommandType.DATA_PROTECTION)
                }
              >
                <Shield size={14} />
                Proteção de Dados Pessoais
              </button>
            </div>

            <div className="mg-form-grid">
              <div className="mg-field">
                <label className="mg-label">
                  Alarme Sonoro Remoto no Telemóvel (segundos)
                </label>
                <div className="mg-toolbar">
                  <select
                    className="mg-select"
                    style={{ width: 140 }}
                    value={alarmSeconds}
                    onChange={(e) => setAlarmSeconds(Number(e.target.value))}
                  >
                    <option value={15}>15 segundos</option>
                    <option value={30}>30 segundos</option>
                    <option value={60}>60 segundos</option>
                    <option value={120}>120 segundos</option>
                  </select>
                  <button
                    type="button"
                    className="mg-btn mg-btn-secondary"
                    disabled={!selectedDeviceId}
                    onClick={() =>
                      void handleCommand(RemoteCommandType.AUDIBLE_ALARM, {
                        alarmDurationSeconds: alarmSeconds,
                      })
                    }
                  >
                    <Volume2 size={14} />
                    Tocar Alarme no Telemóvel
                  </button>
                </div>
              </div>

              <div className="mg-field">
                <label className="mg-label">
                  Mensagem Personalizada no Ecrã do Telemóvel
                </label>
                <input
                  className="mg-input"
                  value={lockMessage}
                  onChange={(e) => setLockMessage(e.target.value)}
                  placeholder="Ex.: Equipamento perdido. Contactar +25884..."
                />
                <div className="mg-toolbar" style={{ marginTop: 6 }}>
                  <input
                    className="mg-input"
                    style={{ maxWidth: 200 }}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Contacto retorno (opcional)"
                  />
                  <button
                    type="button"
                    className="mg-btn mg-btn-primary"
                    disabled={!selectedDeviceId || !lockMessage.trim()}
                    onClick={() =>
                      void handleCommand(
                        RemoteCommandType.LOCK_SCREEN_MESSAGE,
                        {
                          lockMessage: lockMessage.trim(),
                          ...(contactPhone.trim()
                            ? { contactPhone: contactPhone.trim() }
                            : {}),
                        },
                      )
                    }
                  >
                    Mostrar Mensagem no Telemóvel
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div
            className="mg-panel"
            style={{ borderColor: '#fecaca', background: '#fffbfb' }}
          >
            <h2 className="mg-panel-title" style={{ color: '#991b1b' }}>
              Apagamento Remoto do Telemóvel (Com Confirmação)
            </h2>
            <p className="mg-hint" style={{ marginBottom: 10 }}>
              A ordem é executada apenas no telemóvel monitorado quando a app MobiGuard possui privilégios de Administrador de Dispositivo ou Android Enterprise / Zero-Touch.
            </p>
            <label
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                marginBottom: 10,
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                checked={wipeConsent}
                onChange={(e) => setWipeConsent(e.target.checked)}
              />
              <span>
                Confirmo o apagamento remoto irreversível no equipamento{' '}
                {selectedDevice?.deviceCode}.
              </span>
            </label>
            <div className="mg-toolbar">
              <input
                className="mg-input"
                style={{ maxWidth: 260 }}
                value={wipeConfirmation}
                onChange={(e) => setWipeConfirmation(e.target.value)}
                placeholder={
                  selectedDevice
                    ? `Digite ${selectedDevice.deviceCode} para confirmar`
                    : 'Código do dispositivo'
                }
              />
              <button
                type="button"
                className="mg-btn mg-btn-danger"
                disabled={
                  !selectedDevice ||
                  !wipeConsent ||
                  wipeConfirmation.trim().toUpperCase() !==
                    selectedDevice.deviceCode.toUpperCase()
                }
                onClick={() =>
                  void handleCommand(RemoteCommandType.REMOTE_WIPE, {
                    confirmationCode: wipeConfirmation.trim(),
                  })
                }
              >
                <ShieldAlert size={14} />
                Enviar Ordem de Apagamento
              </button>
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Fila & Confirmações de Execução pelo Telemóvel ({intel?.remoteCommands.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Ordem</th>
                    <th>Estado no Telemóvel</th>
                    <th>Parâmetros</th>
                    <th>Emissão</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.remoteCommands.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ color: '#475569' }}>
                        Nenhuma ordem remota emitida para este telemóvel.
                      </td>
                    </tr>
                  ) : (
                    intel.remoteCommands.map((cmd) => (
                      <tr key={cmd.id}>
                        <td>
                          <code>{cmd.commandType}</code>
                        </td>
                        <td>
                          <StatusBadge status={cmd.status} />
                          {cmd.failureReason && (
                            <div style={{ fontSize: 11, color: '#b91c1c' }}>
                              {cmd.failureReason}
                            </div>
                          )}
                        </td>
                        <td>
                          <code>{JSON.stringify(cmd.payload ?? {})}</code>
                        </td>
                        <td>{new Date(cmd.createdAt).toLocaleString()}</td>
                        <td>
                          {(cmd.status === RemoteCommandStatus.PENDING ||
                            cmd.status === RemoteCommandStatus.DELIVERED) && (
                            <button
                              type="button"
                              className="mg-btn mg-btn-secondary"
                              onClick={() => void handleCancelCommand(cmd.id)}
                            >
                              Cancelar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SIM TELEMETRY FROM PHONE, ALERTS, ACTIVITY & INCIDENT DOSSIER */}
      {tab === 'intelligence' && (
        <div>
          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Cartão SIM Reportado pelo Telemóvel
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Slot</th>
                    <th>Operadora</th>
                    <th>ICCID Mascarado</th>
                    <th>Estado SIM</th>
                    <th>Trocas Detetadas</th>
                    <th>Última Telemetria do Telemóvel</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.simProfiles.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: '#475569' }}>
                        A aguardar primeira leitura de cartão SIM enviada pelo agente no telemóvel monitorado.
                      </td>
                    </tr>
                  ) : (
                    intel.simProfiles.map((sim) => (
                      <tr key={sim.id}>
                        <td>SIM {sim.simSlotIndex + 1}</td>
                        <td>
                          {sim.carrierName}
                          {sim.countryIso ? ` (${sim.countryIso})` : ''}
                        </td>
                        <td>
                          <code>{sim.iccidMasked}</code>
                        </td>
                        <td>
                          <StatusBadge status={sim.simState} />
                        </td>
                        <td>{sim.changeDetectedCount}</td>
                        <td>{new Date(sim.lastReportedAt).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Alertas de Segurança & Perda de Conexão ({intel?.alerts.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Severidade</th>
                    <th>Tipo</th>
                    <th>Descrição</th>
                    <th>Estado</th>
                    <th>Data</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.alerts.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: '#475569' }}>
                        Sem alertas registados para este telemóvel.
                      </td>
                    </tr>
                  ) : (
                    intel.alerts.map((alert) => (
                      <tr key={alert.id}>
                        <td>
                          <StatusBadge status={alert.severity} />
                        </td>
                        <td>
                          <code>{alert.alertType}</code>
                        </td>
                        <td>
                          <strong>{alert.title}</strong>
                          <div style={{ fontSize: 12, color: '#475569' }}>
                            {alert.description}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={alert.status} />
                        </td>
                        <td>{new Date(alert.createdAt).toLocaleString()}</td>
                        <td>
                          <div className="mg-row-actions">
                            {alert.status === SecurityAlertStatus.OPEN && (
                              <button
                                type="button"
                                className="mg-btn mg-btn-secondary"
                                onClick={() =>
                                  void handleUpdateAlert(
                                    alert.id,
                                    SecurityAlertStatus.ACKNOWLEDGED,
                                  )
                                }
                              >
                                <Bell size={12} /> Confirmar
                              </button>
                            )}
                            {alert.status !== SecurityAlertStatus.RESOLVED && (
                              <button
                                type="button"
                                className="mg-btn mg-btn-primary"
                                onClick={() =>
                                  void handleUpdateAlert(
                                    alert.id,
                                    SecurityAlertStatus.RESOLVED,
                                  )
                                }
                              >
                                Resolver
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Histórico de Atividade do Telemóvel ({intel?.activityTimeline.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Evento</th>
                    <th>Detalhe</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.activityTimeline.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ color: '#475569' }}>
                        Sem atividade registada.
                      </td>
                    </tr>
                  ) : (
                    intel.activityTimeline.map((evt) => (
                      <tr key={evt.id}>
                        <td>{new Date(evt.createdAt).toLocaleString()}</td>
                        <td>
                          <code>{evt.eventType}</code>
                        </td>
                        <td>
                          <code>{JSON.stringify(evt.payload ?? {})}</code>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {dossier && (
            <div className="mg-panel">
              <div
                className="mg-toolbar"
                style={{ justifyContent: 'space-between', marginBottom: 12 }}
              >
                <h2 className="mg-panel-title" style={{ margin: 0 }}>
                  Dossiê de Incidente — {dossier.device.deviceCode}
                </h2>
                <div className="mg-toolbar">
                  <button
                    type="button"
                    className="mg-btn mg-btn-secondary"
                    onClick={handleExportDossierJson}
                  >
                    <Download size={14} /> Exportar JSON
                  </button>
                  <button
                    type="button"
                    className="mg-btn mg-btn-primary"
                    onClick={() => window.print()}
                  >
                    Imprimir / PDF
                  </button>
                </div>
              </div>
              <p style={{ fontSize: 13 }}>
                <strong>Gerado em:</strong>{' '}
                {new Date(dossier.generatedAt).toLocaleString()} ·{' '}
                <strong>Identificadores:</strong>{' '}
                {dossier.device.identifiers
                  .map((i) => `${i.identifierType}: ${i.maskedValue}`)
                  .join(' | ') || '—'}{' '}
                · <strong>Localizações:</strong> {dossier.locationHistory.length}{' '}
                · <strong>Capturas do telemóvel:</strong>{' '}
                {dossier.authorizedMediaSummary.length} ·{' '}
                <strong>Comandos:</strong> {dossier.remoteCommands.length}
              </p>
              <p className="mg-hint">{dossier.complianceNotice}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

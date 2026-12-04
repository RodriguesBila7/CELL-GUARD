import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CameraLens,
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
  Download,
  FileText,
  Lock,
  Mic,
  MicOff,
  Radio,
  Shield,
  ShieldAlert,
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
import {
  blobToDataUrl,
  captureVideoFrameAsJpeg,
  openAuthorizedCameraStream,
  pickSupportedAudioMimeType,
  startAudibleAlarmSynthesizer,
  stopMediaStream,
} from '../utils/media-monitoring';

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

  // Authorized session & visual capture state
  const [sessionType, setSessionType] = useState<MonitoringSessionType>(
    MonitoringSessionType.DUAL,
  );
  const [sessionDuration, setSessionDuration] = useState(15);
  const [sessionConsent, setSessionConsent] = useState(false);
  const [lens, setLens] = useState<CameraLens>(CameraLens.FRONT);
  const [cameraActive, setCameraActive] = useState(false);
  const [captureNotes, setCaptureNotes] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Authorized audio capture state
  const [micActive, setMicActive] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioNotes, setAudioNotes] = useState('');
  const [audioConsent, setAudioConsent] = useState(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioTimerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);

  // Remote security & alarm state
  const [alarmSeconds, setAlarmSeconds] = useState(30);
  const [alarmPlaying, setAlarmPlaying] = useState(false);
  const alarmStopRef = useRef<{ stop: () => void } | null>(null);
  const [lockMessage, setLockMessage] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [wipeConsent, setWipeConsent] = useState(false);
  const [wipeConfirmation, setWipeConfirmation] = useState('');

  // SIM check form state
  const [simCarrier, setSimCarrier] = useState('Vodacom MZ');
  const [simCountry, setSimCountry] = useState('MZ');
  const [simIccid, setSimIccid] = useState('');
  const [simPresent, setSimPresent] = useState(true);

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

  const loadIntelligence = useCallback(async (deviceId: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await mobiguardApi.getDeviceMonitoringIntelligence(deviceId);
      setIntel(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar inteligência do dispositivo.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  useEffect(() => {
    if (selectedDeviceId) {
      setDossier(null);
      void loadIntelligence(selectedDeviceId);
    }
  }, [selectedDeviceId, loadIntelligence]);

  // Cleanup camera, mic, and alarm streams on unmount or device change
  const stopCamera = useCallback(() => {
    stopMediaStream(cameraStreamRef.current);
    cameraStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const cleanupAudioHardware = useCallback(() => {
    if (audioTimerRef.current !== null) {
      window.clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    stopMediaStream(micStreamRef.current);
    micStreamRef.current = null;
    mediaRecorderRef.current = null;
    setMicActive(false);
    setRecordingSeconds(0);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      cleanupAudioHardware();
      alarmStopRef.current?.stop();
    };
  }, [stopCamera, cleanupAudioHardware, selectedDeviceId]);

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
        `Sessão ${created.sessionType} autorizada até ${new Date(created.expiresAt).toLocaleTimeString()} com indicador ${created.activeIndicator}.`,
      );
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao iniciar sessão autorizada.',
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
      stopCamera();
      setInfo('Sessão autorizada encerrada.');
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao terminar sessão.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenCamera = async () => {
    setError(null);
    stopCamera();
    try {
      const stream = await openAuthorizedCameraStream(lens);
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível aceder à câmara neste navegador.',
      );
    }
  };

  const handleCaptureVisual = async () => {
    if (!selectedDeviceId || !videoRef.current || !cameraActive) return;
    setError(null);
    setInfo(null);
    setBusyAction('capture-visual');
    try {
      const dataUrl = captureVideoFrameAsJpeg(videoRef.current, 800, 0.78);
      const saved = await mobiguardApi.createVisualCapture(selectedDeviceId, {
        ...(activeSession ? { sessionId: activeSession.id } : {}),
        lens,
        mimeType: 'image/jpeg',
        dataUrl,
        consentConfirmed: true,
        indicatorDisplayed: true,
        capturedAt: new Date().toISOString(),
        ...(captureNotes.trim() ? { notes: captureNotes.trim() } : {}),
      });
      setCaptureNotes('');
      setInfo(
        `Captura ${saved.lens} registada (${Math.round(saved.fileSizeBytes / 1024)} KB).`,
      );
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao guardar captura visual.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartAudioRecording = async () => {
    if (!selectedDeviceId) return;
    if (!activeSession && !audioConsent) {
      setError(
        'Confirme o consentimento explícito ou inicie uma sessão autorizada antes de gravar áudio.',
      );
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Este navegador não suporta gravação de áudio MediaRecorder.');
      return;
    }

    setError(null);
    setInfo(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        const elapsedSeconds = Math.max(
          1,
          Math.round((Date.now() - recordingStartRef.current) / 1000),
        );
        const blob = new Blob(chunks, { type: mimeType });
        cleanupAudioHardware();

        void (async () => {
          setBusyAction('upload-audio');
          try {
            const dataUrl = await blobToDataUrl(blob);
            const saved = await mobiguardApi.createAudioCapture(
              selectedDeviceId,
              {
                ...(activeSession ? { sessionId: activeSession.id } : {}),
                mimeType: mimeType.split(';')[0] || 'audio/webm',
                durationSeconds: Math.min(180, elapsedSeconds),
                dataUrl,
                consentConfirmed: true,
                indicatorDisplayed: true,
                capturedAt: new Date().toISOString(),
                ...(audioNotes.trim() ? { notes: audioNotes.trim() } : {}),
              },
            );
            setAudioNotes('');
            setInfo(
              `Áudio autorizado guardado (${saved.durationSeconds}s, ${Math.round(saved.fileSizeBytes / 1024)} KB).`,
            );
            await loadIntelligence(selectedDeviceId);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : 'Erro ao enviar gravação de áudio.',
            );
          } finally {
            setBusyAction(null);
          }
        })();
      };

      micStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      setMicActive(true);
      setRecordingSeconds(0);
      audioTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(
          Math.max(0, Math.round((Date.now() - recordingStartRef.current) / 1000)),
        );
      }, 1000);
      recorder.start();
    } catch (err) {
      cleanupAudioHardware();
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ativar o microfone neste navegador.',
      );
    }
  };

  const handleStopAudioRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    } else {
      cleanupAudioHardware();
    }
  };

  const handleDeleteCapture = async (captureId: string) => {
    if (!selectedDeviceId) return;
    setError(null);
    setBusyAction(captureId);
    try {
      await mobiguardApi.deleteMediaCapture(selectedDeviceId, captureId);
      setInfo('Registo de média eliminado e auditado.');
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao eliminar registo.',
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
      setInfo(`Comando ${cmd.commandType} emitido (estado: ${cmd.status}).`);
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao emitir comando remoto.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleLocalSiren = () => {
    setError(null);
    if (alarmPlaying) {
      alarmStopRef.current?.stop();
      alarmStopRef.current = null;
      setAlarmPlaying(false);
      return;
    }
    try {
      alarmStopRef.current = startAudibleAlarmSynthesizer(alarmSeconds, () => {
        setAlarmPlaying(false);
        alarmStopRef.current = null;
      });
      setAlarmPlaying(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao tocar alarme.');
    }
  };

  const handleCancelCommand = async (commandId: string) => {
    if (!selectedDeviceId) return;
    setError(null);
    try {
      await mobiguardApi.cancelRemoteCommand(selectedDeviceId, commandId);
      setInfo('Comando pendente cancelado.');
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao cancelar comando.',
      );
    }
  };

  const handleReportSim = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDeviceId) return;
    setError(null);
    setInfo(null);
    setBusyAction('sim-check');
    try {
      const res = await mobiguardApi.reportSimTelemetry(selectedDeviceId, {
        simSlotIndex: 0,
        carrierName: simCarrier,
        ...(simCountry.trim() ? { countryIso: simCountry.trim() } : {}),
        ...(simPresent ? { iccid: simIccid } : {}),
        simPresent,
      });
      setSimIccid('');
      setInfo(
        res.simChanged
          ? `ALERTA DE TROCA DE SIM: ${res.profile.carrierName} (${res.profile.iccidMasked}).`
          : `Baseline SIM verificada: ${res.profile.carrierName} (${res.profile.iccidMasked}).`,
      );
      await loadIntelligence(selectedDeviceId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao verificar cartão SIM.',
      );
    } finally {
      setBusyAction(null);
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
          ? 'Avaliação concluída: foi gerado um alerta de perda de conexão.'
          : 'Avaliação de conexão e segurança atualizada.',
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
      await loadIntelligence(selectedDeviceId);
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
      setInfo('Relatório avançado de incidente gerado e registado em auditoria.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao gerar relatório.',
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

  const latestLoc = intel?.locationIntelligence.latestLocation ?? null;
  const mapLinks = latestLoc
    ? buildExternalMapLinks(
        latestLoc.latitude,
        latestLoc.longitude,
        intel?.device.deviceCode ?? 'MobiGuard',
      )
    : null;

  const isVisualAuthorized =
    cameraActive ||
    activeSession?.sessionType === MonitoringSessionType.VISUAL ||
    activeSession?.sessionType === MonitoringSessionType.DUAL;
  const isAudioAuthorized =
    micActive ||
    activeSession?.sessionType === MonitoringSessionType.AUDIO ||
    activeSession?.sessionType === MonitoringSessionType.DUAL;

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Monitorização & Segurança Avançada</h1>
          <p className="mg-page-subtitle">
            Câmara e áudio mediante consentimento explícito, comandos remotos, análise SIM e relatórios de incidentes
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
            Relatório de Incidente
          </button>
        </div>
      </div>

      <div className="mg-alert mg-alert-info">
        <strong>Nota técnica e ética:</strong> o IMEI sozinho não ativa câmara, microfone nem bloqueio remoto. Estas ferramentas exigem aplicação MobiGuard previamente instalada, permissões concedidas e autorização visível do proprietário (sem acesso oculto).
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      {/* Visible hardware & session indicators */}
      {(isVisualAuthorized || isAudioAuthorized) && (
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {isVisualAuthorized && (
              <span className="mg-badge mg-badge-red">
                <Camera size={13} />
                CÂMARA ACTIVA (SESSÃO AUTORIZADA)
              </span>
            )}
            {isAudioAuthorized && (
              <span className="mg-badge mg-badge-red">
                <Mic size={13} />
                MICROFONE ACTIVO {micActive ? `(${recordingSeconds}s)` : ''}
              </span>
            )}
            {activeSession && (
              <span style={{ fontSize: 12 }}>
                Expira às {new Date(activeSession.expiresAt).toLocaleTimeString()}
              </span>
            )}
          </div>
          {activeSession && (
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => void handleStopSession(activeSession.id)}
            >
              Encerrar Sessão Autorizada
            </button>
          )}
        </div>
      )}

      {/* Pillar 1 quick intelligence summary */}
      {intel && (
        <div className="mg-panel">
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between' }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong>{intel.device.brand} {intel.device.model}</strong>
              <code>{intel.device.deviceCode}</code>
              <StatusBadge status={intel.device.businessStatus} />
              <StatusBadge status={intel.connectionHealth.connectivityStatus} />
              {intel.connectionHealth.isConnectionLost && (
                <span className="mg-badge mg-badge-red">PERDA DE CONEXÃO</span>
              )}
              {intel.simProfiles.some((s) => s.changeDetectedCount > 0) && (
                <span className="mg-badge mg-badge-red">TROCA DE SIM DETETADA</span>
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
        </div>
      )}

      {/* Module tabs */}
      <div className="mg-toolbar" style={{ marginBottom: 16 }}>
        <div className="mg-seg-group">
          <button
            type="button"
            className={`mg-seg-btn ${tab === 'visual' ? 'active' : ''}`}
            onClick={() => setTab('visual')}
          >
            Câmara Autorizada ({intel?.visualCaptures.length ?? 0})
          </button>
          <button
            type="button"
            className={`mg-seg-btn ${tab === 'audio' ? 'active' : ''}`}
            onClick={() => setTab('audio')}
          >
            Módulo de Áudio ({intel?.audioCaptures.length ?? 0})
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
            Inteligência SIM, Alertas & Relatório ({intel?.alerts.filter((a) => a.status === SecurityAlertStatus.OPEN).length ?? 0})
          </button>
        </div>
      </div>

      {loading && <div className="mg-alert mg-alert-info">A atualizar telemetria de segurança...</div>}

      {/* TAB 1: AUTHORIZED VISUAL MONITORING */}
      {tab === 'visual' && (
        <div>
          <div className="mg-panel">
            <h2 className="mg-panel-title">Autorização de Sessão Visual / Áudio</h2>
            <form onSubmit={(e) => void handleStartSession(e)}>
              <div className="mg-form-grid">
                <div className="mg-field">
                  <label className="mg-label">Tipo de sessão autorizada</label>
                  <select
                    className="mg-select"
                    value={sessionType}
                    onChange={(e) =>
                      setSessionType(e.target.value as MonitoringSessionType)
                    }
                  >
                    <option value={MonitoringSessionType.DUAL}>
                      DUAL (Câmara + Microfone)
                    </option>
                    <option value={MonitoringSessionType.VISUAL}>
                      VISUAL (Apenas Câmara)
                    </option>
                    <option value={MonitoringSessionType.AUDIO}>
                      AUDIO (Apenas Microfone)
                    </option>
                  </select>
                </div>
                <div className="mg-field">
                  <label className="mg-label">Validade (minutos)</label>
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
                  Autorizo de forma explícita a abertura desta sessão transparente com indicador visível ativo para recuperação do meu dispositivo.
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
                Autorizar Sessão no Dispositivo
              </button>
            </form>
          </div>

          <div className="mg-panel">
            <div
              className="mg-toolbar"
              style={{ justifyContent: 'space-between', marginBottom: 12 }}
            >
              <h2 className="mg-panel-title" style={{ margin: 0 }}>
                Captura Frontal / Traseira com Indicador Visível
              </h2>
              <div className="mg-seg-group">
                <button
                  type="button"
                  className={`mg-seg-btn ${lens === CameraLens.FRONT ? 'active' : ''}`}
                  onClick={() => setLens(CameraLens.FRONT)}
                >
                  Câmara Frontal
                </button>
                <button
                  type="button"
                  className={`mg-seg-btn ${lens === CameraLens.REAR ? 'active' : ''}`}
                  onClick={() => setLens(CameraLens.REAR)}
                >
                  Câmara Traseira
                </button>
              </div>
            </div>

            <div className="mg-form-grid">
              <div>
                <div
                  style={{
                    background: '#0f172a',
                    borderRadius: 6,
                    minHeight: 220,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  {cameraActive && (
                    <span
                      className="mg-badge mg-badge-red"
                      style={{ position: 'absolute', top: 10, left: 10, zIndex: 2 }}
                    >
                      <Camera size={12} /> CÂMARA {lens} ACTIVA
                    </span>
                  )}
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    style={{
                      width: '100%',
                      maxHeight: 260,
                      objectFit: 'cover',
                      display: cameraActive ? 'block' : 'none',
                    }}
                  />
                  {!cameraActive && (
                    <span style={{ color: '#94a3b8', fontSize: 13 }}>
                      Pré-visualização inativa. Clique em &quot;Ativar Câmara Autorizada&quot; neste dispositivo ou receba capturas do agente móvel.
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="mg-field">
                  <label className="mg-label">Nota da captura (opcional)</label>
                  <input
                    className="mg-input"
                    value={captureNotes}
                    onChange={(e) => setCaptureNotes(e.target.value)}
                    placeholder="Ex.: Verificação visual de recuperação"
                  />
                </div>
                <div className="mg-toolbar">
                  {!cameraActive ? (
                    <button
                      type="button"
                      className="mg-btn mg-btn-secondary"
                      onClick={() => void handleOpenCamera()}
                    >
                      <Camera size={14} />
                      Ativar Câmara Autorizada
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="mg-btn mg-btn-primary"
                        disabled={busyAction === 'capture-visual'}
                        onClick={() => void handleCaptureVisual()}
                      >
                        Capturar Fotografia ({lens})
                      </button>
                      <button
                        type="button"
                        className="mg-btn mg-btn-secondary"
                        onClick={stopCamera}
                      >
                        Desligar Câmara
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Histórico de Capturas Visuais ({intel?.visualCaptures.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Pré-visualização</th>
                    <th>Data & Hora</th>
                    <th>Câmara</th>
                    <th>Tamanho / SHA-256</th>
                    <th>Nota</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.visualCaptures.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: '#475569' }}>
                        Nenhuma captura visual registada para este equipamento.
                      </td>
                    </tr>
                  ) : (
                    intel.visualCaptures.map((cap) => (
                      <tr key={cap.id}>
                        <td>
                          <img
                            src={cap.dataUrl}
                            alt={`Captura ${cap.lens ?? ''}`}
                            style={{
                              width: 88,
                              height: 60,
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
                        <td>{cap.notes ?? '—'}</td>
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

      {/* TAB 2: AUTHORIZED AUDIO MODULE */}
      {tab === 'audio' && (
        <div>
          <div className="mg-panel">
            <div
              className="mg-toolbar"
              style={{ justifyContent: 'space-between', marginBottom: 12 }}
            >
              <h2 className="mg-panel-title" style={{ margin: 0 }}>
                Gravação de Áudio com Autorização Explícita
              </h2>
              <span
                className={`mg-badge ${micActive ? 'mg-badge-red' : 'mg-badge-neutral'}`}
              >
                {micActive ? <Mic size={13} /> : <MicOff size={13} />}
                {micActive
                  ? `MICROFONE ACTIVO — ${recordingSeconds}s`
                  : 'Microfone inativo'}
              </span>
            </div>

            <div className="mg-field">
              <label className="mg-label">Descrição da gravação (opcional)</label>
              <input
                className="mg-input"
                value={audioNotes}
                onChange={(e) => setAudioNotes(e.target.value)}
                placeholder="Ex.: Registo áudio ambiente autorizado"
              />
            </div>

            {!activeSession && (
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
                  checked={audioConsent}
                  onChange={(e) => setAudioConsent(e.target.checked)}
                />
                <span>
                  Confirmo autorização explícita do proprietário para gravar áudio com indicador de microfone ativo visível.
                </span>
              </label>
            )}

            <div className="mg-toolbar">
              {!micActive ? (
                <button
                  type="button"
                  className="mg-btn mg-btn-primary"
                  disabled={!selectedDeviceId || busyAction === 'upload-audio'}
                  onClick={() => void handleStartAudioRecording()}
                >
                  <Mic size={14} />
                  Iniciar Gravação Autorizada
                </button>
              ) : (
                <button
                  type="button"
                  className="mg-btn mg-btn-danger"
                  onClick={handleStopAudioRecording}
                >
                  <MicOff size={14} />
                  Parar & Guardar Áudio ({recordingSeconds}s)
                </button>
              )}
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Histórico de Sessões & Registos de Áudio ({intel?.audioCaptures.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Data & Hora</th>
                    <th>Reprodução</th>
                    <th>Duração / Formato</th>
                    <th>Nota</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.audioCaptures.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ color: '#475569' }}>
                        Nenhuma gravação de áudio registada para este dispositivo.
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
                        <td>{clip.notes ?? '—'}</td>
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

      {/* TAB 3: REMOTE SECURITY */}
      {tab === 'security' && (
        <div>
          <div className="mg-panel">
            <h2 className="mg-panel-title">Ações de Segurança Remota</h2>
            <div className="mg-toolbar" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className="mg-btn mg-btn-primary"
                disabled={!selectedDeviceId || busyAction === RemoteCommandType.REMOTE_LOCK}
                onClick={() => void handleCommand(RemoteCommandType.REMOTE_LOCK)}
              >
                <Lock size={14} />
                Bloqueio Remoto
              </button>
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                disabled={!selectedDeviceId || busyAction === RemoteCommandType.DATA_PROTECTION}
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
                <label className="mg-label">Alarme Sonoro (duração em segundos)</label>
                <div className="mg-toolbar">
                  <select
                    className="mg-select"
                    style={{ width: 130 }}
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
                    Enviar Alarme Remoto
                  </button>
                  <button
                    type="button"
                    className={`mg-btn ${alarmPlaying ? 'mg-btn-danger' : 'mg-btn-secondary'}`}
                    onClick={handleToggleLocalSiren}
                  >
                    {alarmPlaying ? 'Parar Sirene Local' : 'Tocar Sirene Local'}
                  </button>
                </div>
              </div>

              <div className="mg-field">
                <label className="mg-label">Mensagem Personalizada no Ecrã</label>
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
                    Exibir Mensagem no Ecrã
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
              Apagamento Remoto (Com Confirmação Obrigatória)
            </h2>
            <p className="mg-hint" style={{ marginBottom: 10 }}>
              A eliminação remota apaga dados do utilizador apenas quando o dispositivo tiver o agente MobiGuard ativo com privilégios de Administrador de Dispositivo ou Android Enterprise / Zero-Touch.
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
                Compreendo que esta ação é irreversível após execução pelo agente do dispositivo.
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
                Confirmar Apagamento Remoto
              </button>
            </div>
          </div>

          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Histórico de Comandos Remotos ({intel?.remoteCommands.length ?? 0})
            </h2>
            <div className="mg-table-wrap">
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Comando</th>
                    <th>Estado</th>
                    <th>Detalhes</th>
                    <th>Emissão</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.remoteCommands.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ color: '#475569' }}>
                        Nenhum comando emitido para este dispositivo.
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

      {/* TAB 4: SIM INTELLIGENCE, ALERTS, ACTIVITY & INCIDENT REPORT */}
      {tab === 'intelligence' && (
        <div>
          <div className="mg-panel">
            <h2 className="mg-panel-title">
              Monitorização do Cartão SIM & Deteção de Alterações
            </h2>
            <div className="mg-table-wrap" style={{ marginBottom: 14 }}>
              <table className="mg-table">
                <thead>
                  <tr>
                    <th>Slot</th>
                    <th>Operadora</th>
                    <th>ICCID Mascarado</th>
                    <th>Estado SIM</th>
                    <th>Alterações Detetadas</th>
                    <th>Última Verificação</th>
                  </tr>
                </thead>
                <tbody>
                  {!intel || intel.simProfiles.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: '#475569' }}>
                        Nenhuma linha base de cartão SIM registada ainda.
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

            <form onSubmit={(e) => void handleReportSim(e)}>
              <div className="mg-form-grid">
                <div className="mg-field">
                  <label className="mg-label">Operadora</label>
                  <input
                    className="mg-input"
                    value={simCarrier}
                    onChange={(e) => setSimCarrier(e.target.value)}
                    required
                  />
                </div>
                <div className="mg-field">
                  <label className="mg-label">País (ISO)</label>
                  <input
                    className="mg-input"
                    value={simCountry}
                    onChange={(e) => setSimCountry(e.target.value)}
                    maxLength={8}
                  />
                </div>
                <div className="mg-field">
                  <label className="mg-label">Estado do SIM</label>
                  <select
                    className="mg-select"
                    value={simPresent ? 'PRESENT' : 'ABSENT'}
                    onChange={(e) => setSimPresent(e.target.value === 'PRESENT')}
                  >
                    <option value="PRESENT">Cartão SIM presente</option>
                    <option value="ABSENT">Sem cartão SIM</option>
                  </select>
                </div>
                {simPresent && (
                  <div className="mg-field">
                    <label className="mg-label">ICCID (armazenado apenas como hash + máscara)</label>
                    <input
                      className="mg-input"
                      value={simIccid}
                      onChange={(e) => setSimIccid(e.target.value)}
                      placeholder="Ex.: 8925801234567890123"
                      minLength={8}
                      required
                    />
                  </div>
                )}
              </div>
              <button
                type="submit"
                className="mg-btn mg-btn-secondary"
                disabled={!selectedDeviceId || busyAction === 'sim-check'}
              >
                Registar / Verificar Cartão SIM
              </button>
            </form>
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
                        Sem alertas registados para este dispositivo.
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
              Histórico Unificado de Atividade ({intel?.activityTimeline.length ?? 0})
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
                        Sem eventos registados.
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
                · <strong>Capturas autorizadas:</strong>{' '}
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

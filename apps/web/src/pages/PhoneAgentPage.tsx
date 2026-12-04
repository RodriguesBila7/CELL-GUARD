import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CameraLens,
  DeviceKeyAlgorithm,
  RemoteCommandStatus,
  RemoteCommandType,
} from '@mobiguard/shared-types';
import {
  Camera,
  Lock,
  Mic,
  Radio,
  Shield,
  Smartphone,
  Volume2,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import {
  DeviceRecord,
  mobiguardApi,
  MonitoringSessionRecord,
  RemoteCommandRecord,
} from '../services/mobiguard.api';
import {
  generateEcdsaP256Identity,
  loadStoredAgentIdentity,
  saveStoredAgentIdentity,
  signChallengeCanonicalPayload,
  StoredPhoneAgentIdentity,
} from '../utils/device-agent-crypto';
import { startLiveGpsBroadcast } from '../utils/location-services';
import {
  blobToDataUrl,
  captureVideoFrameAsJpeg,
  openAuthorizedCameraStream,
  pickSupportedAudioMimeType,
  startAudibleAlarmSynthesizer,
  stopMediaStream,
} from '../utils/media-monitoring';

export function PhoneAgentPage({
  initialDeviceId,
  onExitAgentMode,
}: {
  initialDeviceId: string | null;
  onExitAgentMode: () => void;
}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [deviceId, setDeviceId] = useState<string>(initialDeviceId ?? '');
  const [identity, setIdentity] = useState<StoredPhoneAgentIdentity | null>(
    null,
  );
  const [agentActive, setAgentActive] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const [cameraBanner, setCameraBanner] = useState<string | null>(null);
  const [micBanner, setMicBanner] = useState<string | null>(null);
  const [lockOverlay, setLockOverlay] = useState<{
    message: string;
    contactPhone?: string;
  } | null>(null);
  const [alarmPlaying, setAlarmPlaying] = useState(false);
  const [authorizedSessions, setAuthorizedSessions] = useState<
    MonitoringSessionRecord[]
  >([]);
  const [recentCommands, setRecentCommands] = useState<RemoteCommandRecord[]>(
    [],
  );
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Optional SIM state sync from phone
  const [simCarrier, setSimCarrier] = useState('Vodacom MZ');
  const [simCountry, setSimCountry] = useState('MZ');
  const [simIccid, setSimIccid] = useState('');
  const [simPresent, setSimPresent] = useState(true);

  const gpsControlRef = useRef<{ stop: () => void } | null>(null);
  const alarmStopRef = useRef<{ stop: () => void } | null>(null);
  const processedCommandsRef = useRef<Set<string>>(new Set());

  const appendLog = useCallback((msg: string) => {
    const stamp = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${stamp}] ${msg}`, ...prev].slice(0, 20));
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const res = await mobiguardApi.listDevices(1, 50);
        setDevices(res.items);
        if (!deviceId && res.items.length > 0) {
          setDeviceId(res.items[0].id);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Erro ao listar dispositivos.',
        );
      }
    })();
  }, [deviceId]);

  useEffect(() => {
    if (!deviceId) {
      setIdentity(null);
      return;
    }
    const stored = loadStoredAgentIdentity(deviceId);
    setIdentity(stored);
  }, [deviceId]);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === deviceId) ?? null,
    [devices, deviceId],
  );

  const authenticateWithStoredIdentity = useCallback(
    async (stored: StoredPhoneAgentIdentity): Promise<StoredPhoneAgentIdentity> => {
      const challenge = await mobiguardApi.createDeviceChallenge(stored.deviceId);
      const timestamp = new Date().toISOString();
      const canonical = `mobiguard:v1:${stored.deviceCode}:${stored.keyVersion}:${challenge.nonce}:${timestamp}`;
      const signature = await signChallengeCanonicalPayload(
        stored.privateJwk,
        canonical,
      );
      const verified = await mobiguardApi.verifyDeviceChallenge(stored.deviceId, {
        keyVersion: stored.keyVersion,
        nonce: challenge.nonce,
        timestamp,
        signature,
      });
      const updated: StoredPhoneAgentIdentity = {
        ...stored,
        deviceAccessToken: verified.deviceAccessToken,
      };
      saveStoredAgentIdentity(updated);
      setIdentity(updated);
      return updated;
    },
    [],
  );

  const handleEnrollPhone = async () => {
    if (!selectedDevice) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const kp = await generateEcdsaP256Identity();
      const provisioned = await mobiguardApi.provisionDeviceKey(
        selectedDevice.id,
        {
          algorithm: DeviceKeyAlgorithm.ECDSA_P256,
          publicKeyPem: kp.publicKeyPem,
        },
      );
      const baseIdentity: StoredPhoneAgentIdentity = {
        deviceId: selectedDevice.id,
        deviceCode: selectedDevice.deviceCode,
        keyVersion: provisioned.keyVersion,
        publicKeyPem: kp.publicKeyPem,
        privateJwk: kp.privateJwk,
        publicJwk: kp.publicJwk,
      };
      await authenticateWithStoredIdentity(baseIdentity);
      setInfo(
        `Telemóvel ${selectedDevice.deviceCode} vinculado com chave ECDSA P-256 v${provisioned.keyVersion}.`,
      );
      appendLog(
        `Identidade criptográfica v${provisioned.keyVersion} vinculada neste telemóvel.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao vincular este telemóvel.',
      );
    } finally {
      setBusy(false);
    }
  };

  const executeRemoteCommandOnPhone = useCallback(
    async (token: string, cmd: RemoteCommandRecord) => {
      try {
        await mobiguardApi.agentAckCommand(token, cmd.id, {
          status: RemoteCommandStatus.DELIVERED,
        });
      } catch {
        // Proceed cleanly
      }

      const payload = cmd.payload ?? {};

      if (
        cmd.commandType === RemoteCommandType.CAPTURE_PHOTO_FRONT ||
        cmd.commandType === RemoteCommandType.CAPTURE_PHOTO_REAR
      ) {
        const lens =
          cmd.commandType === RemoteCommandType.CAPTURE_PHOTO_FRONT
            ? CameraLens.FRONT
            : CameraLens.REAR;
        const sessionId =
          typeof payload.sessionId === 'string' ? payload.sessionId : undefined;
        let stream: MediaStream | null = null;
        try {
          setCameraBanner(
            `CÂMARA ${lens} DO TELEMÓVEL ACTIVA (Sessão Autorizada)`,
          );
          appendLog(`A capturar fotografia remota (${lens}) neste telemóvel...`);
          stream = await openAuthorizedCameraStream(lens);
          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.srcObject = stream;
          await new Promise<void>((resolve) => {
            video.onloadedmetadata = () => resolve();
            setTimeout(() => resolve(), 1500);
          });
          await video.play();
          await new Promise((r) => setTimeout(r, 350));
          const dataUrl = captureVideoFrameAsJpeg(video, 800, 0.78);
          stopMediaStream(stream);
          stream = null;

          await mobiguardApi.agentUploadVisualCapture(token, {
            ...(sessionId ? { sessionId } : {}),
            lens,
            mimeType: 'image/jpeg',
            dataUrl,
            indicatorDisplayed: true,
            capturedAt: new Date().toISOString(),
            notes: `Captura remota ${lens} executada no telemóvel`,
          });
          await mobiguardApi.agentAckCommand(token, cmd.id, {
            status: RemoteCommandStatus.EXECUTED,
          });
          appendLog(`Fotografia ${lens} enviada para a Consola Central.`);
        } catch (err) {
          stopMediaStream(stream);
          const reason =
            err instanceof Error ? err.message : 'Câmara recusada no telemóvel';
          await mobiguardApi.agentAckCommand(token, cmd.id, {
            status: RemoteCommandStatus.REJECTED,
            failureReason: reason.slice(0, 240),
          });
          appendLog(`Falha na câmara ${lens}: ${reason}`);
        } finally {
          setCameraBanner(null);
        }
        return;
      }

      if (cmd.commandType === RemoteCommandType.RECORD_AUDIO) {
        const duration =
          typeof payload.recordDurationSeconds === 'number'
            ? Math.max(3, Math.min(120, payload.recordDurationSeconds))
            : 10;
        const sessionId =
          typeof payload.sessionId === 'string' ? payload.sessionId : undefined;
        let stream: MediaStream | null = null;
        try {
          if (
            typeof navigator === 'undefined' ||
            !navigator.mediaDevices?.getUserMedia ||
            typeof MediaRecorder === 'undefined'
          ) {
            throw new Error('MediaRecorder indisponível neste navegador móvel.');
          }
          setMicBanner(
            `MICROFONE DO TELEMÓVEL ACTIVO (${duration}s autorizados)`,
          );
          appendLog(`A gravar áudio (${duration}s) neste telemóvel...`);
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mimeType = pickSupportedAudioMimeType();
          const recorder = new MediaRecorder(stream, { mimeType });
          const chunks: BlobPart[] = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunks.push(ev.data);
          };

          const blob = await new Promise<Blob>((resolve) => {
            recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
            recorder.start();
            setTimeout(() => {
              if (recorder.state !== 'inactive') recorder.stop();
            }, duration * 1000);
          });
          stopMediaStream(stream);
          stream = null;

          const dataUrl = await blobToDataUrl(blob);
          await mobiguardApi.agentUploadAudioCapture(token, {
            ...(sessionId ? { sessionId } : {}),
            mimeType: mimeType.split(';')[0] || 'audio/webm',
            durationSeconds: duration,
            dataUrl,
            indicatorDisplayed: true,
            capturedAt: new Date().toISOString(),
            notes: `Gravação remota (${duration}s) executada no telemóvel`,
          });
          await mobiguardApi.agentAckCommand(token, cmd.id, {
            status: RemoteCommandStatus.EXECUTED,
          });
          appendLog(`Áudio (${duration}s) enviado para a Consola Central.`);
        } catch (err) {
          stopMediaStream(stream);
          const reason =
            err instanceof Error
              ? err.message
              : 'Microfone recusado no telemóvel';
          await mobiguardApi.agentAckCommand(token, cmd.id, {
            status: RemoteCommandStatus.REJECTED,
            failureReason: reason.slice(0, 240),
          });
          appendLog(`Falha no microfone: ${reason}`);
        } finally {
          setMicBanner(null);
        }
        return;
      }

      if (cmd.commandType === RemoteCommandType.AUDIBLE_ALARM) {
        const secs =
          typeof payload.alarmDurationSeconds === 'number'
            ? payload.alarmDurationSeconds
            : 30;
        try {
          alarmStopRef.current?.stop();
          alarmStopRef.current = startAudibleAlarmSynthesizer(secs, () => {
            setAlarmPlaying(false);
            alarmStopRef.current = null;
          });
          setAlarmPlaying(true);
          await mobiguardApi.agentAckCommand(token, cmd.id, {
            status: RemoteCommandStatus.EXECUTED,
          });
          appendLog(`Alarme sonoro acionado neste telemóvel (${secs}s).`);
        } catch (err) {
          const reason =
            err instanceof Error ? err.message : 'Áudio bloqueado pelo navegador';
          await mobiguardApi.agentAckCommand(token, cmd.id, {
            status: RemoteCommandStatus.REJECTED,
            failureReason: reason,
          });
        }
        return;
      }

      if (
        cmd.commandType === RemoteCommandType.REMOTE_LOCK ||
        cmd.commandType === RemoteCommandType.LOCK_SCREEN_MESSAGE
      ) {
        const message =
          typeof payload.lockMessage === 'string' && payload.lockMessage.trim()
            ? payload.lockMessage
            : 'Este telemóvel foi bloqueado remotamente pelo proprietário via MobiGuard.';
        const contact =
          typeof payload.contactPhone === 'string'
            ? payload.contactPhone
            : undefined;
        setLockOverlay({ message, contactPhone: contact });
        await mobiguardApi.agentAckCommand(token, cmd.id, {
          status: RemoteCommandStatus.EXECUTED,
        });
        appendLog(
          `Bloqueio / Mensagem de ecrã ativada neste telemóvel (${cmd.commandType}).`,
        );
        return;
      }

      if (cmd.commandType === RemoteCommandType.DATA_PROTECTION) {
        await mobiguardApi.agentAckCommand(token, cmd.id, {
          status: RemoteCommandStatus.EXECUTED,
        });
        appendLog('Política de Proteção de Dados confirmada neste telemóvel.');
        return;
      }

      if (cmd.commandType === RemoteCommandType.REMOTE_WIPE) {
        await mobiguardApi.agentAckCommand(token, cmd.id, {
          status: RemoteCommandStatus.REJECTED,
          failureReason:
            'Browser PWA não executa factory reset; requer app Android nativo com Administrador de Dispositivo ou Android Enterprise.',
        });
        appendLog(
          'REMOTE_WIPE rejeitado no modo navegador (requer Administrador de Dispositivo Android nativo).',
        );
      }
    },
    [appendLog],
  );

  // Active phone runtime loop (polls remote commands + streams phone GPS)
  useEffect(() => {
    if (!agentActive || !identity?.deviceAccessToken) {
      gpsControlRef.current?.stop();
      gpsControlRef.current = null;
      setGpsActive(false);
      return;
    }

    let cancelled = false;
    const ensureToken = async (): Promise<string> => {
      if (identity.deviceAccessToken) return identity.deviceAccessToken;
      const refreshed = await authenticateWithStoredIdentity(identity);
      return refreshed.deviceAccessToken!;
    };

    if (selectedDevice?.trackingConsent) {
      setGpsActive(true);
      gpsControlRef.current = startLiveGpsBroadcast({
        onFix: async (payload) => {
          try {
            const tok = await ensureToken();
            await mobiguardApi.agentSubmitLocation(tok, payload);
            appendLog(
              `GPS do telemóvel enviado (${payload.latitude.toFixed(5)}, ${payload.longitude.toFixed(5)}).`,
            );
          } catch {
            // Re-auth on next cycle if expired
          }
        },
        onError: (err) => appendLog(`Aviso GPS telemóvel: ${err.message}`),
      });
    }

    const poll = async () => {
      if (cancelled) return;
      try {
        let tok = identity.deviceAccessToken!;
        let work;
        try {
          work = await mobiguardApi.agentPollWork(tok);
        } catch {
          const refreshed = await authenticateWithStoredIdentity(identity);
          tok = refreshed.deviceAccessToken!;
          work = await mobiguardApi.agentPollWork(tok);
        }

        if (cancelled) return;
        setAuthorizedSessions(work.authorizedSessions);
        setRecentCommands(work.pendingCommands);

        for (const cmd of work.pendingCommands) {
          if (processedCommandsRef.current.has(cmd.id)) continue;
          processedCommandsRef.current.add(cmd.id);
          void executeRemoteCommandOnPhone(tok, cmd);
        }
      } catch (err) {
        appendLog(
          `Falha ao consultar ordens do servidor: ${
            err instanceof Error ? err.message : 'erro de rede'
          }`,
        );
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 3000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      gpsControlRef.current?.stop();
      gpsControlRef.current = null;
      setGpsActive(false);
    };
  }, [
    agentActive,
    identity,
    selectedDevice?.trackingConsent,
    authenticateWithStoredIdentity,
    executeRemoteCommandOnPhone,
    appendLog,
  ]);

  const handleSyncPhoneSim = async (e: FormEvent) => {
    e.preventDefault();
    if (!identity) return;
    setError(null);
    setBusy(true);
    try {
      const authed = identity.deviceAccessToken
        ? identity
        : await authenticateWithStoredIdentity(identity);
      const res = await mobiguardApi.agentReportSimTelemetry(
        authed.deviceAccessToken!,
        {
          simSlotIndex: 0,
          carrierName: simCarrier,
          ...(simCountry.trim() ? { countryIso: simCountry.trim() } : {}),
          ...(simPresent ? { iccid: simIccid } : {}),
          simPresent,
        },
      );
      setSimIccid('');
      appendLog(
        res.simChanged
          ? `SIM alterada neste telemóvel: ${res.profile.carrierName} (${res.profile.iccidMasked}).`
          : `Telemetria SIM enviada deste telemóvel: ${res.profile.iccidMasked}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao enviar telemetria SIM.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', padding: 16 }}>
      {lockOverlay && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: '#0f172a',
            color: '#ffffff',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
          }}
        >
          <Lock size={44} color="#ef4444" style={{ marginBottom: 14 }} />
          <h2 style={{ margin: '0 0 10px' }}>TELEMÓVEL PROTEGIDO — MOBIGUARD</h2>
          <p style={{ maxWidth: 460, fontSize: 16, marginBottom: 14 }}>
            {lockOverlay.message}
          </p>
          {lockOverlay.contactPhone && (
            <p style={{ fontSize: 15, color: '#93c5fd', marginBottom: 18 }}>
              Contacto de recuperação: <strong>{lockOverlay.contactPhone}</strong>
            </p>
          )}
          <button
            type="button"
            className="mg-btn mg-btn-secondary"
            onClick={() => setLockOverlay(null)}
          >
            Desbloquear Ecrã do Proprietário
          </button>
        </div>
      )}

      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">
            Agente MobiGuard — Telemóvel Monitorado
          </h1>
          <p className="mg-page-subtitle">
            Execute este modo apenas no smartphone que pretende proteger e acompanhar remotamente
          </p>
        </div>
        <button
          type="button"
          className="mg-btn mg-btn-secondary"
          onClick={onExitAgentMode}
        >
          Voltar à Consola Central
        </button>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      {(cameraBanner || micBanner || alarmPlaying) && (
        <div className="mg-alert mg-alert-error">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {cameraBanner && (
              <span className="mg-badge mg-badge-red">
                <Camera size={13} /> {cameraBanner}
              </span>
            )}
            {micBanner && (
              <span className="mg-badge mg-badge-red">
                <Mic size={13} /> {micBanner}
              </span>
            )}
            {alarmPlaying && (
              <button
                type="button"
                className="mg-btn mg-btn-secondary"
                onClick={() => {
                  alarmStopRef.current?.stop();
                  setAlarmPlaying(false);
                }}
              >
                <Volume2 size={14} /> Silenciar Sirene Neste Telemóvel
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mg-panel">
        <h2 className="mg-panel-title">1. Vincular Este Telemóvel</h2>
        <div className="mg-form-grid">
          <div className="mg-field">
            <label className="mg-label">Dispositivo associado</label>
            <select
              className="mg-select"
              value={deviceId}
              onChange={(e) => {
                setAgentActive(false);
                setDeviceId(e.target.value);
              }}
            >
              {devices.length === 0 ? (
                <option value="">Sem dispositivos registados</option>
              ) : (
                devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deviceCode} — {d.brand} {d.model}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="mg-field">
            <label className="mg-label">Estado de identidade neste telemóvel</label>
            <div style={{ paddingTop: 8 }}>
              {identity?.deviceAccessToken ? (
                <StatusBadge status="ENROLLED" />
              ) : (
                <span className="mg-badge mg-badge-amber">
                  Ainda não vinculado neste dispositivo
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="mg-toolbar">
          <button
            type="button"
            className="mg-btn mg-btn-secondary"
            disabled={!selectedDevice || busy}
            onClick={() => void handleEnrollPhone()}
          >
            <Smartphone size={14} />
            {identity ? 'Renovar Chave ECDSA Neste Telemóvel' : 'Vincular Este Telemóvel'}
          </button>

          {identity && !agentActive && (
            <button
              type="button"
              className="mg-btn mg-btn-primary"
              onClick={() => setAgentActive(true)}
            >
              <Shield size={14} />
              Ativar Agente Remoto Neste Telemóvel
            </button>
          )}
          {agentActive && (
            <button
              type="button"
              className="mg-btn mg-btn-danger"
              onClick={() => setAgentActive(false)}
            >
              Desativar Agente Neste Telemóvel
            </button>
          )}
        </div>
      </div>

      {agentActive && (
        <div className="mg-panel">
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between', marginBottom: 10 }}
          >
            <h2 className="mg-panel-title" style={{ margin: 0 }}>
              2. Estado ao Vivo Neste Telemóvel
            </h2>
            <div className="mg-toolbar">
              <span
                className={`mg-badge ${gpsActive ? 'mg-badge-green' : 'mg-badge-neutral'}`}
              >
                <Radio size={12} /> {gpsActive ? 'GPS Activo' : 'GPS Inactivo'}
              </span>
              <span className="mg-badge mg-badge-blue">
                Sessões autorizadas: {authorizedSessions.length}
              </span>
              <span className="mg-badge mg-badge-neutral">
                Ordens em fila: {recentCommands.length}
              </span>
            </div>
          </div>
          <p className="mg-hint" style={{ marginBottom: 12 }}>
            Mantenha este ecrã aberto no telemóvel monitorado (ou utilize a app Android nativa com Serviço em 1.º Plano) para receber comandos de GPS, câmara, microfone, alarme e bloqueio a partir da Consola Central.
          </p>

          <form onSubmit={(e) => void handleSyncPhoneSim(e)}>
            <div className="mg-form-grid">
              <div className="mg-field">
                <label className="mg-label">Operadora SIM deste telemóvel</label>
                <input
                  className="mg-input"
                  value={simCarrier}
                  onChange={(e) => setSimCarrier(e.target.value)}
                  required
                />
              </div>
              <div className="mg-field">
                <label className="mg-label">País</label>
                <input
                  className="mg-input"
                  value={simCountry}
                  onChange={(e) => setSimCountry(e.target.value)}
                />
              </div>
              <div className="mg-field">
                <label className="mg-label">SIM presente?</label>
                <select
                  className="mg-select"
                  value={simPresent ? 'YES' : 'NO'}
                  onChange={(e) => setSimPresent(e.target.value === 'YES')}
                >
                  <option value="YES">Sim</option>
                  <option value="NO">Removido</option>
                </select>
              </div>
              {simPresent && (
                <div className="mg-field">
                  <label className="mg-label">ICCID deste telemóvel</label>
                  <input
                    className="mg-input"
                    value={simIccid}
                    onChange={(e) => setSimIccid(e.target.value)}
                    placeholder="89258..."
                    minLength={8}
                    required
                  />
                </div>
              )}
            </div>
            <button type="submit" className="mg-btn mg-btn-secondary" disabled={busy}>
              Reportar Estado SIM Deste Telemóvel
            </button>
          </form>
        </div>
      )}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Registo Local do Agente no Telemóvel</h2>
        {logs.length === 0 ? (
          <p style={{ color: '#475569', fontSize: 13 }}>
            Nenhuma operação executada ainda nesta sessão do agente.
          </p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#334155' }}>
            {logs.map((entry, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>
                {entry}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

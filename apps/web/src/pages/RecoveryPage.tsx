import { FormEvent, useCallback, useEffect, useState } from 'react';
import { RecoveryCaseStatus } from '@mobiguard/shared-types';
import { StatusBadge } from '../components/StatusBadge';
import type { NavSection } from '../layouts/AppLayout';
import {
  DeviceRecord,
  mobiguardApi,
  RecoveryCaseRecord,
  RecoveryChronologicalReport,
} from '../services/mobiguard.api';
import {
  buildExternalMapLinks,
  PLATFORM_LOCATOR_SERVICES,
} from '../utils/location-services';

export function RecoveryPage({
  onSelectDevice,
  onNavigate,
}: {
  onSelectDevice?: (deviceId: string) => void;
  onNavigate?: (next: NavSection) => void;
} = {}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [cases, setCases] = useState<RecoveryCaseRecord[]>([]);
  const [report, setReport] = useState<RecoveryChronologicalReport | null>(
    null,
  );
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [description, setDescription] = useState('');
  const [lastKnownNote, setLastKnownNote] = useState('');
  const [policeRef, setPoliceRef] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [devRes, caseRes] = await Promise.all([
        mobiguardApi.listDevices(1, 50),
        mobiguardApi.listRecoveryCases(1, 50),
      ]);
      setDevices(devRes.items);
      setCases(caseRes.items);
      if (!selectedDeviceId && devRes.items.length > 0) {
        setSelectedDeviceId(devRes.items[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar ocorrências de recuperação.',
      );
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleReportTheft = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const created = await mobiguardApi.reportTheft({
        deviceId: selectedDeviceId,
        incidentAt: new Date().toISOString(),
        description,
        ...(lastKnownNote.trim() ? { lastKnownLocationNote: lastKnownNote.trim() } : {}),
        ...(policeRef.trim() ? { policeReportReference: policeRef.trim() } : {}),
      });
      setDescription('');
      setLastKnownNote('');
      setPoliceRef('');
      setInfo(
        `Ocorrência ${created.caseNumber} aberta. Equipamento marcado como STOLEN.`,
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao declarar roubo.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCloseCase = async (
    caseId: string,
    resolution: 'RECOVERED' | 'CLOSED_UNRECOVERED',
  ) => {
    setError(null);
    try {
      await mobiguardApi.closeRecoveryCase(caseId, { resolution });
      setInfo('Ocorrência encerrada.');
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao encerrar ocorrência.',
      );
    }
  };

  const handleViewReport = async (caseId: string) => {
    setError(null);
    try {
      const data = await mobiguardApi.getRecoveryReport(caseId);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar relatório.');
    }
  };

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Recovery Center</h1>
          <p className="mg-page-subtitle">
            Participação de roubo, acompanhamento autorizado e relatório cronológico
          </p>
        </div>
        {onNavigate && (
          <button
            type="button"
            className="mg-btn mg-btn-secondary"
            onClick={() => {
              if (selectedDeviceId) onSelectDevice?.(selectedDeviceId);
              onNavigate('monitoring');
            }}
          >
            Consola Avançada (Câmara, Áudio, SIM & Bloqueio)
          </button>
        )}
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Declarar equipamento roubado / perdido</h2>
        <form onSubmit={(e) => void handleReportTheft(e)}>
          <div className="mg-form-grid">
            <div className="mg-field">
              <label className="mg-label">Equipamento</label>
              <select
                className="mg-select"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                required
              >
                <option value="">Seleccione um dispositivo</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deviceCode} — {d.brand} {d.model}
                  </option>
                ))}
              </select>
            </div>
            <div className="mg-field">
              <label className="mg-label">Último local referido (opcional)</label>
              <input
                className="mg-input"
                value={lastKnownNote}
                onChange={(e) => setLastKnownNote(e.target.value)}
                placeholder="Ex.: Av. Julius Nyerere, Maputo"
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">Referência policial (opcional)</label>
              <input
                className="mg-input"
                value={policeRef}
                onChange={(e) => setPoliceRef(e.target.value)}
                placeholder="Ex.: PRM-2026-0012"
              />
            </div>
          </div>
          <div className="mg-field">
            <label className="mg-label">Descrição da ocorrência</label>
            <textarea
              className="mg-textarea"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              minLength={5}
            />
          </div>
          <button
            type="submit"
            className="mg-btn mg-btn-danger"
            disabled={busy || !selectedDeviceId}
          >
            {busy ? 'A registar...' : 'Declarar roubo'}
          </button>
        </form>
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">Processos de Recuperação ({cases.length})</h2>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Processo</th>
                <th>Dispositivo</th>
                <th>Estado Processo</th>
                <th>Estado Dispositivo</th>
                <th>Abertura</th>
                <th>Acções</th>
              </tr>
            </thead>
            <tbody>
              {cases.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: '#475569' }}>
                    Nenhuma ocorrência registada.
                  </td>
                </tr>
              ) : (
                cases.map((item) => {
                  const isOpen =
                    item.status === RecoveryCaseStatus.OPEN ||
                    item.status === RecoveryCaseStatus.IN_PROGRESS;
                  return (
                    <tr key={item.id}>
                      <td>
                        <code>{item.caseNumber}</code>
                      </td>
                      <td>
                        <code>{item.deviceCode ?? item.deviceId}</code>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        {item.deviceBusinessStatus && (
                          <StatusBadge status={item.deviceBusinessStatus} />
                        )}
                      </td>
                      <td>{new Date(item.openedAt).toLocaleString()}</td>
                      <td>
                        <div className="mg-row-actions">
                          <button
                            type="button"
                            className="mg-btn mg-btn-secondary"
                            onClick={() => void handleViewReport(item.id)}
                          >
                            Relatório
                          </button>
                          {onNavigate && (
                            <button
                              type="button"
                              className="mg-btn mg-btn-secondary"
                              onClick={() => {
                                onSelectDevice?.(item.deviceId);
                                onNavigate('monitoring');
                              }}
                            >
                              Monitorizar
                            </button>
                          )}
                          {isOpen && (
                            <>
                              <button
                                type="button"
                                className="mg-btn mg-btn-primary"
                                onClick={() =>
                                  void handleCloseCase(item.id, 'RECOVERED')
                                }
                              >
                                Marcar Recuperado
                              </button>
                              <button
                                type="button"
                                className="mg-btn mg-btn-secondary"
                                onClick={() =>
                                  void handleCloseCase(
                                    item.id,
                                    'CLOSED_UNRECOVERED',
                                  )
                                }
                              >
                                Encerrar
                              </button>
                            </>
                          )}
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

      {report && (
        <div className="mg-panel">
          <h2 className="mg-panel-title">
            Relatório Cronológico — {report.case.caseNumber}
          </h2>
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between', marginBottom: 10 }}
          >
            <div style={{ fontSize: 13 }}>
              <strong>Gerado em:</strong>{' '}
              {new Date(report.generatedAt).toLocaleString()} ·{' '}
              <strong>Equipamento:</strong> {report.device?.brand}{' '}
              {report.device?.model} ({report.device?.deviceCode})
            </div>
            <div className="mg-toolbar">
              <a
                href={PLATFORM_LOCATOR_SERVICES.googleFindDeviceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                Google Find Hub
              </a>
              <a
                href={PLATFORM_LOCATOR_SERVICES.appleFindMyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mg-btn mg-btn-secondary"
              >
                iCloud Buscar
              </a>
            </div>
          </div>
          <div className="mg-table-wrap">
            <table className="mg-table">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Tipo</th>
                  <th>Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {report.authorizedLocations.map((loc, idx) => {
                  const mapLinks = buildExternalMapLinks(
                    loc.latitude,
                    loc.longitude,
                    report.device?.deviceCode ?? 'MobiGuard',
                  );
                  return (
                    <tr key={`loc-${idx}`}>
                      <td>{new Date(loc.recordedAt).toLocaleString()}</td>
                      <td>LOCATION_FIX</td>
                      <td>
                        {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)} (±
                        {loc.accuracyMeters}m, {loc.connectionType}){' '}
                        <a
                          href={mapLinks.googleMapsPinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ marginLeft: 8 }}
                        >
                          Google Maps
                        </a>{' '}
                        ·{' '}
                        <a
                          href={mapLinks.appleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Apple Maps
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {report.eventsTimeline.map((evt, idx) => (
                  <tr key={`evt-${idx}`}>
                    <td>{new Date(evt.createdAt).toLocaleString()}</td>
                    <td>
                      <code>{evt.eventType}</code>
                    </td>
                    <td>
                      <code>{JSON.stringify(evt.payload ?? {})}</code>
                    </td>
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

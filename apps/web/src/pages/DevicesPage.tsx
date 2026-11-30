import { FormEvent, useCallback, useEffect, useState } from 'react';
import { DeviceBusinessStatus } from '@mobiguard/shared-types';
import { StatusBadge } from '../components/StatusBadge';
import { NavSection } from '../layouts/AppLayout';
import {
  DeviceEventRecord,
  DeviceRecord,
  mobiguardApi,
} from '../services/mobiguard.api';

export function DevicesPage({
  onSelectDevice,
  onNavigate,
}: {
  onSelectDevice: (deviceId: string) => void;
  onNavigate: (section: NavSection) => void;
}) {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [events, setEvents] = useState<DeviceEventRecord[]>([]);
  const [eventsDeviceCode, setEventsDeviceCode] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [nickname, setNickname] = useState('');
  const [osVersion, setOsVersion] = useState('Android 14');
  const [imei, setImei] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [trackingConsent, setTrackingConsent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDevices = useCallback(async () => {
    try {
      const res = await mobiguardApi.listDevices(1, 50);
      setDevices(res.items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao listar dispositivos.',
      );
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      const created = await mobiguardApi.registerDevice({
        brand,
        model,
        ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
        ...(osVersion.trim() ? { osVersion: osVersion.trim() } : {}),
        trackingConsent,
        ...(imei.trim() ? { imei: imei.trim() } : {}),
        ...(serialNumber.trim() ? { serialNumber: serialNumber.trim() } : {}),
      });
      setBrand('');
      setModel('');
      setNickname('');
      setImei('');
      setSerialNumber('');
      setInfo(`Dispositivo ${created.deviceCode} registado com sucesso.`);
      await loadDevices();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao registar dispositivo.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProtection = async (device: DeviceRecord) => {
    setError(null);
    try {
      const enable =
        device.businessStatus !== DeviceBusinessStatus.PROTECTION_ENABLED;
      await mobiguardApi.updateDevice(device.id, {
        protectionEnabled: enable,
      });
      await loadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao actualizar protecção.');
    }
  };

  const handleUnlink = async (device: DeviceRecord) => {
    setError(null);
    try {
      await mobiguardApi.unlinkDevice(device.id);
      setInfo(`Dispositivo ${device.deviceCode} desassociado.`);
      await loadDevices();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao desassociar dispositivo.',
      );
    }
  };

  const handleViewEvents = async (device: DeviceRecord) => {
    setError(null);
    try {
      const res = await mobiguardApi.listDeviceEvents(device.id, 1, 20);
      setEvents(res.items);
      setEventsDeviceCode(device.deviceCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar eventos.');
    }
  };

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Dispositivos</h1>
          <p className="mg-page-subtitle">
            Registo, identidade criptográfica, estado de negócio e conectividade
          </p>
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Registar novo equipamento</h2>
        <form onSubmit={(e) => void handleRegister(e)}>
          <div className="mg-form-grid">
            <div className="mg-field">
              <label className="mg-label">Marca</label>
              <input
                className="mg-input"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
                placeholder="Samsung"
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">Modelo</label>
              <input
                className="mg-input"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
                placeholder="Galaxy A55"
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">Nome amigável (opcional)</label>
              <input
                className="mg-input"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Telemóvel pessoal"
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">Versão Android</label>
              <input
                className="mg-input"
                value={osVersion}
                onChange={(e) => setOsVersion(e.target.value)}
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">IMEI (opcional — protegido)</label>
              <input
                className="mg-input"
                value={imei}
                onChange={(e) => setImei(e.target.value)}
                placeholder="Opcional em Android 10+"
              />
            </div>
            <div className="mg-field">
              <label className="mg-label">Número de série (opcional)</label>
              <input
                className="mg-input"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
              />
            </div>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 6,
              marginBottom: 12,
              fontSize: 13,
            }}
          >
            <input
              type="checkbox"
              checked={trackingConsent}
              onChange={(e) => setTrackingConsent(e.target.checked)}
            />
            Autorizo de forma transparente a recolha e envio de localização GPS
            deste equipamento para a minha conta MobiGuard.
          </label>

          <button type="submit" className="mg-btn mg-btn-primary" disabled={busy}>
            {busy ? 'A registar...' : 'Registar equipamento'}
          </button>
        </form>
      </div>

      <div className="mg-panel">
        <h2 className="mg-panel-title">Equipamentos ({devices.length})</h2>
        <div className="mg-table-wrap">
          <table className="mg-table">
            <thead>
              <tr>
                <th>Device ID</th>
                <th>Equipamento</th>
                <th>Identificadores</th>
                <th>Chave</th>
                <th>Conectividade</th>
                <th>Estado</th>
                <th>Acções</th>
              </tr>
            </thead>
            <tbody>
              {devices.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: '#475569' }}>
                    Nenhum equipamento registado.
                  </td>
                </tr>
              ) : (
                devices.map((device) => (
                  <tr key={device.id}>
                    <td>
                      <code>{device.deviceCode}</code>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {device.brand} {device.model}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        {device.platform} · {device.osVersion ?? 'N/D'} ·{' '}
                        {device.enrollmentType}
                      </div>
                    </td>
                    <td>
                      {device.identifiers.length === 0
                        ? 'Sem IMEI/Serial'
                        : device.identifiers.map((id) => (
                            <div key={id.identifierType}>
                              {id.identifierType}: <code>{id.maskedValue}</code>
                            </div>
                          ))}
                    </td>
                    <td>
                      {device.activeKey ? (
                        <span className="mg-badge mg-badge-green">
                          v{device.activeKey.keyVersion} ({device.activeKey.algorithm})
                        </span>
                      ) : (
                        <span className="mg-badge mg-badge-amber">
                          Sem chave Android
                        </span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={device.connectivityStatus} />
                    </td>
                    <td>
                      <StatusBadge status={device.businessStatus} />
                    </td>
                    <td>
                      <div className="mg-row-actions">
                        <button
                          type="button"
                          className="mg-btn mg-btn-secondary"
                          onClick={() => {
                            onSelectDevice(device.id);
                            onNavigate('tracking');
                          }}
                        >
                          Mapa
                        </button>
                        {(device.businessStatus === DeviceBusinessStatus.ACTIVE ||
                          device.businessStatus ===
                            DeviceBusinessStatus.PROTECTION_ENABLED) && (
                          <button
                            type="button"
                            className="mg-btn mg-btn-secondary"
                            onClick={() => void handleToggleProtection(device)}
                          >
                            {device.businessStatus ===
                            DeviceBusinessStatus.PROTECTION_ENABLED
                              ? 'Modo Normal'
                              : 'Modo Protecção'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="mg-btn mg-btn-secondary"
                          onClick={() => void handleViewEvents(device)}
                        >
                          Eventos
                        </button>
                        <button
                          type="button"
                          className="mg-btn mg-btn-danger"
                          onClick={() => void handleUnlink(device)}
                        >
                          Desassociar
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

      {eventsDeviceCode && (
        <div className="mg-panel">
          <h2 className="mg-panel-title">
            Eventos do equipamento {eventsDeviceCode}
          </h2>
          <div className="mg-table-wrap">
            <table className="mg-table">
              <thead>
                <tr>
                  <th>Data/Hora</th>
                  <th>Evento</th>
                  <th>Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {events.map((evt) => (
                  <tr key={evt.id}>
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

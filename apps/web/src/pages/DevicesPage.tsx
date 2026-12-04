import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEVICE_CATALOG,
  DeviceBusinessStatus,
  DevicePlatform,
  findCatalogModel,
  getCatalogBrands,
  getCatalogModels,
  getHardwareIdentifierSpec,
  getOsVersionsForSelection,
  getPlatformServiceSummary,
  HardwareIdentifierSpec,
  ImeiValidationResult,
  NetworkGeneration,
  SerialValidationResult,
  validateRealImei,
  validateRealSerialNumber,
} from '@mobiguard/shared-types';
import { StatusBadge } from '../components/StatusBadge';
import { NavSection } from '../layouts/AppLayout';
import {
  DeviceEventRecord,
  DeviceRecord,
  mobiguardApi,
} from '../services/mobiguard.api';
import {
  captureCurrentBrowserLocation,
  PLATFORM_LOCATOR_SERVICES,
} from '../utils/location-services';

const CUSTOM_OPTION = '__CUSTOM__';

interface QuickSearchMatch {
  platform: DevicePlatform;
  brand: string;
  model: string;
  network: NetworkGeneration;
  year: number;
  defaultOs: string;
}

function HardwareIdentifierFields({
  imei,
  onImeiChange,
  serialNumber,
  onSerialChange,
  spec,
  imeiCheck,
  serialCheck,
}: {
  imei: string;
  onImeiChange: (value: string) => void;
  serialNumber: string;
  onSerialChange: (value: string) => void;
  spec: HardwareIdentifierSpec;
  imeiCheck: ImeiValidationResult;
  serialCheck: SerialValidationResult;
}) {
  return (
    <>
      <div className="mg-field">
        <label className="mg-label">
          IMEI original (15 dígitos · {spec.brandLabel})
        </label>
        <input
          className="mg-input"
          inputMode="numeric"
          maxLength={19}
          value={imei}
          onChange={(e) => onImeiChange(e.target.value)}
          placeholder={spec.imeiPlaceholder}
        />
        <div
          className="mg-hint"
          style={{
            color: imeiCheck.isEmpty
              ? '#475569'
              : imeiCheck.valid
                ? '#15803d'
                : '#b91c1c',
          }}
        >
          {imeiCheck.isEmpty
            ? spec.imeiPrefixHint
            : imeiCheck.valid
              ? `IMEI real válido (15/15 dígitos · TAC ${imeiCheck.tac} · Luhn OK)`
              : imeiCheck.error}
        </div>
      </div>

      <div className="mg-field">
        <label className="mg-label">
          Número de série / S/N original ({spec.brandLabel})
        </label>
        <input
          className="mg-input"
          maxLength={40}
          value={serialNumber}
          onChange={(e) => onSerialChange(e.target.value.toUpperCase())}
          placeholder={spec.serialPlaceholder}
        />
        <div
          className="mg-hint"
          style={{
            color: serialCheck.isEmpty
              ? '#475569'
              : serialCheck.valid
                ? serialCheck.matchesBrandPattern
                  ? '#15803d'
                  : '#b45309'
                : '#b91c1c',
          }}
        >
          {serialCheck.isEmpty
            ? spec.serialLengthLabel
            : serialCheck.valid
              ? serialCheck.brandNote
              : serialCheck.error}
        </div>
      </div>
    </>
  );
}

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

  const [platform, setPlatform] = useState<DevicePlatform>(
    DevicePlatform.ANDROID,
  );
  const [networkFilter, setNetworkFilter] = useState<'ALL' | NetworkGeneration>(
    'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedBrand, setSelectedBrand] = useState('Redmi');
  const [customBrand, setCustomBrand] = useState('');
  const [selectedModel, setSelectedModel] = useState('Redmi Note 14 Pro+ 5G');
  const [customModel, setCustomModel] = useState('');
  const [customNetwork, setCustomNetwork] = useState<'4G' | '5G'>('5G');

  const [selectedOs, setSelectedOs] = useState('Android 14');
  const [customOs, setCustomOs] = useState('');

  const [nickname, setNickname] = useState('');
  const [imei, setImei] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [trackingConsent, setTrackingConsent] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locatingDeviceId, setLocatingDeviceId] = useState<string | null>(null);

  const [editingDevice, setEditingDevice] = useState<DeviceRecord | null>(null);
  const [editImei, setEditImei] = useState('');
  const [editSerial, setEditSerial] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const availableBrands = useMemo(() => getCatalogBrands(platform), [platform]);

  const effectiveBrand =
    selectedBrand === CUSTOM_OPTION ? customBrand.trim() : selectedBrand;

  const availableModels = useMemo(() => {
    if (selectedBrand === CUSTOM_OPTION) {
      return [];
    }
    return getCatalogModels(platform, selectedBrand, networkFilter);
  }, [platform, selectedBrand, networkFilter]);

  const effectiveModel =
    selectedBrand === CUSTOM_OPTION || selectedModel === CUSTOM_OPTION
      ? customModel.trim()
      : selectedModel;

  const catalogMatch = useMemo(() => {
    if (!effectiveBrand || !effectiveModel) {
      return null;
    }
    return findCatalogModel(platform, effectiveBrand, effectiveModel);
  }, [platform, effectiveBrand, effectiveModel]);

  const osSelection = useMemo(
    () => getOsVersionsForSelection(platform, effectiveBrand, effectiveModel),
    [platform, effectiveBrand, effectiveModel],
  );

  const effectiveOsVersion =
    selectedOs === CUSTOM_OPTION ? customOs.trim() : selectedOs;

  const effectiveNetwork = catalogMatch?.network ?? customNetwork;

  const quickSearchMatches = useMemo<QuickSearchMatch[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }

    const matches: QuickSearchMatch[] = [];
    for (const brandEntry of DEVICE_CATALOG) {
      if (brandEntry.platform !== platform) {
        continue;
      }
      for (const item of brandEntry.models) {
        if (networkFilter !== 'ALL' && item.network !== networkFilter) {
          continue;
        }
        const haystack = `${brandEntry.brand} ${item.name} ${item.network}`.toLowerCase();
        if (haystack.includes(q)) {
          matches.push({
            platform: brandEntry.platform,
            brand: brandEntry.brand,
            model: item.name,
            network: item.network,
            year: item.year,
            defaultOs: item.defaultOs,
          });
        }
        if (matches.length >= 8) {
          return matches;
        }
      }
    }
    return matches;
  }, [searchQuery, platform, networkFilter]);

  const platformSummary = useMemo(
    () => getPlatformServiceSummary(platform),
    [platform],
  );

  const hardwareSpec = useMemo(
    () => getHardwareIdentifierSpec(platform, effectiveBrand),
    [platform, effectiveBrand],
  );

  const imeiCheck = useMemo(() => validateRealImei(imei), [imei]);
  const serialCheck = useMemo(
    () => validateRealSerialNumber(serialNumber, platform, effectiveBrand),
    [serialNumber, platform, effectiveBrand],
  );

  const editSpec = useMemo(
    () =>
      editingDevice
        ? getHardwareIdentifierSpec(editingDevice.platform, editingDevice.brand)
        : null,
    [editingDevice],
  );
  const editImeiCheck = useMemo(() => validateRealImei(editImei), [editImei]);
  const editSerialCheck = useMemo(
    () =>
      validateRealSerialNumber(
        editSerial,
        editingDevice?.platform ?? DevicePlatform.ANDROID,
        editingDevice?.brand ?? '',
      ),
    [editSerial, editingDevice],
  );

  const applyPlatformChange = (nextPlatform: DevicePlatform) => {
    setPlatform(nextPlatform);
    setSearchQuery('');
    const brands = getCatalogBrands(nextPlatform);
    const defaultBrand =
      nextPlatform === DevicePlatform.ANDROID && brands.includes('Redmi')
        ? 'Redmi'
        : brands[0] ?? CUSTOM_OPTION;
    setSelectedBrand(defaultBrand);

    if (defaultBrand !== CUSTOM_OPTION) {
      const models = getCatalogModels(nextPlatform, defaultBrand, networkFilter);
      const firstModel = models[0] ?? getCatalogModels(nextPlatform, defaultBrand)[0];
      if (firstModel) {
        setSelectedModel(firstModel.name);
        setSelectedOs(firstModel.defaultOs);
        setCustomNetwork(firstModel.network);
      } else {
        setSelectedModel(CUSTOM_OPTION);
        const fallbackOs = getOsVersionsForSelection(nextPlatform, defaultBrand, '');
        setSelectedOs(fallbackOs.defaultOs);
      }
    } else {
      setSelectedModel(CUSTOM_OPTION);
    }
  };

  const applyBrandChange = (nextBrand: string) => {
    setSelectedBrand(nextBrand);
    if (nextBrand === CUSTOM_OPTION) {
      setSelectedModel(CUSTOM_OPTION);
      const osDefaults = getOsVersionsForSelection(platform, '', '');
      setSelectedOs(osDefaults.defaultOs);
      return;
    }

    const models = getCatalogModels(platform, nextBrand, networkFilter);
    const fallbackModels =
      models.length > 0 ? models : getCatalogModels(platform, nextBrand, 'ALL');
    if (models.length === 0 && networkFilter !== 'ALL') {
      setNetworkFilter('ALL');
    }

    const first = fallbackModels[0];
    if (first) {
      setSelectedModel(first.name);
      setSelectedOs(first.defaultOs);
      setCustomNetwork(first.network);
    } else {
      setSelectedModel(CUSTOM_OPTION);
    }
  };

  const applyModelChange = (nextModel: string) => {
    setSelectedModel(nextModel);
    if (nextModel === CUSTOM_OPTION) {
      const osDefaults = getOsVersionsForSelection(platform, effectiveBrand, '');
      setSelectedOs(osDefaults.defaultOs);
      return;
    }

    const found = findCatalogModel(platform, effectiveBrand, nextModel);
    if (found) {
      setSelectedOs(found.defaultOs);
      setCustomNetwork(found.network);
    }
  };

  const applyNetworkFilterChange = (nextFilter: 'ALL' | NetworkGeneration) => {
    setNetworkFilter(nextFilter);
    if (selectedBrand === CUSTOM_OPTION) {
      return;
    }
    const models = getCatalogModels(platform, selectedBrand, nextFilter);
    if (models.length > 0 && !models.some((m) => m.name === selectedModel)) {
      setSelectedModel(models[0].name);
      setSelectedOs(models[0].defaultOs);
      setCustomNetwork(models[0].network);
    } else if (models.length === 0) {
      setSelectedModel(CUSTOM_OPTION);
    }
  };

  const handleQuickPick = (match: QuickSearchMatch) => {
    setPlatform(match.platform);
    setSelectedBrand(match.brand);
    setSelectedModel(match.model);
    setSelectedOs(match.defaultOs);
    setCustomNetwork(match.network);
    setSearchQuery('');
  };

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

    if (!effectiveBrand || !effectiveModel) {
      setError('Seleccione ou introduza a marca e o modelo do equipamento.');
      return;
    }
    if (!imeiCheck.valid) {
      setError(imeiCheck.error ?? 'IMEI inválido.');
      return;
    }
    if (!serialCheck.valid) {
      setError(serialCheck.error ?? 'Número de série inválido.');
      return;
    }

    setBusy(true);
    try {
      const created = await mobiguardApi.registerDevice({
        platform,
        brand: effectiveBrand,
        model: effectiveModel,
        networkGeneration: effectiveNetwork,
        ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
        ...(effectiveOsVersion ? { osVersion: effectiveOsVersion } : {}),
        trackingConsent,
        ...(imeiCheck.normalized ? { imei: imeiCheck.normalized } : {}),
        ...(serialCheck.normalized
          ? { serialNumber: serialCheck.normalized }
          : {}),
      });
      setNickname('');
      setImei('');
      setSerialNumber('');
      setInfo(
        `Equipamento ${created.deviceCode} (${created.brand} ${created.model} · ${created.platform} ${created.networkGeneration ?? effectiveNetwork}) registado com sucesso.`,
      );
      await loadDevices();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao registar dispositivo.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleQuickLocate = async (device: DeviceRecord) => {
    setError(null);
    setInfo(null);
    if (!device.trackingConsent) {
      setError(
        'Este equipamento requer consentimento explícito de localização antes de enviar coordenadas.',
      );
      return;
    }

    setLocatingDeviceId(device.id);
    try {
      const gpsPayload = await captureCurrentBrowserLocation();
      const saved = await mobiguardApi.checkInDeviceLocation(device.id, gpsPayload);
      setInfo(
        `Localização GPS real registada para ${device.deviceCode}: ${saved.latitude.toFixed(5)}, ${saved.longitude.toFixed(5)} (±${saved.accuracyMeters} m · ${saved.provider}).`,
      );
      await loadDevices();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao obter localização GPS.',
      );
    } finally {
      setLocatingDeviceId(null);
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
      setError(
        err instanceof Error ? err.message : 'Erro ao actualizar protecção.',
      );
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

  const handleSaveIdentifiers = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingDevice) {
      return;
    }
    setError(null);
    setInfo(null);

    if (!editImeiCheck.valid) {
      setError(editImeiCheck.error ?? 'IMEI inválido.');
      return;
    }
    if (!editSerialCheck.valid) {
      setError(editSerialCheck.error ?? 'Número de série inválido.');
      return;
    }
    if (!editImeiCheck.normalized && !editSerialCheck.normalized) {
      setError(
        'Introduza um IMEI real (15 dígitos) ou um Número de Série original para guardar.',
      );
      return;
    }

    setEditBusy(true);
    try {
      await mobiguardApi.updateDevice(editingDevice.id, {
        ...(editImeiCheck.normalized ? { imei: editImeiCheck.normalized } : {}),
        ...(editSerialCheck.normalized
          ? { serialNumber: editSerialCheck.normalized }
          : {}),
      });
      setInfo(
        `Identificadores originais actualizados para ${editingDevice.deviceCode}.`,
      );
      setEditingDevice(null);
      setEditImei('');
      setEditSerial('');
      await loadDevices();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao guardar identificadores do dispositivo.',
      );
    } finally {
      setEditBusy(false);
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

  const osLabel =
    platform === DevicePlatform.IOS ? 'Versão iOS / iPadOS' : 'Versão Android';

  return (
    <div>
      <div className="mg-page-header">
        <div>
          <h1 className="mg-page-title">Dispositivos</h1>
          <p className="mg-page-subtitle">
            Registo 4G/5G multi-marca (Android &amp; iOS), serviços Google
            Maps / Find My e identidade criptográfica
          </p>
        </div>
        <div className="mg-toolbar">
          <a
            href={PLATFORM_LOCATOR_SERVICES.googleFindDeviceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mg-btn mg-btn-secondary"
          >
            Google Encontrar Dispositivo
          </a>
          <a
            href={PLATFORM_LOCATOR_SERVICES.appleFindMyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mg-btn mg-btn-secondary"
          >
            iCloud Buscar (iOS)
          </a>
        </div>
      </div>

      {error && <div className="mg-alert mg-alert-error">{error}</div>}
      {info && <div className="mg-alert mg-alert-success">{info}</div>}

      <div className="mg-panel">
        <h2 className="mg-panel-title">Registar novo equipamento</h2>
        <form onSubmit={(e) => void handleRegister(e)}>
          <div className="mg-field" style={{ marginBottom: 14 }}>
            <label className="mg-label">
              1. Plataforma a monitorizar (Android ou iOS)
            </label>
            <div className="mg-seg-group">
              <button
                type="button"
                className={`mg-seg-btn ${platform === DevicePlatform.ANDROID ? 'active' : ''}`}
                onClick={() => applyPlatformChange(DevicePlatform.ANDROID)}
              >
                Android (4G / 5G · Google)
              </button>
              <button
                type="button"
                className={`mg-seg-btn ${platform === DevicePlatform.IOS ? 'active' : ''}`}
                onClick={() => applyPlatformChange(DevicePlatform.IOS)}
              >
                iOS (Apple iPhone / iPad 4G / 5G)
              </button>
            </div>
            <div className="mg-hint">{platformSummary.locationProviderLabel}</div>
          </div>

          <div className="mg-form-grid" style={{ marginBottom: 6 }}>
            <div className="mg-field">
              <label className="mg-label">Geração de rede</label>
              <select
                className="mg-select"
                value={networkFilter}
                onChange={(e) =>
                  applyNetworkFilterChange(
                    e.target.value as 'ALL' | NetworkGeneration,
                  )
                }
              >
                <option value="ALL">Todas as gerações (4G LTE e 5G)</option>
                <option value="5G">Apenas 5G</option>
                <option value="4G">Apenas 4G LTE</option>
              </select>
            </div>

            <div className="mg-field">
              <label className="mg-label">Pesquisar marca ou modelo</label>
              <input
                className="mg-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  platform === DevicePlatform.IOS
                    ? 'Ex.: iPhone 15, iPhone 11, SE...'
                    : 'Ex.: Redmi Note 13, Galaxy A55, Tecno...'
                }
              />
            </div>
          </div>

          {quickSearchMatches.length > 0 && (
            <div
              style={{
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
                marginBottom: 12,
              }}
            >
              {quickSearchMatches.map((match) => (
                <button
                  key={`${match.brand}-${match.model}`}
                  type="button"
                  className="mg-btn mg-btn-secondary"
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => handleQuickPick(match)}
                >
                  {match.brand} · {match.model} ({match.network})
                </button>
              ))}
            </div>
          )}

          <div className="mg-form-grid">
            <div className="mg-field">
              <label className="mg-label">Marca</label>
              <select
                className="mg-select"
                value={selectedBrand}
                onChange={(e) => applyBrandChange(e.target.value)}
              >
                {availableBrands.map((brandName) => (
                  <option key={brandName} value={brandName}>
                    {brandName}
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>+ Outra marca (manual)</option>
              </select>
              {selectedBrand === CUSTOM_OPTION && (
                <input
                  className="mg-input"
                  style={{ marginTop: 6 }}
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="Nome da marca"
                  required
                />
              )}
            </div>

            <div className="mg-field">
              <label className="mg-label">
                Modelo ({availableModels.length} modelos {platform === DevicePlatform.IOS ? 'iOS' : 'Android'})
              </label>
              <select
                className="mg-select"
                value={selectedModel}
                onChange={(e) => applyModelChange(e.target.value)}
              >
                {availableModels.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} · {item.network} ({item.year})
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>
                  + Outro modelo desta marca (manual)
                </option>
              </select>
              {(selectedBrand === CUSTOM_OPTION ||
                selectedModel === CUSTOM_OPTION) && (
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <input
                    className="mg-input"
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder="Modelo exacto (ex.: Redmi Note 13R)"
                    required
                  />
                  <select
                    className="mg-select"
                    style={{ width: 92, flexShrink: 0 }}
                    value={customNetwork}
                    onChange={(e) =>
                      setCustomNetwork(e.target.value as '4G' | '5G')
                    }
                  >
                    <option value="5G">5G</option>
                    <option value="4G">4G</option>
                  </select>
                </div>
              )}
            </div>

            <div className="mg-field">
              <label className="mg-label">{osLabel}</label>
              <select
                className="mg-select"
                value={selectedOs}
                onChange={(e) => setSelectedOs(e.target.value)}
              >
                {osSelection.versions.map((ver) => (
                  <option key={ver} value={ver}>
                    {ver}
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>+ Outra versão</option>
              </select>
              {selectedOs === CUSTOM_OPTION && (
                <input
                  className="mg-input"
                  style={{ marginTop: 6 }}
                  value={customOs}
                  onChange={(e) => setCustomOs(e.target.value)}
                  placeholder={
                    platform === DevicePlatform.IOS ? 'iOS 18.x' : 'Android 15'
                  }
                  required
                />
              )}
            </div>

            <div className="mg-field">
              <label className="mg-label">Nome amigável (opcional)</label>
              <input
                className="mg-input"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Telemóvel pessoal ou frota"
              />
            </div>

            <HardwareIdentifierFields
              imei={imei}
              onImeiChange={setImei}
              serialNumber={serialNumber}
              onSerialChange={setSerialNumber}
              spec={hardwareSpec}
              imeiCheck={imeiCheck}
              serialCheck={serialCheck}
            />
          </div>

          <div className="mg-alert mg-alert-info" style={{ marginTop: 4 }}>
            <strong>Perfil seleccionado:</strong> {platformSummary.label} ·{' '}
            {effectiveBrand || 'Marca'} {effectiveModel || 'Modelo'} ·{' '}
            <strong>Rede {effectiveNetwork}</strong> · {effectiveOsVersion || 'SO'}
            <br />
            <span style={{ fontSize: 12 }}>
              <strong>Como ler os dígitos originais:</strong>{' '}
              {hardwareSpec.lookupInstructions}
            </span>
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
                <th>Credencial / Serviço</th>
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
                        {device.nickname ? ` (${device.nickname})` : ''}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        {device.platform}
                        {device.networkGeneration
                          ? ` · ${device.networkGeneration}`
                          : ''}{' '}
                        · {device.osVersion ?? 'N/D'} · {device.enrollmentType}
                      </div>
                    </td>
                    <td>
                      {device.identifiers.length === 0
                        ? 'Sem IMEI/Série'
                        : device.identifiers.map((id) => (
                            <div key={id.identifierType}>
                              {id.identifierType === 'IMEI'
                                ? 'IMEI real'
                                : 'Série orig.'}
                              : <code>{id.maskedValue}</code>
                            </div>
                          ))}
                    </td>
                    <td>
                      {device.activeKey ? (
                        <span className="mg-badge mg-badge-green">
                          v{device.activeKey.keyVersion} ({device.activeKey.algorithm})
                        </span>
                      ) : device.platform === DevicePlatform.IOS ? (
                        <span className="mg-badge mg-badge-blue">
                          iOS / Web GPS
                        </span>
                      ) : (
                        <span className="mg-badge mg-badge-amber">
                          Web GPS / Aguarda chave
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
                        {device.businessStatus !== DeviceBusinessStatus.UNLINKED &&
                          device.businessStatus !==
                            DeviceBusinessStatus.SUSPENDED && (
                            <button
                              type="button"
                              className="mg-btn mg-btn-primary"
                              disabled={locatingDeviceId === device.id}
                              onClick={() => void handleQuickLocate(device)}
                            >
                              {locatingDeviceId === device.id
                                ? 'A localizar...'
                                : 'GPS Agora'}
                            </button>
                          )}
                        <a
                          href={
                            device.platform === DevicePlatform.IOS
                              ? PLATFORM_LOCATOR_SERVICES.appleFindMyUrl
                              : PLATFORM_LOCATOR_SERVICES.googleFindDeviceUrl
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mg-btn mg-btn-secondary"
                        >
                          {device.platform === DevicePlatform.IOS
                            ? 'iCloud Buscar'
                            : 'Google Find'}
                        </a>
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
                          onClick={() => {
                            onSelectDevice(device.id);
                            onNavigate('monitoring');
                          }}
                        >
                          Monitorizar
                        </button>
                        <button
                          type="button"
                          className="mg-btn mg-btn-secondary"
                          onClick={() => void handleViewEvents(device)}
                        >
                          Eventos
                        </button>
                        {device.businessStatus !==
                          DeviceBusinessStatus.UNLINKED && (
                          <button
                            type="button"
                            className="mg-btn mg-btn-secondary"
                            onClick={() => {
                              setEditingDevice(device);
                              setEditImei('');
                              setEditSerial('');
                              setError(null);
                            }}
                          >
                            IMEI / Série
                          </button>
                        )}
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

      {editingDevice && editSpec && (
        <div className="mg-panel">
          <div
            className="mg-toolbar"
            style={{ justifyContent: 'space-between', marginBottom: 8 }}
          >
            <h2 className="mg-panel-title" style={{ margin: 0 }}>
              Identificadores originais — {editingDevice.brand}{' '}
              {editingDevice.model} ({editingDevice.deviceCode})
            </h2>
            <button
              type="button"
              className="mg-btn mg-btn-secondary"
              onClick={() => setEditingDevice(null)}
            >
              Fechar
            </button>
          </div>
          <p className="mg-hint" style={{ marginBottom: 12 }}>
            {editSpec.lookupInstructions}
          </p>
          <form onSubmit={(e) => void handleSaveIdentifiers(e)}>
            <div className="mg-form-grid">
              <HardwareIdentifierFields
                imei={editImei}
                onImeiChange={setEditImei}
                serialNumber={editSerial}
                onSerialChange={setEditSerial}
                spec={editSpec}
                imeiCheck={editImeiCheck}
                serialCheck={editSerialCheck}
              />
            </div>
            <button
              type="submit"
              className="mg-btn mg-btn-primary"
              disabled={editBusy}
            >
              {editBusy ? 'A guardar...' : 'Guardar identificadores reais'}
            </button>
          </form>
        </div>
      )}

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

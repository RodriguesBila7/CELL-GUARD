import { ConnectionType } from '@mobiguard/shared-types';

export const PLATFORM_LOCATOR_SERVICES = {
  googleFindDeviceUrl: 'https://www.google.com/android/find/',
  appleFindMyUrl: 'https://www.icloud.com/find',
} as const;

export interface ExternalMapLinks {
  googleMapsPinUrl: string;
  googleMapsDirectionsUrl: string;
  googleStreetViewUrl: string;
  googleEmbedUrl: string;
  appleMapsUrl: string;
  appleMapsDirectionsUrl: string;
}

export function buildExternalMapLinks(
  latitude: number,
  longitude: number,
  label = 'MobiGuard',
): ExternalMapLinks {
  const lat = latitude.toFixed(6);
  const lng = longitude.toFixed(6);
  const encodedLabel = encodeURIComponent(label);
  const googleApiKey = (
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  )?.trim();

  const googleEmbedUrl = googleApiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleApiKey)}&q=${lat},${lng}&zoom=17`
    : `https://maps.google.com/maps?q=${lat},${lng}&z=17&output=embed`;

  return {
    googleMapsPinUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    googleMapsDirectionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    googleStreetViewUrl: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    googleEmbedUrl,
    appleMapsUrl: `https://maps.apple.com/?ll=${lat},${lng}&q=${encodedLabel}`,
    appleMapsDirectionsUrl: `https://maps.apple.com/?daddr=${lat},${lng}`,
  };
}

export interface BrowserGpsCheckInPayload {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters?: number;
  speedMps?: number;
  headingDegrees?: number;
  batteryLevel?: number;
  connectionType: ConnectionType;
  provider: string;
  notes?: string;
  recordedAt: string;
  foregroundPermissionGranted: boolean;
  backgroundPermissionGranted: boolean;
}

export interface GpsPrecisionAssessment {
  label: string;
  badgeClass: 'mg-badge-green' | 'mg-badge-blue' | 'mg-badge-amber';
  needsCalibrationHint: boolean;
}

export function assessGpsPrecision(
  accuracyMeters: number,
  provider?: string,
): GpsPrecisionAssessment {
  if (provider === 'manual-calibration') {
    return {
      label: 'Calibrado manualmente no mapa',
      badgeClass: 'mg-badge-green',
      needsCalibrationHint: false,
    };
  }
  if (accuracyMeters <= 20) {
    return {
      label: `Alta precisão GNSS (±${accuracyMeters} m)`,
      badgeClass: 'mg-badge-green',
      needsCalibrationHint: false,
    };
  }
  if (accuracyMeters <= 80) {
    return {
      label: `Precisão moderada Wi-Fi/Rede (±${accuracyMeters} m)`,
      badgeClass: 'mg-badge-blue',
      needsCalibrationHint: true,
    };
  }
  return {
    label: `Sinal aproximado IP/Célula (±${accuracyMeters} m) — pode calibrar o pino no mapa`,
    badgeClass: 'mg-badge-amber',
    needsCalibrationHint: true,
  };
}

interface NavigatorWithExtras extends Navigator {
  getBattery?: () => Promise<{ level: number }>;
  connection?: { type?: string };
}

function detectLocationProviderLabel(accuracyMeters: number): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return accuracyMeters <= 25 ? 'apple-corelocation-gps' : 'apple-corelocation';
  }
  if (/Android/i.test(ua)) {
    return accuracyMeters <= 25 ? 'google-gps-high-accuracy' : 'google-location-services';
  }
  return accuracyMeters <= 25 ? 'browser-gnss-locked' : 'browser-network-triangulation';
}

function detectConnectionType(): ConnectionType {
  const nav = navigator as NavigatorWithExtras;
  const connType = nav.connection?.type;
  if (connType === 'wifi' || connType === 'ethernet') {
    return ConnectionType.WIFI;
  }
  if (connType === 'cellular') {
    return ConnectionType.MOBILE_DATA;
  }
  return ConnectionType.OTHER;
}

function formatGeolocationError(err: GeolocationPositionError): Error {
  if (err.code === 1) {
    return new Error(
      'Permissão de localização recusada no navegador/telemóvel. Autorize o acesso GPS e tente novamente.',
    );
  }
  if (err.code === 2) {
    return new Error(
      'Sinal GPS/localização indisponível neste momento. Verifique se a localização está activa no dispositivo.',
    );
  }
  return new Error(
    'Tempo limite excedido ao obter coordenadas GPS de alta precisão.',
  );
}

/**
 * Captures browser/device coordinates across a short multi-sample window so GNSS/Wi-Fi
 * hardware converges instead of settling for the first coarse cached fix.
 */
export async function captureCurrentBrowserLocation(options?: {
  onProgress?: (sample: { sampleCount: number; accuracyMeters: number }) => void;
  calibrationWindowMs?: number;
  targetAccuracyMeters?: number;
}): Promise<BrowserGpsCheckInPayload> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error(
      'Este navegador não suporta a API de Geolocalização (GPS).',
    );
  }

  const calibrationWindowMs = options?.calibrationWindowMs ?? 6500;
  const targetAccuracyMeters = options?.targetAccuracyMeters ?? 15;

  const bestPosition = await new Promise<GeolocationPosition>((resolve, reject) => {
    if (typeof navigator.geolocation.watchPosition !== 'function') {
      navigator.geolocation.getCurrentPosition(
        resolve,
        (err) => reject(formatGeolocationError(err)),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
      return;
    }

    let settled = false;
    let best: GeolocationPosition | null = null;
    let sampleCount = 0;
    let watchId = 0;
    let windowTimer: number | undefined;
    let hardTimeoutTimer: number | undefined;

    const cleanup = () => {
      if (watchId) {
        navigator.geolocation.clearWatch(watchId);
      }
      if (windowTimer !== undefined) {
        window.clearTimeout(windowTimer);
      }
      if (hardTimeoutTimer !== undefined) {
        window.clearTimeout(hardTimeoutTimer);
      }
    };

    const finishWithBest = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (best) {
        resolve(best);
      } else {
        reject(
          new Error(
            'Não foi possível obter uma leitura GPS dentro do tempo limite.',
          ),
        );
      }
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (settled) return;
        sampleCount += 1;
        if (!best || pos.coords.accuracy < best.coords.accuracy) {
          best = pos;
        }
        options?.onProgress?.({
          sampleCount,
          accuracyMeters: Math.max(1, Math.round(best.coords.accuracy)),
        });

        if (best.coords.accuracy <= targetAccuracyMeters || sampleCount >= 5) {
          finishWithBest();
        }
      },
      (err) => {
        if (settled) return;
        if (best) {
          finishWithBest();
        } else {
          settled = true;
          cleanup();
          reject(formatGeolocationError(err));
        }
      },
      { enableHighAccuracy: true, timeout: 18000, maximumAge: 0 },
    );

    windowTimer = window.setTimeout(() => {
      if (best) {
        finishWithBest();
      }
    }, calibrationWindowMs);

    hardTimeoutTimer = window.setTimeout(() => {
      finishWithBest();
    }, 18500);
  });

  let batteryLevel: number | undefined;
  const nav = navigator as NavigatorWithExtras;
  if (typeof nav.getBattery === 'function') {
    try {
      const battery = await nav.getBattery();
      batteryLevel = Math.round(battery.level * 100);
    } catch {
      batteryLevel = undefined;
    }
  }

  return buildPayloadFromPosition(bestPosition, batteryLevel);
}

function buildPayloadFromPosition(
  position: GeolocationPosition,
  batteryLevel?: number,
): BrowserGpsCheckInPayload {
  const { coords, timestamp } = position;
  const roundedAccuracy = Math.max(1, Math.round(coords.accuracy));

  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyMeters: roundedAccuracy,
    ...(coords.altitude !== null ? { altitudeMeters: coords.altitude } : {}),
    ...(coords.speed !== null && coords.speed >= 0
      ? { speedMps: coords.speed }
      : {}),
    ...(coords.heading !== null && coords.heading >= 0
      ? { headingDegrees: coords.heading }
      : {}),
    ...(batteryLevel !== undefined ? { batteryLevel } : {}),
    connectionType: detectConnectionType(),
    provider: detectLocationProviderLabel(roundedAccuracy),
    recordedAt: new Date(timestamp || Date.now()).toISOString(),
    foregroundPermissionGranted: true,
    backgroundPermissionGranted: false,
  };
}

export function haversineDistanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function startLiveGpsBroadcast(handlers: {
  onFix: (
    payload: BrowserGpsCheckInPayload,
    meta: { distanceMovedMeters: number; isFirst: boolean },
  ) => Promise<void> | void;
  onError: (err: Error) => void;
  minIntervalMs?: number;
  minDistanceMeters?: number;
}): { stop: () => void } {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error(
      'Este navegador não suporta transmissão contínua de Geolocalização (GPS).',
    );
  }

  const minIntervalMs = handlers.minIntervalMs ?? 5000;
  const minDistanceMeters = handlers.minDistanceMeters ?? 3;
  let stopped = false;
  let inFlight = false;
  let lastSentAt = 0;
  let lastSentCoords: { latitude: number; longitude: number; accuracy: number } | null =
    null;

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (stopped || inFlight) return;
      const now = Date.now();
      const current = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: Math.max(1, Math.round(pos.coords.accuracy)),
      };
      const isFirst = lastSentCoords === null;
      const distanceMovedMeters = lastSentCoords
        ? haversineDistanceMeters(lastSentCoords, current)
        : 0;
      const elapsed = now - lastSentAt;
      const accuracyImproved =
        lastSentCoords !== null &&
        current.accuracy <= Math.max(5, lastSentCoords.accuracy * 0.7) &&
        elapsed >= 2000;
      const movedEnough =
        distanceMovedMeters >= minDistanceMeters && elapsed >= 2000;
      const heartbeatDue = elapsed >= minIntervalMs;

      if (!isFirst && !accuracyImproved && !movedEnough && !heartbeatDue) {
        return;
      }

      inFlight = true;
      void (async () => {
        let batteryLevel: number | undefined;
        const nav = navigator as NavigatorWithExtras;
        if (typeof nav.getBattery === 'function') {
          try {
            const battery = await nav.getBattery();
            batteryLevel = Math.round(battery.level * 100);
          } catch {
            batteryLevel = undefined;
          }
        }
        if (stopped) return;
        const payload = buildPayloadFromPosition(pos, batteryLevel);
        await handlers.onFix(payload, {
          distanceMovedMeters: Math.round(distanceMovedMeters * 10) / 10,
          isFirst,
        });
        lastSentAt = Date.now();
        lastSentCoords = current;
      })()
        .catch((err) => {
          if (!stopped) {
            handlers.onError(
              err instanceof Error
                ? err
                : new Error('Falha ao transmitir posição GPS em tempo real.'),
            );
          }
        })
        .finally(() => {
          inFlight = false;
        });
    },
    (err) => {
      if (!stopped) {
        handlers.onError(formatGeolocationError(err));
      }
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
  );

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      navigator.geolocation.clearWatch(watchId);
    },
  };
}

const geocodeCache = new Map<string, string>();

export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<string | null> {
  const key = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const cached = geocodeCache.get(key);
  if (cached) {
    return cached;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=pt`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      return null;
    }
    const data = (await response.json()) as { display_name?: string };
    if (data.display_name) {
      geocodeCache.set(key, data.display_name);
      return data.display_name;
    }
    return null;
  } catch {
    return null;
  }
}

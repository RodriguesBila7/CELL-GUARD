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
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleApiKey)}&q=${lat},${lng}&zoom=16`
    : `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`;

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
  recordedAt: string;
  foregroundPermissionGranted: boolean;
  backgroundPermissionGranted: boolean;
}

interface NavigatorWithExtras extends Navigator {
  getBattery?: () => Promise<{ level: number }>;
  connection?: { type?: string };
}

function detectLocationProviderLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'apple-corelocation';
  }
  if (/Android/i.test(ua)) {
    return 'google-location-services';
  }
  return 'browser-gps';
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

export async function captureCurrentBrowserLocation(): Promise<BrowserGpsCheckInPayload> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error(
      'Este navegador não suporta a API de Geolocalização (GPS).',
    );
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  }).catch((err: GeolocationPositionError) => {
    if (err.code === 1) {
      throw new Error(
        'Permissão de localização recusada no navegador/telemóvel. Autorize o acesso GPS e tente novamente.',
      );
    }
    if (err.code === 2) {
      throw new Error(
        'Sinal GPS/localização indisponível neste momento. Verifique se a localização está activa no dispositivo.',
      );
    }
    throw new Error(
      'Tempo limite excedido ao obter coordenadas GPS de alta precisão.',
    );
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

  const { coords, timestamp } = position;
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyMeters: Math.max(1, Math.round(coords.accuracy)),
    ...(coords.altitude !== null ? { altitudeMeters: coords.altitude } : {}),
    ...(coords.speed !== null && coords.speed >= 0
      ? { speedMps: coords.speed }
      : {}),
    ...(coords.heading !== null && coords.heading >= 0
      ? { headingDegrees: coords.heading }
      : {}),
    ...(batteryLevel !== undefined ? { batteryLevel } : {}),
    connectionType: detectConnectionType(),
    provider: detectLocationProviderLabel(),
    recordedAt: new Date(timestamp || Date.now()).toISOString(),
    foregroundPermissionGranted: true,
    backgroundPermissionGranted: false,
  };
}

const geocodeCache = new Map<string, string>();

export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<string | null> {
  const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = geocodeCache.get(key);
  if (cached) {
    return cached;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=pt`;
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

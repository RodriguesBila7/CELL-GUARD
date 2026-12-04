import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocationPoint } from '../services/mobiguard.api';
import { buildExternalMapLinks } from '../utils/location-services';

type MapLayerMode = 'osm' | 'satellite' | 'google';

function buildTargetPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:#1d4ed8;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:6px;height:6px;border-radius:9999px;background:#ffffff;"></div></div>`,
  });
}

export function LocationMap({
  latest,
  history,
  deviceLabel,
  calibrationMode = false,
  followLive = true,
  draftCoordinates = null,
  onPickCoordinates,
}: {
  latest: LocationPoint | null;
  history: LocationPoint[];
  deviceLabel?: string;
  calibrationMode?: boolean;
  followLive?: boolean;
  draftCoordinates?: { latitude: number; longitude: number } | null;
  onPickCoordinates?: (coords: { latitude: number; longitude: number }) => void;
}) {
  const [mode, setMode] = useState<MapLayerMode>('osm');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredRef = useRef(false);

  const hasMapFocus = Boolean(latest || draftCoordinates || calibrationMode);
  const focusLat = draftCoordinates?.latitude ?? latest?.latitude ?? -25.9692;
  const focusLng = draftCoordinates?.longitude ?? latest?.longitude ?? 32.5732;

  useEffect(() => {
    if (calibrationMode && mode === 'google') {
      setMode('satellite');
    }
  }, [calibrationMode, mode]);

  useEffect(() => {
    if (mode === 'google' || !hasMapFocus || !containerRef.current) {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        layerGroupRef.current = null;
      }
      return;
    }

    if (!mapRef.current) {
      const map = L.map(containerRef.current).setView([focusLat, focusLng], 16);
      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
    }

    const map = mapRef.current;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const tileUrl =
      mode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mode === 'satellite'
        ? 'Tiles &copy; Esri World Imagery'
        : '&copy; OpenStreetMap contributors';

    tileLayerRef.current = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
    }).addTo(map);

    map.invalidateSize();
  }, [mode, hasMapFocus, focusLat, focusLng]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === 'google' || !calibrationMode || !onPickCoordinates) {
      return;
    }

    const handleClick = (evt: L.LeafletMouseEvent) => {
      onPickCoordinates({
        latitude: Number(evt.latlng.lat.toFixed(6)),
        longitude: Number(evt.latlng.lng.toFixed(6)),
      });
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [calibrationMode, onPickCoordinates, mode]);

  useEffect(() => {
    if (mode === 'google' || !hasMapFocus) {
      return;
    }

    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) {
      return;
    }

    group.clearLayers();

    if (history.length > 1) {
      const polylineCoords = history
        .slice()
        .reverse()
        .map((p) => [p.latitude, p.longitude] as [number, number]);
      L.polyline(polylineCoords, {
        color: '#1d4ed8',
        weight: 3,
        opacity: 0.7,
      }).addTo(group);
    }

    if (latest) {
      const latestCoords: [number, number] = [latest.latitude, latest.longitude];
      const ringColor =
        latest.accuracyMeters <= 25
          ? '#15803d'
          : latest.accuracyMeters <= 80
            ? '#1d4ed8'
            : '#b45309';

      L.circle(latestCoords, {
        radius: Math.max(latest.accuracyMeters, 8),
        color: ringColor,
        fillColor: ringColor,
        fillOpacity: 0.14,
        weight: 1.5,
      }).addTo(group);

      L.circleMarker(latestCoords, {
        radius: 7,
        color: '#0f172a',
        fillColor: latest.isStale ? '#b45309' : '#15803d',
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(
          `<strong>${deviceLabel ?? 'Equipamento'}</strong><br/>Lat: ${latest.latitude.toFixed(6)}, Lng: ${latest.longitude.toFixed(6)}<br/>Precisão: ±${latest.accuracyMeters} m · ${latest.provider}${latest.speedMps !== null ? `<br/>Velocidade: ${(latest.speedMps * 3.6).toFixed(1)} km/h` : ''}${latest.notes ? `<br/>Nota: ${latest.notes}` : ''}`,
        )
        .addTo(group);
    }

    if (calibrationMode && onPickCoordinates) {
      const markerCoords: [number, number] = [focusLat, focusLng];
      const marker = L.marker(markerCoords, {
        draggable: true,
        icon: buildTargetPinIcon(),
      }).addTo(group);

      marker.bindTooltip(
        'Arraste este pino ou clique no mapa para definir o local exacto',
        { direction: 'top', offset: [0, -10] },
      );

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onPickCoordinates({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
      });
    }

    if (!hasCenteredRef.current) {
      map.setView([focusLat, focusLng], calibrationMode ? 18 : 16);
      hasCenteredRef.current = true;
    } else if (followLive) {
      map.panTo([focusLat, focusLng], { animate: true });
    }
  }, [
    latest,
    history,
    mode,
    deviceLabel,
    calibrationMode,
    followLive,
    focusLat,
    focusLng,
    hasMapFocus,
    onPickCoordinates,
  ]);

  if (!hasMapFocus) {
    return (
      <div
        className="mg-map-box"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#475569',
          padding: 24,
          textAlign: 'center',
        }}
      >
        Nenhuma coordenada autorizada recebida ainda para este dispositivo.
        Utilize &ldquo;Localizar Agora (GPS Real)&rdquo; ou clique em
        &ldquo;Novo Ponto / Calibrar&rdquo; para marcar a posição exacta no mapa.
      </div>
    );
  }

  const externalLinks = buildExternalMapLinks(
    focusLat,
    focusLng,
    deviceLabel ?? 'MobiGuard',
  );

  return (
    <div>
      <div
        className="mg-toolbar"
        style={{ marginBottom: 10, justifyContent: 'space-between' }}
      >
        <div className="mg-seg-group" role="group" aria-label="Modo de mapa">
          <button
            type="button"
            className={`mg-seg-btn ${mode === 'osm' ? 'active' : ''}`}
            onClick={() => setMode('osm')}
          >
            Mapa de Ruas
          </button>
          <button
            type="button"
            className={`mg-seg-btn ${mode === 'satellite' ? 'active' : ''}`}
            onClick={() => setMode('satellite')}
          >
            Vista Satélite
          </button>
          <button
            type="button"
            className={`mg-seg-btn ${mode === 'google' ? 'active' : ''}`}
            disabled={calibrationMode}
            title={
              calibrationMode
                ? 'Conclua ou feche a calibração de pino para abrir Google Maps embed'
                : undefined
            }
            onClick={() => setMode('google')}
          >
            Google Maps
          </button>
        </div>

        <div className="mg-toolbar">
          <a
            href={externalLinks.googleMapsPinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mg-btn mg-btn-secondary"
          >
            Abrir no Google Maps
          </a>
          <a
            href={externalLinks.appleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mg-btn mg-btn-secondary"
          >
            Abrir no Apple Maps (iOS)
          </a>
        </div>
      </div>

      {calibrationMode && mode !== 'google' && (
        <div className="mg-alert mg-alert-info" style={{ marginBottom: 8 }}>
          <strong>Modo Calibração Activo:</strong> clique em qualquer ponto do
          mapa (recomendado <strong>Vista Satélite</strong>) ou arraste o pino
          azul para ajustar o edifício/portão exacto ({focusLat.toFixed(6)},{' '}
          {focusLng.toFixed(6)}).
        </div>
      )}

      {mode === 'google' ? (
        <iframe
          title="Google Maps — Posição do dispositivo"
          src={externalLinks.googleEmbedUrl}
          className="mg-map-box"
          style={{ border: '1px solid var(--mg-border)' }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div
          ref={containerRef}
          className="mg-map-box"
          style={calibrationMode ? { cursor: 'crosshair' } : undefined}
        />
      )}
    </div>
  );
}

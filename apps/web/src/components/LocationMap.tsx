import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocationPoint } from '../services/mobiguard.api';
import { buildExternalMapLinks } from '../utils/location-services';

type MapLayerMode = 'osm' | 'satellite' | 'google';

export function LocationMap({
  latest,
  history,
  deviceLabel,
}: {
  latest: LocationPoint | null;
  history: LocationPoint[];
  deviceLabel?: string;
}) {
  const [mode, setMode] = useState<MapLayerMode>('osm');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (mode === 'google' || !containerRef.current) {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        layerGroupRef.current = null;
      }
      return;
    }

    if (!mapRef.current) {
      const map = L.map(containerRef.current).setView([-25.9692, 32.5732], 12);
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
  }, [mode, latest]);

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
    if (mode === 'google') {
      return;
    }

    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) {
      return;
    }

    group.clearLayers();
    if (!latest) {
      return;
    }

    const coords: [number, number] = [latest.latitude, latest.longitude];

    if (history.length > 1) {
      const polylineCoords = history
        .slice()
        .reverse()
        .map((p) => [p.latitude, p.longitude] as [number, number]);
      L.polyline(polylineCoords, {
        color: '#1d4ed8',
        weight: 3,
        opacity: 0.75,
      }).addTo(group);
    }

    L.circle(coords, {
      radius: Math.max(latest.accuracyMeters, 10),
      color: '#1d4ed8',
      fillColor: '#3b82f6',
      fillOpacity: 0.16,
      weight: 1,
    }).addTo(group);

    L.circleMarker(coords, {
      radius: 7,
      color: '#0f172a',
      fillColor: latest.isStale ? '#b45309' : '#15803d',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(
        `<strong>${deviceLabel ?? 'Equipamento'}</strong><br/>Lat: ${latest.latitude.toFixed(6)}, Lng: ${latest.longitude.toFixed(6)}<br/>Precisão: ${latest.accuracyMeters} m · Provedor: ${latest.provider}`,
      )
      .addTo(group);

    map.setView(coords, 16);
  }, [latest, history, mode, deviceLabel]);

  if (!latest) {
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
        Utilize &ldquo;Localizar Agora (GPS Real)&rdquo; ou envie via aplicação
        móvel autorizada.
      </div>
    );
  }

  const externalLinks = buildExternalMapLinks(
    latest.latitude,
    latest.longitude,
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
        <div ref={containerRef} className="mg-map-box" />
      )}
    </div>
  );
}

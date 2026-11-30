import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { LocationPoint } from '../services/mobiguard.api';

export function LocationMap({
  latest,
  history,
}: {
  latest: LocationPoint | null;
  history: LocationPoint[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }

    const map = L.map(containerRef.current).setView([-25.9692, 32.5732], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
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
        opacity: 0.7,
      }).addTo(group);
    }

    L.circle(coords, {
      radius: Math.max(latest.accuracyMeters, 10),
      color: '#1d4ed8',
      fillColor: '#3b82f6',
      fillOpacity: 0.15,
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
        `Lat: ${latest.latitude.toFixed(5)}, Lng: ${latest.longitude.toFixed(5)}<br/>Precisão: ${latest.accuracyMeters} m`,
      )
      .addTo(group);

    map.setView(coords, 15);
  }, [latest, history]);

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
      </div>
    );
  }

  return <div ref={containerRef} className="mg-map-box" />;
}

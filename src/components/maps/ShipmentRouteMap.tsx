import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, Navigation } from 'lucide-react';
import { calculateRoadRoute, formatDurationPtBr } from '../../lib/routing';
import { MinutaStatus } from '../../lib/types';

export function ShipmentRouteMap({
  origem,
  destino,
  status,
}: {
  origem: string;
  destino: string;
  status: MinutaStatus;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<{ distanciaKm: number; duracaoTexto: string; source: 'osrm' | 'estimativa' } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [-18.5, -46.5],
      zoom: 4,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const map = mapRef.current;
    const lg = layerRef.current;
    if (!map || !lg) return;
    lg.clearLayers();
    setError('');
    setInfo(null);

    if (!origem.trim() || !destino.trim()) {
      setError('Origem ou destino não informado.');
      return;
    }

    setLoading(true);
    calculateRoadRoute(origem, destino, 3)
      .then((res) => {
        if (!active || !mapRef.current || !layerRef.current) return;
        if (!res) {
          setError('Não foi possível localizar as cidades no mapa gratuito.');
          return;
        }
        const color =
          status === 'entregue'
            ? '#0D7A5F'
            : status === 'ocorrencia'
              ? '#DC2626'
              : status === 'cancelada'
                ? '#64748B'
                : '#1565C0';

        const latLngs: Array<[number, number]> = res.geometry.map(([lat, lng]) => [lat, lng]);
        L.polyline(latLngs, {
          color,
          weight: 4,
          opacity: 0.9,
          dashArray: res.source === 'estimativa' ? '6 6' : undefined,
        }).addTo(layerRef.current);

        L.circleMarker([res.origem.lat, res.origem.lng], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#0F2C4C',
          fillOpacity: 1,
        })
          .bindPopup(`<strong>Origem:</strong> ${res.origem.label}`)
          .addTo(layerRef.current);

        L.circleMarker([res.destino.lat, res.destino.lng], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        })
          .bindPopup(`<strong>Destino:</strong> ${res.destino.label}`)
          .addTo(layerRef.current);

        const bounds = L.latLngBounds(latLngs);
        mapRef.current.fitBounds(bounds, { padding: [28, 28], maxZoom: 12 });

        setInfo({
          distanciaKm: res.distanciaKm,
          duracaoTexto: formatDurationPtBr(res.duracaoMin),
          source: res.source,
        });
      })
      .catch(() => {
        if (active) setError('Não foi possível localizar as cidades no mapa gratuito.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [origem, destino, status]);

  return (
    <div className="border border-[#CBD5E1] rounded-[3px] overflow-hidden bg-white">
      <div className="px-3 py-1.5 bg-[#F2F6FB] border-b border-[#C5D5E8] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-[#0F2438] inline-flex items-center gap-1.5">
          <Navigation className="w-3.5 h-3.5 text-[#1565C0]" />
          Trajeto no Mapa ({origem} → {destino})
        </span>
        {loading ? (
          <span className="inline-flex items-center gap-1 text-[#475569]">
            <Loader2 className="w-3 h-3 animate-spin" />
            Traçando rota...
          </span>
        ) : info ? (
          <span className="font-mono text-[#0F2438]">
            <strong>{info.distanciaKm} km</strong> · ~{info.duracaoTexto}
            {info.source === 'estimativa' ? ' (estimativa)' : ''}
          </span>
        ) : error ? (
          <span className="text-amber-700">{error}</span>
        ) : null}
      </div>
      <div ref={containerRef} className="w-full h-[220px] z-0" />
    </div>
  );
}

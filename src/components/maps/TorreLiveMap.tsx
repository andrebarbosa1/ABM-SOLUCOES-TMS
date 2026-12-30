import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { findLocalHub, haversineKm } from '../../lib/routing';
import { Coleta, Manifesto, Ocorrencia } from '../../lib/types';

export function TorreLiveMap({
  manifestos,
  coletas,
  ocorrencias,
  today,
}: {
  manifestos: Manifesto[];
  coletas: Coleta[];
  ocorrencias: Ocorrencia[];
  today: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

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
    const map = mapRef.current;
    const lg = layerRef.current;
    if (!map || !lg) return;
    lg.clearLayers();

    const boundsPoints: Array<[number, number]> = [];

    // 1) Rotas dos manifestos ativos
    for (const m of manifestos) {
      const orig = findLocalHub(m.origem);
      const dest = findLocalHub(m.destino);
      if (!orig || !dest) continue;

      const isLate = Boolean(m.previsaoChegada) && m.previsaoChegada!.slice(0, 10) < today;
      const color = isLate ? '#DC2626' : m.status === 'em_viagem' ? '#1565C0' : '#475569';
      const distKm = Math.round(haversineKm(orig, dest) * 1.28);

      L.polyline(
        [
          [orig.lat, orig.lng],
          [dest.lat, dest.lng],
        ],
        {
          color,
          weight: isLate ? 3.5 : 2.5,
          opacity: 0.85,
          dashArray: m.status === 'aberto' ? '5 5' : undefined,
        },
      )
        .bindPopup(
          `<div style="font-size:11px;line-height:1.4">
            <strong>${m.numero}</strong> (${m.veiculoPlaca})<br/>
            Motorista: ${m.motoristaNome}<br/>
            Rota: ${m.origem} → ${m.destino} (~${distKm} km)<br/>
            Status: <strong>${isLate ? 'ATRASADA' : m.status === 'em_viagem' ? 'Em viagem' : 'Aberta'}</strong>
          </div>`,
        )
        .addTo(lg);

      L.circleMarker([orig.lat, orig.lng], {
        radius: 5,
        color: '#0F2438',
        fillColor: '#16A34A',
        fillOpacity: 1,
        weight: 1.5,
      })
        .bindPopup(`<strong>Saída:</strong> ${m.numero} · ${m.origem}`)
        .addTo(lg);

      L.circleMarker([dest.lat, dest.lng], {
        radius: 6,
        color: '#0F2438',
        fillColor: color,
        fillOpacity: 1,
        weight: 1.5,
      })
        .bindPopup(`<strong>Destino:</strong> ${m.numero} · ${m.destino}`)
        .addTo(lg);

      boundsPoints.push([orig.lat, orig.lng], [dest.lat, dest.lng]);
    }

    // 2) Coletas pendentes
    for (const c of coletas) {
      const pt = findLocalHub(c.cidadeUf || c.destino || '');
      if (!pt) continue;
      L.circleMarker([pt.lat, pt.lng], {
        radius: 5.5,
        color: '#78350F',
        fillColor: '#F59E0B',
        fillOpacity: 0.9,
        weight: 1.5,
      })
        .bindPopup(
          `<div style="font-size:11px;line-height:1.4">
            <strong>Coleta ${c.numero}</strong><br/>
            ${c.solicitante}<br/>
            ${c.cidadeUf}
          </div>`,
        )
        .addTo(lg);
      boundsPoints.push([pt.lat, pt.lng]);
    }

    // 3) Ocorrências abertas (apenas contagem no popup se cidade identificada via coleta/destino?)
    // (mantém mapa limpo com foco em rotas e coletas)
    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [32, 32], maxZoom: 9 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 7);
    }

    void ocorrencias;
  }, [manifestos, coletas, ocorrencias, today]);

  return (
    <div className="bg-white border border-[#94ACC7] rounded-[2px] overflow-hidden">
      <div className="px-3 py-1.5 bg-[#F2F6FB] border-b border-[#C5D5E8] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-[#0F2438]">
          Mapa Operacional (OpenStreetMap gratuito)
        </span>
        <div className="flex items-center gap-3 text-[10px] font-semibold text-[#354E68]">
          <span>Azul: em viagem</span>
          <span>Vermelho: atrasada</span>
          <span>Âmbar: coleta pendente</span>
          <span>Tracejado: aberta</span>
        </div>
      </div>
      <div ref={containerRef} className="w-full h-[290px]" />
    </div>
  );
}

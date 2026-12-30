import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, Loader2, MapPin, Navigation } from 'lucide-react';
import {
  RouteResult,
  VEHICLE_AXLE_OPTIONS,
  calculateRoadRoute,
  estimateTollBRL,
  formatDurationPtBr,
} from '../../lib/routing';
import { formatBRL } from '../../lib/tmsUtils';
import {
  Field,
  ModalShell,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

export function RouteMapModal({
  open,
  initialOrigem,
  initialDestino,
  onClose,
  onApply,
}: {
  open: boolean;
  initialOrigem: string;
  initialDestino: string;
  onClose: () => void;
  onApply: (payload: {
    origem: string;
    destino: string;
    trajeto: string;
    distanciaKm: number;
    duracaoTexto: string;
    pedagioEstimado: number;
    prazoDias: number;
    categoriaVeiculo: string;
  }) => void;
}) {
  const [origem, setOrigem] = useState(initialOrigem);
  const [destino, setDestino] = useState(initialDestino);
  const [eixos, setEixos] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RouteResult | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!open) return;
    setOrigem(initialOrigem);
    setDestino(initialDestino);
    setError('');
    setResult(null);
  }, [open, initialOrigem, initialDestino]);

  // Inicializa o mapa Leaflet quando o modal abre
  useEffect(() => {
    if (!open || !mapContainerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-21.5, -45.5],
      zoom: 5,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [open]);

  // Atualiza rota desenhada no mapa
  useEffect(() => {
    const map = mapRef.current;
    const lg = layerGroupRef.current;
    if (!map || !lg) return;
    lg.clearLayers();
    if (!result) return;

    const line = L.polyline(result.geometry, {
      color: result.source === 'osrm' ? '#1565C0' : '#D97706',
      weight: 4,
      opacity: 0.9,
      dashArray: result.source === 'estimativa' ? '6 6' : undefined,
    }).addTo(lg);

    L.circleMarker([result.origem.lat, result.origem.lng], {
      radius: 7,
      color: '#0F2438',
      fillColor: '#16A34A',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(`<strong>Origem:</strong> ${result.origem.label}`)
      .addTo(lg);

    L.circleMarker([result.destino.lat, result.destino.lng], {
      radius: 7,
      color: '#0F2438',
      fillColor: '#F26522',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(`<strong>Destino:</strong> ${result.destino.label}`)
      .addTo(lg);

    map.fitBounds(line.getBounds(), { padding: [36, 36] });
  }, [result]);

  const handleCalculate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!origem.trim() || !destino.trim()) {
      setError('Informe a cidade/UF de origem e de destino.');
      return;
    }
    setLoading(true);
    try {
      const res = await calculateRoadRoute(origem, destino, eixos);
      if (!res) {
        setError('Não foi possível localizar uma das cidades. Tente no formato "Cidade / UF".');
        return;
      }
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  // Auto-calcula ao abrir se já houver origem e destino
  useEffect(() => {
    if (!open) return;
    if (initialOrigem.trim() && initialDestino.trim()) {
      void handleCalculate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentToll = result ? estimateTollBRL(result.distanciaKm, eixos) : 0;
  const axleOption = VEHICLE_AXLE_OPTIONS.find((o) => o.eixos === eixos);

  if (!open) return null;

  return (
    <ModalShell
      open={open}
      title="Roteirizador Gratuito — Distância, Tempo e Pedágio"
      subtitle="OpenStreetMap / OSRM (sem custo de API)"
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-3">
        <form
          onSubmit={(e) => void handleCalculate(e)}
          className="bg-white border border-[#94ACC7] rounded-[2px] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-4">
            <Field label="Origem (Cidade / UF)" required>
              <input
                type="text"
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
                placeholder="Ex.: Campos dos Goytacazes / RJ"
                className={inputCls}
              />
            </Field>
          </div>
          <div className="sm:col-span-4">
            <Field label="Destino (Cidade / UF)" required>
              <input
                type="text"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                placeholder="Ex.: São Paulo / SP"
                className={inputCls}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Eixos (Pedágio)">
              <select
                value={eixos}
                onChange={(e) => setEixos(Number(e.target.value))}
                className={inputCls}
              >
                {VEHICLE_AXLE_OPTIONS.map((o) => (
                  <option key={o.label} value={o.eixos}>
                    {o.eixos} eixos
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={loading} className={`${btnPrimaryCls} w-full`}>
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
              Calcular
            </button>
          </div>
        </form>

        {error && (
          <div className="bg-red-50 border border-red-300 rounded-[2px] px-3 py-2 text-[11px] font-semibold text-red-800">
            {error}
          </div>
        )}

        {result && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white border border-[#94ACC7] rounded-[2px] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#45607B]">Distância rodoviária</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#1565C0]">
                {result.distanciaKm.toLocaleString('pt-BR')} km
              </div>
              <div className="text-[10px] text-[#4B637C]">
                {result.source === 'osrm' ? 'Rota real (OSRM)' : 'Estimativa rodoviária'}
              </div>
            </div>
            <div className="bg-white border border-[#94ACC7] rounded-[2px] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#45607B]">Tempo est. (caminhão)</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0F2438]">
                {formatDurationPtBr(result.duracaoMin)}
              </div>
              <div className="text-[10px] text-[#4B637C]">Ritmo de carga</div>
            </div>
            <div className="bg-white border border-[#94ACC7] rounded-[2px] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#45607B]">Pedágio estimado ({eixos} eixos)</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#B45309]">
                {formatBRL(currentToll)}
              </div>
              <div className="text-[10px] text-[#4B637C]">Editável após aplicar</div>
            </div>
            <div className="bg-white border border-[#94ACC7] rounded-[2px] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#45607B]">Prazo sugerido</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#15803D]">
                {result.prazoSugeridoDias} dia(s)
              </div>
              <div className="text-[10px] text-[#4B637C]">Dias úteis rodoviários</div>
            </div>
          </div>
        )}

        <div className="relative bg-white border border-[#94ACC7] rounded-[2px] overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-[320px]" />
          {!result && !loading && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <span className="bg-white/95 border border-[#94ACC7] px-3 py-1 text-[11px] font-semibold text-[#354E68] rounded-[2px] shadow-sm inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#F26522]" />
                Informe origem e destino e clique em Calcular para traçar a rota
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[10px] text-[#4B637C]">
            Mapa gratuito via OpenStreetMap e cálculo de rota via OSRM. O valor do pedágio é uma estimativa por km/eixo e pode ser ajustado manualmente.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className={btnSecondaryCls}>
              Fechar
            </button>
            <button
              type="button"
              disabled={!result}
              onClick={() => {
                if (!result) return;
                onApply({
                  origem: result.origem.label,
                  destino: result.destino.label,
                  trajeto: `${result.origem.label} → ${result.destino.label} (${result.distanciaKm.toLocaleString('pt-BR')} km · ${formatDurationPtBr(result.duracaoMin)})`,
                  distanciaKm: result.distanciaKm,
                  duracaoTexto: formatDurationPtBr(result.duracaoMin),
                  pedagioEstimado: currentToll,
                  prazoDias: result.prazoSugeridoDias,
                  categoriaVeiculo: axleOption?.label ?? `${eixos} eixos`,
                });
                onClose();
              }}
              className={btnPrimaryCls}
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar na cotação
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  UFS,
  clampNum,
  clampStr,
  exportToCsv,
  generateDocId,
  todayISO,
} from '../../lib/tmsUtils';
import { createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import { TmsDataState, Vehicle } from '../../lib/types';

const CARROCERIAS = [
  'Baú',
  'Sider',
  'Grade Baixa',
  'Graneleira',
  'Prancha',
  'Tanque',
  'Frigorífico',
  'Caçamba',
] as const;

const RODADOS = [
  'Truck',
  'Toco',
  'Cavalo Mecânico',
  'VAN',
  'Utilitário',
  'Carreta',
  'Outros',
] as const;

const ITENS_ADICIONAIS = [
  'Munk',
  'Plataforma Elevatória',
  'Termoking / Refrigeração',
  'Trava Baú',
  'Lona',
  'Cinta / Catraca',
  'Rampa',
  'Sensor de Porta',
] as const;

type SearchField = 'placa' | 'codigo' | 'marca' | 'modelo' | 'cor' | 'proprietario';

const STATUS_LABEL: Record<Vehicle['status'], string> = {
  disponivel: 'ATIVO',
  em_viagem: 'EM VIAGEM',
  manutencao: 'MANUTENÇÃO',
  inativo: 'INATIVO',
};

const fieldLabelCls = 'block text-[11px] font-bold text-[#222] mb-0.5 whitespace-nowrap';
const fieldInputCls =
  'h-[24px] w-full bg-white border border-[#9E9E9E] rounded-[1px] px-1.5 text-[11px] text-[#111] focus:outline-none focus:border-[#2B5B8C]';

export function VeiculosCadastroView({
  uid,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const defaultUnidade = useMemo(() => {
    const city = data.workspace?.city?.trim() || '';
    const uf = data.workspace?.state?.trim() || '';
    if (!city) return 'MATRIZ';
    return uf ? `${city.toUpperCase()} - ${uf.toUpperCase()}` : city.toUpperCase();
  }, [data.workspace?.city, data.workspace?.state]);

  // Filters matching image_8227e334.png
  const [searchBy, setSearchBy] = useState<SearchField>('placa');
  const [searchText, setSearchText] = useState('');
  const [fTipoProp, setFTipoProp] = useState<'indiferente' | Vehicle['vinculo']>('indiferente');
  const [fUnidade, setFUnidade] = useState('TODAS');
  const [fCategoria, setFCategoria] = useState<'TODAS' | Vehicle['tipoVeiculo']>('TODAS');
  const [fStatus, setFStatus] = useState<'ATIVO' | 'INATIVO' | 'EM_VIAGEM' | 'MANUTENCAO' | 'TODOS'>('ATIVO');
  const [fCarroceria, setFCarroceria] = useState('Todos');
  const [fRodado, setFRodado] = useState('Todos');
  const [fItens, setFItens] = useState<string[]>([]);
  const [itensMenuOpen, setItensMenuOpen] = useState(false);
  const [fUf, setFUf] = useState('TODOS');
  const [fRastreador, setFRastreador] = useState<'TODOS' | 'SIM' | 'NAO'>('TODOS');
  const [appliedVersion, setAppliedVersion] = useState(0);

  // Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyStatus, setBusyStatus] = useState(false);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  // Form fields
  const [codigo, setCodigo] = useState('');
  const [placa, setPlaca] = useState('');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [cor, setCor] = useState('');
  const [unidade, setUnidade] = useState(defaultUnidade);
  const [tipoVeiculo, setTipoVeiculo] = useState<Vehicle['tipoVeiculo']>('Truck');
  const [vinculo, setVinculo] = useState<Vehicle['vinculo']>('Próprio');
  const [tipoCarroceria, setTipoCarroceria] = useState('Baú');
  const [tipoRodado, setTipoRodado] = useState('Truck');
  const [uf, setUf] = useState(data.workspace?.state?.toUpperCase() || 'SP');
  const [rastreador, setRastreador] = useState(false);
  const [itensSel, setItensSel] = useState<string[]>([]);
  const [proprietario, setProprietario] = useState('');
  const [proprietarioDoc, setProprietarioDoc] = useState('');
  const [rntrc, setRntrc] = useState('');
  const [renavam, setRenavam] = useState('');
  const [anoFabricacao, setAnoFabricacao] = useState('');
  const [anoModelo, setAnoModelo] = useState('');
  const [chassi, setChassi] = useState('');
  const [eixos, setEixos] = useState('2');
  const [taraKg, setTaraKg] = useState('0');
  const [rastreadorOperadora, setRastreadorOperadora] = useState('');
  const [rastreadorId, setRastreadorId] = useState('');
  const [vencimentoLicenciamento, setVencimentoLicenciamento] = useState('');
  const [vencimentoSeguro, setVencimentoSeguro] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [capacidadeKg, setCapacidadeKg] = useState('14000');
  const [capacidadeM3, setCapacidadeM3] = useState('45');
  const [kmAtual, setKmAtual] = useState('0');
  const [status, setStatus] = useState<Vehicle['status']>('disponivel');
  const [saving, setSaving] = useState(false);

  const unidadeOptions = useMemo(() => {
    const s = new Set<string>([defaultUnidade]);
    data.vehicles.forEach((v) => {
      if (v.unidade?.trim()) s.add(v.unidade.trim().toUpperCase());
    });
    return Array.from(s).sort();
  }, [data.vehicles, defaultUnidade]);

  const filteredVehicles = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return data.vehicles.filter((v, idx) => {
      const cod = v.codigo || String(idx + 1).padStart(4, '0');
      if (q) {
        const hay =
          searchBy === 'placa'
            ? v.placa
            : searchBy === 'codigo'
              ? cod
              : searchBy === 'marca'
                ? v.marca || ''
                : searchBy === 'modelo'
                  ? v.modelo
                  : searchBy === 'cor'
                    ? v.cor || ''
                    : v.proprietario || '';
        if (!hay.toLowerCase().includes(q)) return false;
      }
      if (fTipoProp !== 'indiferente' && v.vinculo !== fTipoProp) return false;
      if (fUnidade !== 'TODAS' && (v.unidade || defaultUnidade).toUpperCase() !== fUnidade) return false;
      if (fCategoria !== 'TODAS' && v.tipoVeiculo !== fCategoria) return false;

      if (fStatus === 'ATIVO' && v.status === 'inativo') return false;
      if (fStatus === 'INATIVO' && v.status !== 'inativo') return false;
      if (fStatus === 'EM_VIAGEM' && v.status !== 'em_viagem') return false;
      if (fStatus === 'MANUTENCAO' && v.status !== 'manutencao') return false;

      if (fCarroceria !== 'Todos' && (v.tipoCarroceria || '') !== fCarroceria) return false;
      if (fRodado !== 'Todos' && (v.tipoRodado || '') !== fRodado) return false;
      if (fUf !== 'TODOS' && (v.uf || '').toUpperCase() !== fUf) return false;
      if (fRastreador === 'SIM' && !v.rastreador) return false;
      if (fRastreador === 'NAO' && v.rastreador) return false;
      if (fItens.length > 0) {
        const vehicleItems = (v.itensAdicionais || '').toLowerCase();
        if (!fItens.every((it) => vehicleItems.includes(it.toLowerCase()))) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    appliedVersion,
    data.vehicles,
    defaultUnidade,
    fCarroceria,
    fCategoria,
    fItens,
    fRastreador,
    fRodado,
    fStatus,
    fTipoProp,
    fUf,
    fUnidade,
    searchBy,
    searchText,
  ]);

  const openNewModal = () => {
    setEditingId(null);
    setCodigo(String(data.vehicles.length + 1).padStart(4, '0'));
    setPlaca('');
    setMarca('');
    setModelo('');
    setCor('');
    setUnidade(defaultUnidade);
    setTipoVeiculo('Truck');
    setVinculo('Próprio');
    setTipoCarroceria('Baú');
    setTipoRodado('Truck');
    setUf(data.workspace?.state?.toUpperCase() || 'SP');
    setRastreador(false);
    setItensSel([]);
    setProprietario('');
    setProprietarioDoc('');
    setRntrc('');
    setRenavam('');
    setAnoFabricacao('');
    setAnoModelo('');
    setChassi('');
    setEixos('2');
    setTaraKg('0');
    setRastreadorOperadora('');
    setRastreadorId('');
    setVencimentoLicenciamento('');
    setVencimentoSeguro('');
    setObservacoes('');
    setCapacidadeKg('14000');
    setCapacidadeM3('45');
    setKmAtual('0');
    setStatus('disponivel');
    setFormOpen(true);
  };

  const openEditModal = (v: Vehicle, fallbackCode: string) => {
    setEditingId(v.id);
    setCodigo(v.codigo || fallbackCode);
    setPlaca(v.placa);
    setMarca(v.marca || '');
    setModelo(v.modelo);
    setCor(v.cor || '');
    setUnidade(v.unidade || defaultUnidade);
    setTipoVeiculo(v.tipoVeiculo);
    setVinculo(v.vinculo);
    setTipoCarroceria(v.tipoCarroceria || '');
    setTipoRodado(v.tipoRodado || '');
    setUf(v.uf || '');
    setRastreador(Boolean(v.rastreador));
    setItensSel(
      v.itensAdicionais
        ? v.itensAdicionais
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    );
    setProprietario(v.proprietario || '');
    setProprietarioDoc(v.proprietarioDoc || '');
    setRntrc(v.rntrc || '');
    setRenavam(v.renavam || '');
    setAnoFabricacao(v.anoFabricacao || '');
    setAnoModelo(v.anoModelo || '');
    setChassi(v.chassi || '');
    setEixos(String(v.eixos ?? 2));
    setTaraKg(String(v.taraKg ?? 0));
    setRastreadorOperadora(v.rastreadorOperadora || '');
    setRastreadorId(v.rastreadorId || '');
    setVencimentoLicenciamento(v.vencimentoLicenciamento || '');
    setVencimentoSeguro(v.vencimentoSeguro || '');
    setObservacoes(v.observacoes || '');
    setCapacidadeKg(String(v.capacidadeKg ?? 0));
    setCapacidadeM3(String(v.capacidadeM3 ?? 0));
    setKmAtual(String(v.kmAtual ?? 0));
    setStatus(v.status);
    setFormOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const placaClean = placa.trim().toUpperCase().replace(/\s+/g, '');
    if (placaClean.length < 7) {
      onNotify('Placa deve conter 7 ou 8 caracteres.', 'error');
      return;
    }
    if (modelo.trim().length < 2) {
      onNotify('Informe o modelo do veículo.', 'error');
      return;
    }
    setSaving(true);
    const payload = {
      placa: clampStr(placaClean, 8),
      modelo: clampStr(modelo, 80),
      tipoVeiculo,
      vinculo,
      capacidadeKg: clampNum(capacidadeKg, 200000),
      capacidadeM3: clampNum(capacidadeM3, 500),
      kmAtual: clampNum(kmAtual, 9999999),
      status,
      codigo: clampStr(codigo.trim(), 16),
      marca: clampStr(marca.trim().toUpperCase(), 40),
      cor: clampStr(cor.trim().toUpperCase(), 30),
      unidade: clampStr(unidade.trim().toUpperCase(), 60),
      tipoCarroceria: clampStr(tipoCarroceria, 40),
      tipoRodado: clampStr(tipoRodado, 40),
      uf: uf.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2),
      rastreador: Boolean(rastreador),
      itensAdicionais: clampStr(itensSel.join(', '), 200),
      proprietario: clampStr(proprietario.trim(), 100),
      proprietarioDoc: clampStr(proprietarioDoc.trim(), 20),
      rntrc: clampStr(rntrc.trim().toUpperCase(), 20),
      renavam: clampStr(renavam.trim(), 20),
      anoFabricacao: clampStr(anoFabricacao.replace(/\D/g, ''), 4),
      anoModelo: clampStr(anoModelo.replace(/\D/g, ''), 4),
      chassi: clampStr(chassi.trim().toUpperCase(), 25),
      eixos: clampNum(eixos, 20),
      taraKg: clampNum(taraKg, 100000),
      rastreadorOperadora: clampStr(rastreadorOperadora.trim(), 40),
      rastreadorId: clampStr(rastreadorId.trim(), 40),
      vencimentoLicenciamento: clampStr(vencimentoLicenciamento.trim(), 20),
      vencimentoSeguro: clampStr(vencimentoSeguro.trim(), 20),
      observacoes: clampStr(observacoes.trim(), 400),
    };
    try {
      if (editingId) {
        await updateRecord('vehicles', editingId, payload);
        onNotify(`Veículo ${payload.placa} atualizado.`);
      } else {
        await createRecord('vehicles', generateDocId('VEI'), uid, payload);
        onNotify(`Veículo ${payload.placa} incluído com sucesso.`);
      }
      setFormOpen(false);
      await onRefresh();
    } catch {
      onNotify('Erro ao salvar veículo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSelectedStatus = async () => {
    if (selectedIds.length === 0) {
      onNotify('Selecione ao menos um veículo na grade para alterar o status.', 'error');
      return;
    }
    setBusyStatus(true);
    try {
      for (const id of selectedIds) {
        const v = data.vehicles.find((item) => item.id === id);
        if (!v) continue;
        const nextStatus: Vehicle['status'] = v.status === 'inativo' ? 'disponivel' : 'inativo';
        await updateRecord('vehicles', id, { status: nextStatus });
      }
      await onRefresh();
      onNotify(`Status atualizado para ${selectedIds.length} veículo(s).`);
      setSelectedIds([]);
    } catch {
      onNotify('Erro ao alterar status dos veículos.', 'error');
    } finally {
      setBusyStatus(false);
    }
  };

  const handleExportExcel = () => {
    exportToCsv(
      `veiculos-frota-${todayISO()}.csv`,
      [
        'COD',
        'PLACA',
        'MARCA',
        'MODELO',
        'ANO FAB/MOD',
        'COR',
        'CHASSI',
        'RENAVAM',
        'STATUS',
        'TIPO PROP.',
        'PROPRIETÁRIO',
        'CPF/CNPJ PROP.',
        'RNTRC',
        'CATEGORIA',
        'CARROCERIA',
        'RODADO',
        'EIXOS',
        'TARA KG',
        'UNIDADE',
        'UF',
        'RASTREADOR',
        'OPERADORA',
        'ID RASTREADOR',
        'LICENCIAMENTO',
        'SEGURO',
        'CAPACIDADE KG',
        'CUBAGEM M3',
        'KM ATUAL',
        'OBSERVAÇÕES',
      ],
      filteredVehicles.map((v, idx) => [
        v.codigo || String(idx + 1).padStart(4, '0'),
        v.placa,
        v.marca || '',
        v.modelo,
        [v.anoFabricacao, v.anoModelo].filter(Boolean).join('/'),
        v.cor || '',
        v.chassi || '',
        v.renavam || '',
        STATUS_LABEL[v.status],
        v.vinculo,
        v.proprietario || '',
        v.proprietarioDoc || '',
        v.rntrc || '',
        v.tipoVeiculo,
        v.tipoCarroceria || '',
        v.tipoRodado || '',
        String(v.eixos ?? ''),
        String(v.taraKg ?? ''),
        v.unidade || defaultUnidade,
        v.uf || '',
        v.rastreador ? 'SIM' : 'NÃO',
        v.rastreadorOperadora || '',
        v.rastreadorId || '',
        v.vencimentoLicenciamento || '',
        v.vencimentoSeguro || '',
        String(v.capacidadeKg),
        String(v.capacidadeM3),
        String(v.kmAtual),
        v.observacoes || '',
      ]),
    );
    onNotify(`Planilha exportada com ${filteredVehicles.length} veículo(s).`);
  };

  const selectedVehiclesForQr =
    selectedIds.length > 0
      ? data.vehicles.filter((v) => selectedIds.includes(v.id))
      : filteredVehicles.slice(0, 6);

  return (
    <div className="min-h-[calc(100vh-110px)] bg-[#E2E2E2] p-2.5 text-[11px] text-[#222] space-y-1.5">
      {/* Top Row: Left Filter Card + Right Action Buttons (exact match to image_8227e334.png) */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-2">
        <div className="bg-white border border-[#C0C0C0] px-2.5 py-2 w-full xl:max-w-[780px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          <div className="flex items-center justify-between border-b border-dotted border-[#999] pb-1 mb-2">
            <h1 className="text-[12px] font-bold text-[#111]">437 - Cadastro de Veículos</h1>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                title={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                className="text-[#666] hover:text-[#D97706] cursor-pointer"
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#F59E0B] text-[#D97706]' : ''}`} />
              </button>
            )}
          </div>

          {/* Row 1 */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end mb-2">
            <div className="col-span-2 sm:col-span-3 space-y-1">
              <select
                value={searchBy}
                onChange={(e) => setSearchBy(e.target.value as SearchField)}
                className={fieldInputCls}
                aria-label="Pesquisar por"
              >
                <option value="placa">Placa</option>
                <option value="codigo">Código</option>
                <option value="marca">Marca</option>
                <option value="modelo">Modelo</option>
                <option value="cor">Cor</option>
                <option value="proprietario">Proprietário</option>
              </select>
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setAppliedVersion((v) => v + 1);
                }}
                className={fieldInputCls}
                aria-label="Termo de busca"
              />
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className={fieldLabelCls}>Tipo Prop.</label>
              <select
                value={fTipoProp}
                onChange={(e) => setFTipoProp(e.target.value as 'indiferente' | Vehicle['vinculo'])}
                className={fieldInputCls}
              >
                <option value="indiferente">Indiferente</option>
                <option value="Próprio">Próprio</option>
                <option value="Agregado">Agregado</option>
                <option value="Terceiro">Terceiro</option>
              </select>
            </div>

            <div className="col-span-1 sm:col-span-3">
              <label className={fieldLabelCls}>Unidade</label>
              <select
                value={fUnidade}
                onChange={(e) => setFUnidade(e.target.value)}
                className={fieldInputCls}
              >
                <option value="TODAS">TODAS</option>
                {unidadeOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className={fieldLabelCls}>Categoria da Frota</label>
              <select
                value={fCategoria}
                onChange={(e) => setFCategoria(e.target.value as 'TODAS' | Vehicle['tipoVeiculo'])}
                className={fieldInputCls}
              >
                <option value="TODAS">TODAS</option>
                <option value="Utilitário">Utilitário</option>
                <option value="VUC">VUC</option>
                <option value="Toco">Toco</option>
                <option value="Truck">Truck</option>
                <option value="Carreta">Carreta</option>
              </select>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className={fieldLabelCls}>Status</label>
              <select
                value={fStatus}
                onChange={(e) =>
                  setFStatus(
                    e.target.value as 'ATIVO' | 'INATIVO' | 'EM_VIAGEM' | 'MANUTENCAO' | 'TODOS',
                  )
                }
                className={fieldInputCls}
              >
                <option value="ATIVO">ATIVO</option>
                <option value="INATIVO">INATIVO</option>
                <option value="EM_VIAGEM">EM VIAGEM</option>
                <option value="MANUTENCAO">MANUTENÇÃO</option>
                <option value="TODOS">TODOS</option>
              </select>
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
            <div className="col-span-1 sm:col-span-3">
              <label className={fieldLabelCls}>Tipo de Carroceria</label>
              <select
                value={fCarroceria}
                onChange={(e) => setFCarroceria(e.target.value)}
                className={fieldInputCls}
              >
                <option value="Todos">Todos</option>
                {CARROCERIAS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className={fieldLabelCls}>Tipo de Rodado</label>
              <select
                value={fRodado}
                onChange={(e) => setFRodado(e.target.value)}
                className={fieldInputCls}
              >
                <option value="Todos">Todos</option>
                {RODADOS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-1 sm:col-span-2 relative">
              <label className={fieldLabelCls}>Itens Adicionais</label>
              <button
                type="button"
                onClick={() => setItensMenuOpen((v) => !v)}
                className="h-[24px] w-full bg-[#EFEFEF] border border-[#BDBDBD] rounded-[1px] px-2 text-[10px] font-bold text-[#444] text-left truncate cursor-pointer hover:bg-[#E5E5E5]"
              >
                {fItens.length > 0 ? `${fItens.length} SELEC.` : 'SELECIONE'}
              </button>
              {itensMenuOpen && (
                <div className="absolute left-0 top-full mt-0.5 z-40 w-52 bg-white border border-[#9E9E9E] shadow-lg p-2 space-y-1">
                  {ITENS_ADICIONAIS.map((item) => {
                    const checked = fItens.includes(item);
                    return (
                      <label key={item} className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setFItens((prev) =>
                              checked ? prev.filter((x) => x !== item) : [...prev, item],
                            )
                          }
                        />
                        {item}
                      </label>
                    );
                  })}
                  <div className="flex justify-between pt-1.5 border-t border-[#DDD]">
                    <button
                      type="button"
                      onClick={() => setFItens([])}
                      className="text-[10px] text-red-700 hover:underline cursor-pointer"
                    >
                      Limpar
                    </button>
                    <button
                      type="button"
                      onClick={() => setItensMenuOpen(false)}
                      className="text-[10px] font-bold text-[#1C4978] hover:underline cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="col-span-1 sm:col-span-1">
              <label className={fieldLabelCls}>UF</label>
              <select value={fUf} onChange={(e) => setFUf(e.target.value)} className={fieldInputCls}>
                <option value="TODOS">TODOS</option>
                {UFS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className={fieldLabelCls}>Rastreador</label>
              <select
                value={fRastreador}
                onChange={(e) => setFRastreador(e.target.value as 'TODOS' | 'SIM' | 'NAO')}
                className={fieldInputCls}
              >
                <option value="TODOS">TODOS</option>
                <option value="SIM">COM</option>
                <option value="NAO">SEM</option>
              </select>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <button
                type="button"
                onClick={() => setAppliedVersion((v) => v + 1)}
                className="h-[26px] w-full bg-[#F5F5F5] hover:bg-[#E8E8E8] border border-[#767676] rounded-[1px] inline-flex items-center justify-center gap-1 text-[11px] text-[#111] cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                Pesquisar
              </button>
            </div>
          </div>
        </div>

        {/* Right Action Buttons (exact match to image_8227e334.png) */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 pb-0.5">
          <button
            type="button"
            onClick={() => {
              if (data.vehicles.length === 0) {
                onNotify('Cadastre um veículo primeiro para gerar QR Code.', 'error');
                return;
              }
              setQrOpen(true);
            }}
            className="h-[34px] min-w-[92px] px-3 bg-white hover:bg-[#F0F6FC] border border-[#2B5B8C] text-[#1C4978] rounded-[1px] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            QR Code
          </button>

          <button
            type="button"
            onClick={openNewModal}
            className="h-[34px] min-w-[92px] px-3 bg-white hover:bg-[#FCF8EC] border border-[#9E8B57] text-[#7D6A35] rounded-[1px] inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Incluir
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="h-[34px] min-w-[92px] px-3 bg-white hover:bg-[#F1F8F1] border border-[#2E7D32] text-[#1E6B24] rounded-[1px] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>

          <button
            type="button"
            disabled={busyStatus}
            onClick={() => void handleToggleSelectedStatus()}
            className="h-[34px] min-w-[92px] px-3 bg-white hover:bg-[#FFF3F3] border border-[#D32F2F] text-[#D32F2F] rounded-[1px] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyStatus ? 'animate-spin' : ''}`} />
            Status
          </button>
        </div>
      </div>

      {/* Main Grid (exact cream header matching image_8227e334.png) */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#F6F2E4] text-[#2B2B2B] border-b border-[#C4C4C4]">
              <th className="py-1.5 px-2 w-8 text-center border-r border-[#D0D0D0]">
                <input
                  type="checkbox"
                  checked={
                    filteredVehicles.length > 0 &&
                    filteredVehicles.every((v) => selectedIds.includes(v.id))
                  }
                  onChange={(e) => {
                    if (e.target.checked) setSelectedIds(filteredVehicles.map((v) => v.id));
                    else setSelectedIds([]);
                  }}
                  aria-label="Selecionar todos"
                />
              </th>
              <th className="py-1.5 px-2.5 w-14 text-center font-semibold border-r border-[#D0D0D0]">COD</th>
              <th className="py-1.5 px-2.5 font-semibold text-center border-r border-[#D0D0D0]">PLACA</th>
              <th className="py-1.5 px-2.5 font-semibold text-center border-r border-[#D0D0D0]">MARCA</th>
              <th className="py-1.5 px-2.5 font-semibold text-left border-r border-[#D0D0D0]">MODELO</th>
              <th className="py-1.5 px-2 font-semibold text-center border-r border-[#D0D0D0]">ANO</th>
              <th className="py-1.5 px-2 font-semibold text-center border-r border-[#D0D0D0]">COR</th>
              <th className="py-1.5 px-2.5 font-semibold text-left border-r border-[#D0D0D0]">PROPRIETÁRIO / RNTRC</th>
              <th className="py-1.5 px-2 font-semibold text-center border-r border-[#D0D0D0]">CARROC. / RODADO</th>
              <th className="py-1.5 px-2 font-semibold text-center border-r border-[#D0D0D0]">UF</th>
              <th className="py-1.5 px-2 font-semibold text-center border-r border-[#D0D0D0]">RASTREADOR</th>
              <th className="py-1.5 px-2 font-semibold text-right border-r border-[#D0D0D0]">CAP. KG / M³</th>
              <th className="py-1.5 px-2.5 font-semibold text-center w-32">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {filteredVehicles.length === 0 ? (
              <tr>
                <td colSpan={13} className="py-5 text-center text-[#555] bg-[#E8E8E8]">
                  {data.vehicles.length === 0
                    ? 'Nenhum veículo cadastrado. Clique em "+ Incluir" para adicionar o primeiro veículo.'
                    : 'Nenhum veículo encontrado com os filtros selecionados.'}
                </td>
              </tr>
            ) : (
              filteredVehicles.map((v, idx) => {
                const cod = v.codigo || String(idx + 1).padStart(4, '0');
                const checked = selectedIds.includes(v.id);
                const anoTxt = [v.anoFabricacao, v.anoModelo].filter(Boolean).join('/') || '—';
                return (
                  <tr
                    key={v.id}
                    onDoubleClick={() => openEditModal(v, cod)}
                    className={`border-b border-[#D8D8D8] cursor-pointer ${
                      checked ? 'bg-[#E3EFFB]' : 'hover:bg-[#F7F9FC]'
                    }`}
                  >
                    <td className="py-1.5 px-2 text-center border-r border-[#E0E0E0]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            checked ? prev.filter((id) => id !== v.id) : [...prev, v.id],
                          )
                        }
                        aria-label={`Selecionar ${v.placa}`}
                      />
                    </td>
                    <td className="py-1.5 px-2 font-mono text-center border-r border-[#E0E0E0]">
                      {cod}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono font-bold text-[#1C4978] text-center border-r border-[#E0E0E0] whitespace-nowrap">
                      {v.placa}
                    </td>
                    <td className="py-1.5 px-2 text-center border-r border-[#E0E0E0] whitespace-nowrap">
                      {v.marca || '—'}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-[#E0E0E0]">
                      <div className="font-medium leading-tight">{v.modelo}</div>
                      <div className="text-[10px] text-[#666] whitespace-nowrap">
                        {v.tipoVeiculo} · {v.vinculo}
                        {v.renavam ? ` · REN ${v.renavam}` : ''}
                      </div>
                    </td>
                    <td className="py-1.5 px-2 font-mono text-center border-r border-[#E0E0E0] whitespace-nowrap">
                      {anoTxt}
                    </td>
                    <td className="py-1.5 px-2 text-center border-r border-[#E0E0E0] whitespace-nowrap">
                      {v.cor || '—'}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-[#E0E0E0]">
                      <div className="truncate max-w-[170px] font-medium">{v.proprietario || '—'}</div>
                      <div className="text-[10px] text-[#666] font-mono">
                        {v.rntrc ? `RNTRC ${v.rntrc}` : v.proprietarioDoc || '—'}
                      </div>
                    </td>
                    <td className="py-1.5 px-2 text-center border-r border-[#E0E0E0] whitespace-nowrap">
                      <div>{v.tipoCarroceria || '—'}</div>
                      <div className="text-[10px] text-[#666]">
                        {v.tipoRodado || '—'}
                        {v.eixos ? ` · ${v.eixos}e` : ''}
                      </div>
                    </td>
                    <td className="py-1.5 px-2 font-mono text-center border-r border-[#E0E0E0]">
                      {v.uf || '—'}
                    </td>
                    <td className="py-1.5 px-2 text-center border-r border-[#E0E0E0] whitespace-nowrap">
                      {v.rastreador ? (
                        <span className="text-emerald-700 font-semibold">
                          SIM{v.rastreadorOperadora ? ` (${v.rastreadorOperadora})` : ''}
                        </span>
                      ) : (
                        <span className="text-[#777]">NÃO</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 font-mono text-right border-r border-[#E0E0E0] whitespace-nowrap">
                      <div>{v.capacidadeKg.toLocaleString('pt-BR')} kg</div>
                      <div className="text-[10px] text-[#666]">{v.capacidadeM3} m³</div>
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <div className="inline-flex items-center gap-2">
                        <span
                          className={`font-bold ${
                            v.status === 'disponivel'
                              ? 'text-emerald-700'
                              : v.status === 'em_viagem'
                                ? 'text-blue-700'
                                : v.status === 'manutencao'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                          }`}
                        >
                          {STATUS_LABEL[v.status]}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(v, cod)}
                          title="Editar veículo"
                          className="text-[#1C4978] hover:text-[#0F2C4C] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteRecord('vehicles', v.id).then(() => {
                              void onRefresh();
                              onNotify(`Veículo ${v.placa} removido.`);
                            })
                          }
                          title="Excluir veículo"
                          className="text-red-600 hover:text-red-800 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Vehicle Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-[130] bg-black/45 flex items-center justify-center p-3">
          <div className="w-full max-w-4xl bg-white border border-[#9E9E9E] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-3 py-2 bg-[#F6F2E4] border-b border-[#C4C4C4] flex items-center justify-between shrink-0">
              <span className="font-bold text-[12px] text-[#222]">
                {editingId ? `Editar Veículo — ${placa}` : '437 - Incluir Veículo (Dados Completos)'}
              </span>
              <button type="button" onClick={() => setFormOpen(false)} className="text-[#444] hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveVehicle} className="p-3 space-y-3 text-[11px] overflow-y-auto">
              {/* 1. Identificação */}
              <fieldset className="border border-[#CFCFCF] p-2.5">
                <legend className="px-1.5 text-[10px] font-bold uppercase text-[#1C4978]">
                  Identificação do Veículo
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div>
                    <label className={fieldLabelCls}>Código</label>
                    <input value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={16} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Placa *</label>
                    <input
                      required
                      minLength={7}
                      maxLength={8}
                      value={placa}
                      onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                      placeholder="BRA2E19"
                      className={`${fieldInputCls} font-mono border-red-400`}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Marca</label>
                    <input value={marca} onChange={(e) => setMarca(e.target.value)} maxLength={40} placeholder="Ex.: SCANIA" className={fieldInputCls} />
                  </div>
                  <div className="col-span-2">
                    <label className={fieldLabelCls}>Modelo *</label>
                    <input
                      required
                      maxLength={80}
                      value={modelo}
                      onChange={(e) => setModelo(e.target.value)}
                      placeholder="Ex.: R450 Highline"
                      className={`${fieldInputCls} border-red-400`}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Cor</label>
                    <input value={cor} onChange={(e) => setCor(e.target.value)} maxLength={30} placeholder="Ex.: BRANCO" className={fieldInputCls} />
                  </div>

                  <div>
                    <label className={fieldLabelCls}>Ano Fab.</label>
                    <input value={anoFabricacao} onChange={(e) => setAnoFabricacao(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="2024" className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Ano Mod.</label>
                    <input value={anoModelo} onChange={(e) => setAnoModelo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="2025" className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div className="col-span-2">
                    <label className={fieldLabelCls}>Chassi</label>
                    <input value={chassi} onChange={(e) => setChassi(e.target.value.toUpperCase())} maxLength={25} placeholder="9BWZZZ377VT004251" className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>RENAVAM</label>
                    <input value={renavam} onChange={(e) => setRenavam(e.target.value)} maxLength={20} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>UF Emplac.</label>
                    <select value={uf} onChange={(e) => setUf(e.target.value)} className={fieldInputCls}>
                      <option value="">—</option>
                      {UFS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </fieldset>

              {/* 2. Características Técnicas */}
              <fieldset className="border border-[#CFCFCF] p-2.5">
                <legend className="px-1.5 text-[10px] font-bold uppercase text-[#1C4978]">
                  Características Técnicas e Capacidade
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div>
                    <label className={fieldLabelCls}>Categoria Frota</label>
                    <select value={tipoVeiculo} onChange={(e) => setTipoVeiculo(e.target.value as Vehicle['tipoVeiculo'])} className={fieldInputCls}>
                      <option value="Utilitário">Utilitário</option>
                      <option value="VUC">VUC</option>
                      <option value="Toco">Toco</option>
                      <option value="Truck">Truck</option>
                      <option value="Carreta">Carreta</option>
                    </select>
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Carroceria</label>
                    <select value={tipoCarroceria} onChange={(e) => setTipoCarroceria(e.target.value)} className={fieldInputCls}>
                      <option value="">Selecione...</option>
                      {CARROCERIAS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Tipo de Rodado</label>
                    <select value={tipoRodado} onChange={(e) => setTipoRodado(e.target.value)} className={fieldInputCls}>
                      <option value="">Selecione...</option>
                      {RODADOS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Nº Eixos</label>
                    <input type="number" min={0} max={20} value={eixos} onChange={(e) => setEixos(e.target.value)} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Tara (kg)</label>
                    <input type="number" min={0} max={100000} value={taraKg} onChange={(e) => setTaraKg(e.target.value)} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Status</label>
                    <select value={status} onChange={(e) => setStatus(e.target.value as Vehicle['status'])} className={fieldInputCls}>
                      <option value="disponivel">ATIVO / DISPONÍVEL</option>
                      <option value="em_viagem">EM VIAGEM</option>
                      <option value="manutencao">MANUTENÇÃO</option>
                      <option value="inativo">INATIVO</option>
                    </select>
                  </div>

                  <div>
                    <label className={fieldLabelCls}>Capacidade (kg)</label>
                    <input type="number" min={0} value={capacidadeKg} onChange={(e) => setCapacidadeKg(e.target.value)} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Cubagem (m³)</label>
                    <input type="number" min={0} step="0.1" value={capacidadeM3} onChange={(e) => setCapacidadeM3(e.target.value)} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Hodômetro (km)</label>
                    <input type="number" min={0} value={kmAtual} onChange={(e) => setKmAtual(e.target.value)} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div className="col-span-3">
                    <label className={fieldLabelCls}>Unidade / Filial</label>
                    <input value={unidade} onChange={(e) => setUnidade(e.target.value)} maxLength={60} className={fieldInputCls} />
                  </div>
                </div>
              </fieldset>

              {/* 3. Proprietário / ANTT */}
              <fieldset className="border border-[#CFCFCF] p-2.5">
                <legend className="px-1.5 text-[10px] font-bold uppercase text-[#1C4978]">
                  Proprietário / ANTT
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div>
                    <label className={fieldLabelCls}>Tipo Prop.</label>
                    <select value={vinculo} onChange={(e) => setVinculo(e.target.value as Vehicle['vinculo'])} className={fieldInputCls}>
                      <option value="Próprio">Próprio</option>
                      <option value="Agregado">Agregado</option>
                      <option value="Terceiro">Terceiro</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className={fieldLabelCls}>Nome / Razão Social Proprietário</label>
                    <input value={proprietario} onChange={(e) => setProprietario(e.target.value)} maxLength={100} className={fieldInputCls} />
                  </div>
                  <div className="col-span-2">
                    <label className={fieldLabelCls}>CPF / CNPJ Proprietário</label>
                    <input value={proprietarioDoc} onChange={(e) => setProprietarioDoc(e.target.value)} maxLength={20} placeholder="00.000.000/0001-00" className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>RNTRC (ANTT)</label>
                    <input value={rntrc} onChange={(e) => setRntrc(e.target.value.toUpperCase())} maxLength={20} placeholder="000000000" className={`${fieldInputCls} font-mono`} />
                  </div>
                </div>
              </fieldset>

              {/* 4. Rastreador & Documentação */}
              <fieldset className="border border-[#CFCFCF] p-2.5">
                <legend className="px-1.5 text-[10px] font-bold uppercase text-[#1C4978]">
                  Rastreador e Vencimentos
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                  <div className="pb-1">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                      <input type="checkbox" checked={rastreador} onChange={(e) => setRastreador(e.target.checked)} />
                      Possui Rastreador
                    </label>
                  </div>
                  <div className="col-span-2">
                    <label className={fieldLabelCls}>Operadora / Tecnologia</label>
                    <input value={rastreadorOperadora} onChange={(e) => setRastreadorOperadora(e.target.value)} maxLength={40} placeholder="Ex.: Sascar, Autotrac, Omnilink" className={fieldInputCls} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>ID / Terminal</label>
                    <input value={rastreadorId} onChange={(e) => setRastreadorId(e.target.value)} maxLength={40} className={`${fieldInputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Venc. Licenciamento</label>
                    <input type="date" value={vencimentoLicenciamento} onChange={(e) => setVencimentoLicenciamento(e.target.value)} className={fieldInputCls} />
                  </div>
                  <div>
                    <label className={fieldLabelCls}>Venc. Seguro</label>
                    <input type="date" value={vencimentoSeguro} onChange={(e) => setVencimentoSeguro(e.target.value)} className={fieldInputCls} />
                  </div>
                </div>
              </fieldset>

              {/* 5. Itens Adicionais & Observações */}
              <div className="space-y-2">
                <div>
                  <div className={fieldLabelCls}>Itens Adicionais</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 p-2 border border-[#CCCCCC] bg-[#FAFAFA]">
                    {ITENS_ADICIONAIS.map((it) => {
                      const checked = itensSel.includes(it);
                      return (
                        <label key={it} className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setItensSel((prev) =>
                                checked ? prev.filter((x) => x !== it) : [...prev, it],
                              )
                            }
                          />
                          {it}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className={fieldLabelCls}>Observações</label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Restrições, observações de manutenção, apólice, etc."
                    className="w-full bg-white border border-[#9E9E9E] rounded-[1px] px-1.5 py-1 text-[11px] text-[#111] focus:outline-none focus:border-[#2B5B8C]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#DDD]">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-[28px] px-4 bg-[#F5F5F5] border border-[#999] text-[#222] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[28px] px-4 bg-white border border-[#2E7D32] text-[#1E6B24] font-bold hover:bg-[#F1F8F1] cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar Veículo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Code Identification Modal */}
      {qrOpen && (
        <div className="fixed inset-0 z-[130] bg-black/45 flex items-center justify-center p-3">
          <div className="w-full max-w-2xl bg-white border border-[#2B5B8C] shadow-2xl overflow-hidden">
            <div className="px-3 py-2 bg-[#F0F6FC] border-b border-[#2B5B8C] flex items-center justify-between">
              <span className="font-bold text-[12px] text-[#1C4978] flex items-center gap-1.5">
                <QrCode className="w-4 h-4" />
                Etiquetas QR Code de Identificação da Frota
              </span>
              <button type="button" onClick={() => setQrOpen(false)} className="text-[#444] hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 max-h-[65vh] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {selectedVehiclesForQr.map((v, idx) => {
                const cod = v.codigo || String(idx + 1).padStart(4, '0');
                return (
                  <div key={v.id} className="border border-[#999] p-3 flex items-center gap-3">
                    <div className="w-16 h-16 border border-[#222] bg-[#F8F8F8] grid grid-cols-4 gap-0.5 p-1 shrink-0">
                      {Array.from({ length: 16 }).map((_, cell) => {
                        const seed = (v.placa.charCodeAt(cell % v.placa.length) + cell * 7) % 3;
                        return (
                          <span
                            key={cell}
                            className={seed !== 0 ? 'bg-[#111]' : 'bg-white'}
                          />
                        );
                      })}
                    </div>
                    <div className="text-[11px] leading-snug min-w-0">
                      <div className="font-mono font-bold text-sm text-[#1C4978]">{v.placa}</div>
                      <div className="font-semibold truncate">{v.marca ? `${v.marca} · ` : ''}{v.modelo}</div>
                      <div className="text-[#555]">COD: {cod} · {v.tipoVeiculo}</div>
                      <div className="text-[#555]">{v.unidade || defaultUnidade}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="px-3 py-2 border-t border-[#DDD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-[28px] px-4 bg-white border border-[#2B5B8C] text-[#1C4978] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="h-[28px] px-4 bg-[#F5F5F5] border border-[#999] text-[#222] cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

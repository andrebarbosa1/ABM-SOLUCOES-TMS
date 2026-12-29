import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Lock,
  MapPin,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import {
  clampNum,
  clampStr,
  exportToCsv,
  formatDateBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  getColetaCancelLock,
  todayISO,
} from '../../lib/tmsUtils';
import { bumpWorkspaceCounter, createRecord, updateRecord } from '../../lib/tmsService';
import { Client, Coleta, Cotacao, TmsDataState } from '../../lib/types';
import { RomaneioColetaModal } from '../BarcodeLabelsModal';
import { copyTextToClipboard } from '../coletas/coletaDesktopHelpers';
import { resolveFilialFields, useFilial } from '../FilialContext';

const reqCls =
  'h-[24px] w-full bg-white border border-[#E05252] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#B91C1C]';
const optCls =
  'h-[24px] w-full bg-[#F3F4F6] border border-[#C6C6C6] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:bg-white focus:border-[#1D4ED8]';
const whiteInputCls =
  'h-[24px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';
const selCls =
  'h-[24px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';

function PartyMiniPickerModal({
  open,
  title,
  clients,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  clients: Client[];
  onSelect: (c: Client) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  if (!open) return null;
  const term = q.trim().toLowerCase();
  const filtered = clients.filter((c) => {
    if (!term) return true;
    return (
      c.razaoSocial.toLowerCase().includes(term) ||
      (c.nomeFantasia ?? '').toLowerCase().includes(term) ||
      c.documento.toLowerCase().includes(term) ||
      c.cidade.toLowerCase().includes(term)
    );
  });

  return (
    <div className="fixed inset-0 z-[90] bg-black/45 flex items-center justify-center p-4">
      <div className="bg-white border border-[#999] shadow-2xl w-full max-w-xl max-h-[80vh] flex flex-col">
        <div className="px-3 py-2 bg-[#F2F2F2] border-b border-[#CCCCCC] flex items-center justify-between">
          <span className="text-[12px] font-bold text-[#111]">{title}</span>
          <button type="button" onClick={onClose} className="p-0.5 text-[#555] hover:text-[#111] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-2 border-b border-[#E5E5E5]">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar por razão social, fantasia, CNPJ/CPF ou cidade..."
            className={whiteInputCls}
            autoFocus
          />
        </div>
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-[11px] text-[#666]">
              Nenhum cliente encontrado.
            </div>
          ) : (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F6F2E4] border-b border-[#C5C5C5] text-left">
                  <th className="px-2 py-1.5">CNPJ / CPF</th>
                  <th className="px-2 py-1.5">Cliente</th>
                  <th className="px-2 py-1.5">Cidade/UF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => {
                      onSelect(c);
                      onClose();
                    }}
                    className="hover:bg-[#E8F1FC] cursor-pointer"
                  >
                    <td className="px-2 py-1.5 font-mono whitespace-nowrap">{c.documento}</td>
                    <td className="px-2 py-1.5 font-semibold">{c.nomeFantasia || c.razaoSocial}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {c.cidade} - {c.uf}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 137 - EMISSÃO DE COLETA (image_32ae3965.png)
// -----------------------------------------------------------------------------
export function EmitirColetaView({
  uid,
  data,
  onRefresh,
  onNotify,
  onOpenList,
  initialColeta = null,
  onClearCopy,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onOpenList: () => void;
  initialColeta?: Coleta | null;
  onClearCopy?: () => void;
}) {
  const [cotacaoRef, setCotacaoRef] = useState('');
  const [cotacaoModal, setCotacaoModal] = useState(false);
  const [copiedFrom, setCopiedFrom] = useState<string | null>(null);
  const [dataEmissao, setDataEmissao] = useState(todayISO());
  const [tipoColeta, setTipoColeta] = useState('COLETA');
  const [solicitante, setSolicitante] = useState('');
  const [telefone, setTelefone] = useState('');
  const [dataColeta, setDataColeta] = useState(todayISO());
  const [dataLimite, setDataLimite] = useState('');
  const [horarioDe, setHorarioDe] = useState('08:00');
  const [horarioAte, setHorarioAte] = useState('18:00');

  // Local de Coleta
  const [coletaDoc, setColetaDoc] = useState('');
  const [coletaContato, setColetaContato] = useState('');
  const [coletaNome, setColetaNome] = useState('');
  const [coletaEndereco, setColetaEndereco] = useState('');
  const [coletaCompl, setColetaCompl] = useState('');
  const [coletaNum, setColetaNum] = useState('');
  const [coletaCidade, setColetaCidade] = useState('');
  const [coletaUf, setColetaUf] = useState('SP');

  // Destinatário
  const [destDoc, setDestDoc] = useState('');
  const [destNome, setDestNome] = useState('');
  const [destEndereco, setDestEndereco] = useState('');
  const [destCompl, setDestCompl] = useState('');
  const [destNum, setDestNum] = useState('');
  const [destCidade, setDestCidade] = useState('');
  const [destUf, setDestUf] = useState('');

  // Expedidor
  const [expDoc, setExpDoc] = useState('');
  const [expNome, setExpNome] = useState('');
  const [expEndereco, setExpEndereco] = useState('');
  const [expCompl, setExpCompl] = useState('');
  const [expNum, setExpNum] = useState('');
  const [expBairro, setExpBairro] = useState('');
  const [expCep, setExpCep] = useState('');
  const [expCidade, setExpCidade] = useState('');
  const [expUf, setExpUf] = useState('');
  const [expContato, setExpContato] = useState('');
  const [expFone, setExpFone] = useState('');

  // Local de Entrega
  const [entDoc, setEntDoc] = useState('');
  const [entNome, setEntNome] = useState('');
  const [entEndereco, setEntEndereco] = useState('');
  const [entCompl, setEntCompl] = useState('');
  const [entNum, setEntNum] = useState('');
  const [entBairro, setEntBairro] = useState('');
  const [entCep, setEntCep] = useState('');
  const [entCidade, setEntCidade] = useState('');
  const [entUf, setEntUf] = useState('');
  const [entContato, setEntContato] = useState('');
  const [entFone, setEntFone] = useState('');

  // Notas Fiscais / Carga
  const [chaveNfe, setChaveNfe] = useState('');
  const [volumes, setVolumes] = useState('1');
  const [pesoKg, setPesoKg] = useState('0');
  const [observacoes, setObservacoes] = useState('');

  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const [pickerTarget, setPickerTarget] = useState<'coleta' | 'dest' | 'exp' | 'ent' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!initialColeta) return;
    setCopiedFrom(initialColeta.numero);
    setDataEmissao(todayISO());
    setDataColeta(todayISO());
    setDataLimite('');
    setTipoColeta(initialColeta.servico || 'COLETA');
    setSolicitante(initialColeta.solicitante || '');
    setTelefone(initialColeta.contatoCliente || '');
    const janelaParts = (initialColeta.janela || '08:00 - 18:00').split('-').map((s) => s.trim());
    setHorarioDe(janelaParts[0] || '08:00');
    setHorarioAte(janelaParts[1] || '18:00');

    setColetaDoc(initialColeta.solicitanteDoc || '');
    setColetaContato(initialColeta.contatoNome || '');
    setColetaNome(initialColeta.solicitante || '');
    setColetaEndereco(initialColeta.endereco || '');
    setColetaCompl('');
    setColetaNum('');
    const origParts = (initialColeta.cidadeUf || '').split('/');
    setColetaCidade((origParts[0] || '').trim());
    setColetaUf((origParts[1] || 'SP').trim().slice(0, 2).toUpperCase());

    setDestDoc(initialColeta.destinatarioDoc || '');
    setDestNome(initialColeta.destinatario || '');
    setDestEndereco(initialColeta.destinatarioEndereco || '');
    setDestCompl('');
    setDestNum('');
    const destParts = (initialColeta.destino || '').split('/');
    setDestCidade((destParts[0] || '').trim());
    setDestUf((destParts[1] || '').trim().slice(0, 2).toUpperCase());

    setVolumes(String(initialColeta.volumes ?? 1));
    setPesoKg(String(initialColeta.pesoKg ?? 0));
    setChaveNfe('');
    setObservacoes(
      initialColeta.observacoes
        ? `Cópia de ${initialColeta.numero} — ${initialColeta.observacoes}`
        : `Cópia de ${initialColeta.numero}`,
    );
    onNotify(`Dados da coleta ${initialColeta.numero} carregados para nova emissão.`);
    onClearCopy?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialColeta]);

  const applyClient = (target: 'coleta' | 'dest' | 'exp' | 'ent', c: Client) => {
    const nome = c.nomeFantasia || c.razaoSocial;
    if (target === 'coleta') {
      setColetaDoc(c.documento);
      setColetaNome(nome);
      setColetaEndereco(c.endereco ?? '');
      setColetaCidade(c.cidade);
      setColetaUf(c.uf);
      if (!solicitante) setSolicitante(nome);
      if (!telefone && c.telefone) setTelefone(c.telefone);
    } else if (target === 'dest') {
      setDestDoc(c.documento);
      setDestNome(nome);
      setDestEndereco(c.endereco ?? '');
      setDestCidade(c.cidade);
      setDestUf(c.uf);
    } else if (target === 'exp') {
      setExpDoc(c.documento);
      setExpNome(nome);
      setExpEndereco(c.endereco ?? '');
      setExpCep(c.cep ?? '');
      setExpCidade(c.cidade);
      setExpUf(c.uf);
      setExpFone(c.telefone ?? '');
    } else {
      setEntDoc(c.documento);
      setEntNome(nome);
      setEntEndereco(c.endereco ?? '');
      setEntCep(c.cep ?? '');
      setEntCidade(c.cidade);
      setEntUf(c.uf);
      setEntFone(c.telefone ?? '');
    }
  };

  const applyCotacao = (cot: Cotacao) => {
    setCotacaoRef(cot.numero);
    setSolicitante(cot.clienteNome);
    setTelefone(cot.clienteTelefone ?? '');
    setColetaNome(cot.clienteNome);
    setColetaEndereco(cot.enderecoColeta ?? '');
    const origParts = cot.origem.split('/');
    setColetaCidade((origParts[0] ?? '').trim());
    setColetaUf((origParts[1] ?? 'SP').trim().slice(0, 2).toUpperCase());
    const destParts = cot.destino.split('/');
    setDestCidade((destParts[0] ?? '').trim());
    setDestUf((destParts[1] ?? 'SP').trim().slice(0, 2).toUpperCase());
    setPesoKg(String(cot.pesoKg || 0));
    if (cot.dataColetaPreferida) setDataColeta(cot.dataColetaPreferida);
    setCotacaoModal(false);
    onNotify(`Cotação ${cot.numero} carregada no formulário.`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coletaNome.trim() || !coletaEndereco.trim() || !coletaCidade.trim()) {
      onNotify('Preencha Nome, Endereço e Cidade do Local de Coleta.', 'error');
      return;
    }
    setSaving(true);
    try {
      const nextNum = data.workspace?.proximoColeta ?? 1001;
      const numero = generateSeqCode('COL', nextNum);
      const id = generateDocId('COL');
      const fullEnd = [coletaEndereco.trim(), coletaNum.trim(), coletaCompl.trim()]
        .filter(Boolean)
        .join(', ');
      const fullDestEnd = [destEndereco.trim(), destNum.trim(), destCompl.trim()]
        .filter(Boolean)
        .join(', ');

      await createRecord('coletas', id, uid, {
        numero,
        solicitante: clampStr(solicitante.trim() || coletaNome.trim(), 140),
        solicitanteDoc: clampStr(coletaDoc, 20),
        contatoCliente: clampStr(telefone, 30),
        contatoNome: clampStr(coletaContato, 80),
        endereco: clampStr(fullEnd, 200),
        cidadeUf: clampStr(`${coletaCidade.trim()}/${coletaUf.trim().toUpperCase()}`, 90),
        destinatario: clampStr(destNome || entNome, 140),
        destinatarioDoc: clampStr(destDoc || entDoc, 20),
        destinatarioEndereco: clampStr(fullDestEnd || entEndereco, 200),
        destino: clampStr(
          destCidade ? `${destCidade.trim()}/${(destUf || 'SP').trim().toUpperCase()}` : '',
          90,
        ),
        dataColeta: clampStr(dataColeta || dataEmissao || todayISO(), 20),
        dataSolicitacao: clampStr(dataEmissao, 30),
        coletarAte: clampStr(dataLimite, 30),
        janela: clampStr(`${horarioDe} - ${horarioAte}`, 40),
        volumes: Math.max(0, Math.round(clampNum(volumes, 100000))),
        pesoKg: Math.max(0, clampNum(pesoKg, 500000)),
        chaveNfe: clampStr(chaveNfe.replace(/\D/g, ''), 44),
        servico: clampStr(tipoColeta, 40),
        ...(() => {
          const rf = resolveFilialFields(activeFilial, ctxFiliais);
          return {
            filialInclusao: clampStr(rf.filialNome || data.workspace?.city || 'MATRIZ', 80),
            filialId: rf.filialId,
            filialNome: rf.filialNome,
          };
        })(),
        origemCotacaoNumero: clampStr(cotacaoRef, 24),
        status: 'pendente',
        observacoes: clampStr(observacoes, 400),
      });

      await bumpWorkspaceCounter(uid, 'proximoColeta', nextNum + 1);
      await onRefresh();
      onNotify(`Coleta ${numero} emitida com sucesso!`);
      setSolicitante('');
      setColetaNome('');
      setColetaEndereco('');
      setColetaDoc('');
      setChaveNfe('');
      setObservacoes('');
      setCopiedFrom(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir coleta.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex justify-center">
      <form
        onSubmit={handleSave}
        className="w-full max-w-[780px] bg-white border border-[#C8C8C8] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] text-[#222]"
      >
        <div className="flex items-center justify-between border-b border-[#666] pb-1.5 mb-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[13px] font-bold text-[#111]">137 - EMISSÃO DE COLETA</h2>
            {copiedFrom && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#EFF6FF] border border-[#93C5FD] text-[#1D4ED8] rounded-[2px]">
                Cópia de {copiedFrom}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenList}
            className="h-[24px] px-2.5 bg-[#F5F5F5] border border-[#BDBDBD] rounded-[2px] text-[11px] font-bold text-[#333] hover:bg-[#EAEAEA] cursor-pointer"
          >
            138 - Lista de Coletas
          </button>
        </div>

        {/* Row 1: Cotação / Data Emissão / Tipo */}
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <div>
            <label className="block text-[11px] font-bold mb-0.5">Cotação:</label>
            <div className="flex items-center gap-1">
              <input
                value={cotacaoRef}
                onChange={(e) => setCotacaoRef(e.target.value)}
                className="h-[24px] w-[100px] bg-white border-2 border-[#222] px-1.5 text-[11px] font-mono outline-none"
              />
              <button
                type="button"
                onClick={() => setCotacaoModal(true)}
                className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#B0B0B0] text-[11px] text-[#333] hover:bg-[#E5E7EB] cursor-pointer"
              >
                Ver Cotações
              </button>
            </div>
          </div>
          <div className="w-[105px]">
            <label className="block text-[11px] font-bold mb-0.5 leading-tight">Data Emissão</label>
            <input
              type="date"
              value={dataEmissao}
              onChange={(e) => setDataEmissao(e.target.value)}
              className={reqCls}
            />
          </div>
          <div className="w-[125px]">
            <label className="block text-[11px] font-bold mb-0.5 leading-tight">Tipo de coleta</label>
            <select
              value={tipoColeta}
              onChange={(e) => setTipoColeta(e.target.value)}
              className={`${reqCls} font-bold`}
            >
              <option value="COLETA">COLETA</option>
              <option value="DEVOLUCAO">DEVOLUÇÃO</option>
              <option value="REVERSA">REVERSA</option>
              <option value="DEDICADA">DEDICADA</option>
            </select>
          </div>
        </div>

        {/* Row 2: Solicitante / Telefone / Datas / Horario */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3">
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold mb-0.5">Solicitante</label>
            <input value={solicitante} onChange={(e) => setSolicitante(e.target.value)} className={optCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Telefone</label>
            <input value={telefone} onChange={(e) => setTelefone(e.target.value)} className={optCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Data da Coleta</label>
            <input type="date" value={dataColeta} onChange={(e) => setDataColeta(e.target.value)} className={reqCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Data limite para coleta</label>
            <input type="date" value={dataLimite} onChange={(e) => setDataLimite(e.target.value)} className={optCls} />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold mb-0.5">Horario De / Ate</label>
            <div className="flex gap-1">
              <input value={horarioDe} onChange={(e) => setHorarioDe(e.target.value)} placeholder="08:00" className={reqCls} />
              <input value={horarioAte} onChange={(e) => setHorarioAte(e.target.value)} placeholder="18:00" className={reqCls} />
            </div>
          </div>
        </div>

        {/* Green Section Row 1: Local de Coleta | Destinatário */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-[#E2E8E2] mb-2">
          <div className="border-r border-[#C8DEC8] pr-2 pb-2">
            <div className="bg-[#D5F0D5] px-2 py-1 text-[12px] font-bold text-[#14532D] border-b border-[#A7D5A7] mb-2">
              Local de Coleta
            </div>
            <div className="px-2 space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">CNPJ / CPF</label>
                  <div className="flex gap-1">
                    <input value={coletaDoc} onChange={(e) => setColetaDoc(e.target.value)} className={reqCls} />
                    <button
                      type="button"
                      onClick={() => setPickerTarget('coleta')}
                      title="Selecionar cliente cadastrado"
                      className="h-[24px] w-[26px] shrink-0 bg-[#F3F4F6] border border-[#999] text-[12px] font-bold hover:bg-[#E5E7EB] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Pessoa de contato</label>
                  <input value={coletaContato} onChange={(e) => setColetaContato(e.target.value)} className={optCls} />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Nome</label>
                <input value={coletaNome} onChange={(e) => setColetaNome(e.target.value)} className={reqCls} required />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Endereço</label>
                <input value={coletaEndereco} onChange={(e) => setColetaEndereco(e.target.value)} className={reqCls} required />
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Complemento</label>
                  <input value={coletaCompl} onChange={(e) => setColetaCompl(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">Numero</label>
                  <input value={coletaNum} onChange={(e) => setColetaNum(e.target.value)} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-10">
                  <label className="block text-[11px] font-bold mb-0.5">Cidade</label>
                  <input value={coletaCidade} onChange={(e) => setColetaCidade(e.target.value)} className={reqCls} required />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold mb-0.5">&nbsp;</label>
                  <input value={coletaUf} maxLength={2} onChange={(e) => setColetaUf(e.target.value.toUpperCase())} className={reqCls} />
                </div>
              </div>
            </div>
          </div>

          <div className="pb-2">
            <div className="bg-[#D5F0D5] px-2 py-1 text-[12px] font-bold text-[#14532D] border-b border-[#A7D5A7] mb-2">
              Destinatário
            </div>
            <div className="px-2 space-y-1.5">
              <div>
                <label className="block text-[11px] font-bold mb-0.5">CNPJ / CPF</label>
                <div className="flex gap-1 max-w-[200px]">
                  <input value={destDoc} onChange={(e) => setDestDoc(e.target.value)} className={optCls} />
                  <button
                    type="button"
                    onClick={() => setPickerTarget('dest')}
                    title="Selecionar destinatário"
                    className="h-[24px] w-[26px] shrink-0 bg-[#F3F4F6] border border-[#999] text-[12px] font-bold hover:bg-[#E5E7EB] cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Nome</label>
                <input value={destNome} onChange={(e) => setDestNome(e.target.value)} className={optCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Endereço</label>
                <input value={destEndereco} onChange={(e) => setDestEndereco(e.target.value)} className={optCls} />
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Complemento</label>
                  <input value={destCompl} onChange={(e) => setDestCompl(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">Numero</label>
                  <input value={destNum} onChange={(e) => setDestNum(e.target.value)} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-10">
                  <label className="block text-[11px] font-bold mb-0.5">Cidade</label>
                  <input value={destCidade} onChange={(e) => setDestCidade(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold mb-0.5">&nbsp;</label>
                  <input value={destUf} maxLength={2} onChange={(e) => setDestUf(e.target.value.toUpperCase())} className={optCls} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Green Section Row 2: Expedidor + | Local de Entrega + */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-[#E2E8E2] mb-3">
          <div className="border-r border-[#C8DEC8] pr-2 pb-2">
            <div className="bg-[#D5F0D5] px-2 py-1 text-[12px] font-bold text-[#14532D] border-b border-[#A7D5A7] mb-2 flex items-center gap-1.5">
              <span>Expedidor</span>
              <button
                type="button"
                onClick={() => setPickerTarget('exp')}
                className="w-4 h-4 bg-[#111] text-white text-[11px] font-bold inline-flex items-center justify-center rounded-[1px] cursor-pointer"
                title="Selecionar expedidor"
              >
                +
              </button>
            </div>
            <div className="px-2 space-y-1.5">
              <div className="flex items-end gap-1.5">
                <div className="w-[160px]">
                  <label className="block text-[11px] font-bold mb-0.5">CNPJ / CPF</label>
                  <input value={expDoc} onChange={(e) => setExpDoc(e.target.value)} className={optCls} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExpDoc(''); setExpNome(''); setExpEndereco(''); setExpCompl(''); setExpNum('');
                    setExpBairro(''); setExpCep(''); setExpCidade(''); setExpUf(''); setExpContato(''); setExpFone('');
                  }}
                  title="Limpar expedidor"
                  className="h-[24px] px-2 text-[11px] text-[#555] hover:text-red-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Nome</label>
                <input value={expNome} onChange={(e) => setExpNome(e.target.value)} className={optCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Endereço</label>
                <input value={expEndereco} onChange={(e) => setExpEndereco(e.target.value)} className={optCls} />
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Complemento</label>
                  <input value={expCompl} onChange={(e) => setExpCompl(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">Numero</label>
                  <input value={expNum} onChange={(e) => setExpNum(e.target.value)} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Bairro</label>
                  <input value={expBairro} onChange={(e) => setExpBairro(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">CEP</label>
                  <input value={expCep} onChange={(e) => setExpCep(e.target.value)} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Cidade</label>
                  <input value={expCidade} onChange={(e) => setExpCidade(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">UF</label>
                  <input value={expUf} maxLength={2} onChange={(e) => setExpUf(e.target.value.toUpperCase())} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Contato</label>
                  <input value={expContato} onChange={(e) => setExpContato(e.target.value)} className={optCls} />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Fone</label>
                  <input value={expFone} onChange={(e) => setExpFone(e.target.value)} className={optCls} />
                </div>
              </div>
            </div>
          </div>

          <div className="pb-2">
            <div className="bg-[#D5F0D5] px-2 py-1 text-[12px] font-bold text-[#14532D] border-b border-[#A7D5A7] mb-2 flex items-center gap-1.5">
              <span>Local de Entrega</span>
              <button
                type="button"
                onClick={() => setPickerTarget('ent')}
                className="w-4 h-4 bg-[#111] text-white text-[11px] font-bold inline-flex items-center justify-center rounded-[1px] cursor-pointer"
                title="Selecionar local de entrega"
              >
                +
              </button>
            </div>
            <div className="px-2 space-y-1.5">
              <div className="flex items-end gap-1.5">
                <div className="w-[160px]">
                  <label className="block text-[11px] font-bold mb-0.5">CNPJ / CPF</label>
                  <input value={entDoc} onChange={(e) => setEntDoc(e.target.value)} className={optCls} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEntDoc(''); setEntNome(''); setEntEndereco(''); setEntCompl(''); setEntNum('');
                    setEntBairro(''); setEntCep(''); setEntCidade(''); setEntUf(''); setEntContato(''); setEntFone('');
                  }}
                  title="Limpar local de entrega"
                  className="h-[24px] px-2 text-[11px] text-[#555] hover:text-red-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Nome</label>
                <input value={entNome} onChange={(e) => setEntNome(e.target.value)} className={optCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Endereço</label>
                <input value={entEndereco} onChange={(e) => setEntEndereco(e.target.value)} className={optCls} />
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Complemento</label>
                  <input value={entCompl} onChange={(e) => setEntCompl(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">Numero</label>
                  <input value={entNum} onChange={(e) => setEntNum(e.target.value)} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Bairro</label>
                  <input value={entBairro} onChange={(e) => setEntBairro(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">CEP</label>
                  <input value={entCep} onChange={(e) => setEntCep(e.target.value)} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-9">
                  <label className="block text-[11px] font-bold mb-0.5">Cidade</label>
                  <input value={entCidade} onChange={(e) => setEntCidade(e.target.value)} className={optCls} />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-bold mb-0.5">UF</label>
                  <input value={entUf} maxLength={2} onChange={(e) => setEntUf(e.target.value.toUpperCase())} className={optCls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Contato</label>
                  <input value={entContato} onChange={(e) => setEntContato(e.target.value)} className={optCls} />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Fone</label>
                  <input value={entFone} onChange={(e) => setEntFone(e.target.value)} className={optCls} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Notas Fiscais / Declarações */}
        <div className="border-t border-[#999] pt-2.5">
          <div className="text-[12px] font-bold text-[#111] mb-2">
            Notas Fiscais / Declarações relacionadas a esta emissão
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-bold mb-0.5">Chave NF-e (44 dígitos)</label>
              <input value={chaveNfe} onChange={(e) => setChaveNfe(e.target.value)} maxLength={44} className={`${whiteInputCls} font-mono`} placeholder="Opcional" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-0.5">Volumes</label>
              <input type="number" min={0} value={volumes} onChange={(e) => setVolumes(e.target.value)} className={whiteInputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-0.5">Peso (kg)</label>
              <input type="number" step="0.01" min={0} value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} className={whiteInputCls} />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold mb-0.5">Observações</label>
              <input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={whiteInputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="h-[28px] px-4 bg-[#0F2C4C] hover:bg-[#163A63] text-white border border-[#0B2038] text-[12px] font-bold rounded-[2px] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Emitindo...' : 'Emitir Coleta'}
            </button>
          </div>
        </div>
      </form>

      <PartyMiniPickerModal
        open={pickerTarget !== null}
        title="Selecionar Cliente / Parceiro"
        clients={data.clients}
        onSelect={(c) => {
          if (pickerTarget) applyClient(pickerTarget, c);
        }}
        onClose={() => setPickerTarget(null)}
      />

      {cotacaoModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#999] shadow-2xl w-full max-w-xl max-h-[75vh] flex flex-col">
            <div className="px-3 py-2 bg-[#F2F2F2] border-b border-[#CCC] flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#111]">Selecionar Cotação</span>
              <button type="button" onClick={() => setCotacaoModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              {data.cotacoes.length === 0 ? (
                <div className="p-6 text-center text-[11px] text-[#666]">Nenhuma cotação cadastrada.</div>
              ) : (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#F6F2E4] border-b border-[#C5C5C5] text-left">
                      <th className="px-2 py-1.5">Número</th>
                      <th className="px-2 py-1.5">Cliente</th>
                      <th className="px-2 py-1.5">Trecho</th>
                      <th className="px-2 py-1.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {data.cotacoes.map((c) => (
                      <tr key={c.id} onClick={() => applyCotacao(c)} className="hover:bg-[#E8F1FC] cursor-pointer">
                        <td className="px-2 py-1.5 font-mono font-bold">{c.numero}</td>
                        <td className="px-2 py-1.5">{c.clienteNome}</td>
                        <td className="px-2 py-1.5">{c.origem} → {c.destino}</td>
                        <td className="px-2 py-1.5 uppercase">{c.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 138 - Lista de Coletas (image_302a19f3.png)
// -----------------------------------------------------------------------------
export function ListaColetasView({
  data,
  title = '138 - Lista de Coletas',
  auditMode = false,
  copyMode = false,
  onRefresh,
  onNotify,
  onOpenEmitir,
  onCopyColeta,
}: {
  data: TmsDataState;
  title?: string;
  auditMode?: boolean;
  copyMode?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onOpenEmitir: () => void;
  onCopyColeta?: (c: Coleta) => void;
}) {
  const today = todayISO();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODAS');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState(today);
  const [veiculoFilter, setVeiculoFilter] = useState('TODOS');
  const [ufFilter, setUfFilter] = useState('TODAS');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printColeta, setPrintColeta] = useState<Coleta | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Coleta | null>(null);
  const [canceling, setCanceling] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.coletas.filter((c) => {
      if (statusFilter !== 'TODAS') {
        if (statusFilter === 'FINALIZADA' && c.status !== 'coletada') return false;
        if (statusFilter === 'PENDENTE' && c.status !== 'pendente' && c.status !== 'agendada') return false;
        if (statusFilter === 'EM_ROTA' && c.status !== 'em_rota') return false;
        if (statusFilter === 'CANCELADA' && c.status !== 'cancelada') return false;
      }
      if (dataInicial && c.dataColeta < dataInicial) return false;
      if (dataFinal && c.dataColeta > dataFinal) return false;
      if (veiculoFilter !== 'TODOS' && c.veiculoPlaca !== veiculoFilter) return false;
      if (ufFilter !== 'TODAS' && !c.cidadeUf.toUpperCase().endsWith(ufFilter)) return false;
      if (!q) return true;
      return (
        c.numero.toLowerCase().includes(q) ||
        c.solicitante.toLowerCase().includes(q) ||
        (c.destinatario ?? '').toLowerCase().includes(q) ||
        c.endereco.toLowerCase().includes(q) ||
        (c.chaveNfe ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.coletas, search, statusFilter, dataInicial, dataFinal, veiculoFilter, ufFilter]);

  const counts = useMemo(() => {
    let finalizada = 0;
    let noPrazo = 0;
    let h24 = 0;
    let mesmoDia = 0;
    filtered.forEach((c) => {
      if (c.status === 'coletada') finalizada += 1;
      else if (c.dataColeta === today) mesmoDia += 1;
      else if (c.dataColeta > today) noPrazo += 1;
      else h24 += 1;
    });
    return { finalizada, noPrazo, h24, mesmoDia };
  }, [filtered, today]);

  const totalVolumes = filtered.reduce((s, c) => s + (c.volumes || 0), 0);
  const totalPeso = filtered.reduce((s, c) => s + (c.pesoKg || 0), 0);

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? filtered.map((c) => c.id) : []);
  };
  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleFinalizeSelected = async () => {
    if (selectedIds.length === 0) {
      onNotify('Selecione ao menos uma coleta para finalizar.', 'error');
      return;
    }
    const eligible = data.coletas.filter(
      (c) => selectedIds.includes(c.id) && c.status !== 'coletada' && c.status !== 'cancelada',
    );
    if (eligible.length === 0) {
      onNotify('As coletas selecionadas já estão finalizadas ou canceladas.');
      setSelectedIds([]);
      return;
    }
    try {
      await Promise.all(
        eligible.map((c) => updateRecord('coletas', c.id, { status: 'coletada' })),
      );
      await onRefresh();
      setSelectedIds([]);
      onNotify(`${eligible.length} coleta(s) marcada(s) como Coletada / Finalizada.`);
    } catch {
      onNotify('Erro ao atualizar status das coletas.', 'error');
    }
  };

  const handlePrintSelected = () => {
    const target = data.coletas.find((c) => selectedIds.includes(c.id)) ?? filtered[0];
    if (!target) {
      onNotify('Nenhuma coleta disponível para impressão.', 'error');
      return;
    }
    setPrintColeta(target);
  };

  const handleRequestCancelSelected = () => {
    if (selectedIds.length !== 1) {
      onNotify('Selecione exatamente uma coleta para cancelar.', 'error');
      return;
    }
    const target = data.coletas.find((c) => c.id === selectedIds[0]);
    if (!target) return;
    const lock = getColetaCancelLock(target, data.minutas, data.manifestos);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      return;
    }
    setCancelTarget(target);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const lock = getColetaCancelLock(cancelTarget, data.minutas, data.manifestos);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      setCancelTarget(null);
      return;
    }
    setCanceling(true);
    try {
      await updateRecord('coletas', cancelTarget.id, { status: 'cancelada' });
      await onRefresh();
      setSelectedIds((prev) => prev.filter((id) => id !== cancelTarget.id));
      onNotify(`Coleta ${cancelTarget.numero} cancelada com sucesso.`);
      setCancelTarget(null);
    } catch {
      onNotify('Erro ao cancelar coleta.', 'error');
    } finally {
      setCanceling(false);
    }
  };

  const singleSelected =
    selectedIds.length === 1 ? data.coletas.find((c) => c.id === selectedIds[0]) ?? null : null;
  const singleSelectedLock = singleSelected
    ? getColetaCancelLock(singleSelected, data.minutas, data.manifestos)
    : null;

  const handleCopyAction = (c: Coleta) => {
    if (onCopyColeta) {
      onCopyColeta(c);
      return;
    }
    void copyTextToClipboard(`${c.numero} | ${c.solicitante} | ${c.endereco} - ${c.cidadeUf}`);
    onNotify(`Pedido ${c.numero} copiado.`);
  };

  const auditSummary = useMemo(() => {
    let atrasadas = 0;
    let semNfe = 0;
    let semPlaca = 0;
    let bloqueadas = 0;
    filtered.forEach((c) => {
      if (c.status !== 'coletada' && c.status !== 'cancelada' && c.dataColeta < today) atrasadas += 1;
      if (!c.chaveNfe?.trim()) semNfe += 1;
      if (!c.veiculoPlaca?.trim()) semPlaca += 1;
      if (getColetaCancelLock(c, data.minutas, data.manifestos).locked) bloqueadas += 1;
    });
    return { atrasadas, semNfe, semPlaca, bloqueadas };
  }, [filtered, today, data.minutas, data.manifestos]);

  return (
    <div className="space-y-2 text-[#222]">
      {auditMode && (
        <div className="bg-[#FFFBEB] border border-[#F59E0B] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78350F]">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D97706]" />
            Auditoria de Coletas (663): verificação automática de atrasos, NF-e, placa e travas de cancelamento.
          </span>
          <div className="flex flex-wrap gap-2 font-mono text-[10px]">
            <span className="px-1.5 py-0.5 bg-red-100 border border-red-300 text-red-800">Atrasadas: {auditSummary.atrasadas}</span>
            <span className="px-1.5 py-0.5 bg-amber-100 border border-amber-300 text-amber-900">Sem NF-e: {auditSummary.semNfe}</span>
            <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 text-slate-800">Sem Placa: {auditSummary.semPlaca}</span>
            <span className="px-1.5 py-0.5 bg-blue-100 border border-blue-300 text-blue-900">Travadas: {auditSummary.bloqueadas}</span>
          </div>
        </div>
      )}

      {copyMode && (
        <div className="bg-[#EFF6FF] border border-[#60A5FA] px-3 py-1.5 flex items-center gap-2 text-[11px] text-[#1E3A8A] font-semibold">
          <Copy className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          Modo Copiar Coleta (473): clique no ícone de cópia de qualquer registro para abrir o formulário 137 já pré-preenchido.
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-2 items-stretch">
        {/* Left compact filter card */}
        <div className="flex-1 bg-white border border-[#C8C8C8] p-2.5">
          <div className="flex items-center justify-between border-b border-dotted border-[#888] pb-1 mb-2">
            <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
            <button
              type="button"
              onClick={onOpenEmitir}
              className="h-[22px] px-2 bg-[#F5F5F5] border border-[#BDBDBD] text-[10px] font-bold hover:bg-[#EAEAEA] cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              137 - Emitir Coleta
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-[190px]">
              <label className="block text-[10px] font-bold mb-0.5">Cliente / Coleta / NF-e</label>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className={whiteInputCls} />
            </div>
            <div className="w-[96px]">
              <label className="block text-[10px] font-bold mb-0.5">Veículo</label>
              <select value={veiculoFilter} onChange={(e) => setVeiculoFilter(e.target.value)} className={selCls}>
                <option value="TODOS">TODOS</option>
                {data.vehicles.map((v) => (
                  <option key={v.id} value={v.placa}>{v.placa}</option>
                ))}
              </select>
            </div>
            <div className="w-[70px]">
              <label className="block text-[10px] font-bold mb-0.5">UF</label>
              <select value={ufFilter} onChange={(e) => setUfFilter(e.target.value)} className={selCls}>
                <option value="TODAS">TODAS</option>
                {Array.from(new Set(data.coletas.map((c) => c.cidadeUf.slice(-2).toUpperCase()).filter(Boolean))).map((uf) => (
                  <option key={uf} value={uf}>{uf}</option>
                ))}
              </select>
            </div>
            <div className="w-[104px]">
              <label className="block text-[10px] font-bold mb-0.5">Situação</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selCls}>
                <option value="TODAS">TODAS</option>
                <option value="PENDENTE">PENDENTE</option>
                <option value="EM_ROTA">EM ROTA</option>
                <option value="FINALIZADA">FINALIZADA</option>
                <option value="CANCELADA">CANCELADA</option>
              </select>
            </div>
            <div className="w-[118px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Inicial</label>
              <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className={reqCls} />
            </div>
            <div className="w-[118px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Final</label>
              <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className={reqCls} />
            </div>
            {(dataInicial || dataFinal) && (
              <button
                type="button"
                onClick={() => {
                  setDataInicial('');
                  setDataFinal('');
                }}
                title="Exibir todas as datas (inclusive agendamentos futuros)"
                className="h-[24px] px-2 bg-white border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer"
              >
                Todas
              </button>
            )}
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[11px] font-bold hover:bg-[#E5E7EB] cursor-pointer inline-flex items-center gap-1"
            >
              <Search className="w-3 h-3" />
              Pesquisar
            </button>
          </div>
        </div>

        {/* Right action strip */}
        <div className="flex flex-wrap lg:flex-col gap-1 justify-end shrink-0 lg:w-[132px]">
          <button
            type="button"
            onClick={handlePrintSelected}
            className="h-[26px] px-2 bg-white border border-[#999] hover:bg-[#F3F4F6] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Printer className="w-3 h-3 text-[#333]" />
            Etiqueta
          </button>
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="h-[26px] px-2 bg-white border border-[#2563EB] text-[#1D4ED8] hover:bg-[#EFF6FF] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <MapPin className="w-3 h-3" />
            Mapa Coletas
          </button>
          <button
            type="button"
            onClick={() => void handleFinalizeSelected()}
            className="h-[26px] px-2 bg-[#E6F4EA] border border-[#16A34A] text-[#15803D] hover:bg-[#DCFCE7] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <CheckCircle2 className="w-3 h-3" />
            Finalizada
          </button>
          <button
            type="button"
            disabled={!singleSelected || Boolean(singleSelectedLock?.locked)}
            title={
              !singleSelected
                ? 'Selecione 1 coleta para cancelar'
                : singleSelectedLock?.locked
                  ? singleSelectedLock.reason
                  : 'Cancelar coleta selecionada'
            }
            onClick={handleRequestCancelSelected}
            className="h-[26px] px-2 bg-white border border-[#DC2626] text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-45 text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Ban className="w-3 h-3" />
            Cancelar
          </button>
        </div>
      </div>

      {/* Cream ERP Data Grid */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[820px]">
          <thead>
            <tr className="bg-[#F6F2E4] text-[#333] border-b border-[#B0B0B0] font-bold text-[10px]">
              <th className="w-7 py-1.5 px-1 border-r border-[#D6D2C4]">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onChange={(e) => toggleAll(e.target.checked)}
                />
              </th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">COLETA</th>
              <th className="px-1 py-1.5 text-center border-r border-[#D6D2C4] w-7">IMP</th>
              <th className="px-1.5 py-1.5 text-left border-r border-[#D6D2C4]">BASE</th>
              <th className="px-1.5 py-1.5 text-right border-r border-[#D6D2C4]">VOL</th>
              <th className="px-1.5 py-1.5 text-right border-r border-[#D6D2C4]">PESO</th>
              <th className="px-1.5 py-1.5 text-center border-r border-[#D6D2C4]">PREV.</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">LOCAL DE COLETA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">ENDEREÇO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              {auditMode && (
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">AUDITORIA</th>
              )}
              <th className="px-2 py-1.5 text-center">AÇÕES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8D8D8]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={auditMode ? 12 : 11} className="py-8 text-center text-[#666]">
                  Nenhuma coleta encontrada para os filtros aplicados.
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const isDone = c.status === 'coletada';
                const isCanceled = c.status === 'cancelada';
                const isLate = !isDone && !isCanceled && c.dataColeta < today;
                const isToday = !isDone && !isCanceled && c.dataColeta === today;
                const lock = getColetaCancelLock(c, data.minutas, data.manifestos);
                const rowCls = isCanceled
                  ? 'bg-[#F3F4F6] text-[#6B7280] line-through'
                  : isDone
                    ? 'bg-[#DFF2E1] text-[#14532D]'
                    : isLate
                      ? 'bg-[#FEE2E2] text-[#7F1D1D]'
                      : isToday
                        ? 'bg-[#E3F2FD] text-[#111]'
                        : 'bg-white text-[#222]';
                return (
                  <tr key={c.id} className={`${rowCls} hover:brightness-95`}>
                    <td className="text-center py-1 border-r border-[#D8D8D8]/70">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleOne(c.id)}
                      />
                    </td>
                    <td className="px-2 py-1 font-mono font-bold border-r border-[#D8D8D8]/70 whitespace-nowrap">
                      {c.numero}
                    </td>
                    <td className="text-center py-1 border-r border-[#D8D8D8]/70">
                      <button
                        type="button"
                        onClick={() => setPrintColeta(c)}
                        className="cursor-pointer hover:text-[#0F2C4C]"
                        title="Imprimir romaneio"
                      >
                        <Printer className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                    <td className="px-1.5 py-1 border-r border-[#D8D8D8]/70 whitespace-nowrap">
                      {c.filialInclusao || 'MATRIZ'}
                    </td>
                    <td className="px-1.5 py-1 text-right font-mono border-r border-[#D8D8D8]/70">
                      {c.volumes}
                    </td>
                    <td className="px-1.5 py-1 text-right font-mono border-r border-[#D8D8D8]/70 whitespace-nowrap">
                      {formatKg(c.pesoKg)}
                    </td>
                    <td className="px-1.5 py-1 text-center font-mono border-r border-[#D8D8D8]/70 whitespace-nowrap">
                      {formatDateBR(c.dataColeta)}
                    </td>
                    <td className="px-2 py-1 font-semibold border-r border-[#D8D8D8]/70 max-w-[180px] truncate" title={c.solicitante}>
                      {c.solicitante}
                    </td>
                    <td className="px-2 py-1 border-r border-[#D8D8D8]/70 max-w-[200px] truncate" title={`${c.endereco} — ${c.cidadeUf}`}>
                      {c.endereco} — {c.cidadeUf}
                    </td>
                    <td className="px-2 py-1 border-r border-[#D8D8D8]/70 max-w-[150px] truncate" title={c.destinatario || c.destino || ''}>
                      {c.destinatario || c.destino || '—'}
                    </td>
                    {auditMode && (
                      <td className="px-2 py-1 border-r border-[#D8D8D8]/70 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1 text-[9px] font-bold">
                          {isLate && <span className="px-1 bg-red-200 text-red-900 rounded-[1px]">ATRASADA</span>}
                          {!c.chaveNfe?.trim() && <span className="px-1 bg-amber-100 text-amber-900 rounded-[1px]">SEM NF-e</span>}
                          {!c.veiculoPlaca?.trim() && <span className="px-1 bg-slate-200 text-slate-800 rounded-[1px]">SEM PLACA</span>}
                          {lock.locked ? (
                            <span className="px-1 bg-blue-100 text-blue-900 rounded-[1px] inline-flex items-center gap-0.5" title={lock.reason}>
                              <Lock className="w-2.5 h-2.5" /> TRAVADA
                            </span>
                          ) : (
                            <span className="px-1 bg-emerald-100 text-emerald-800 rounded-[1px]">LIBERADA</span>
                          )}
                        </div>
                      </td>
                    )}
                    <td className="text-center py-1 whitespace-nowrap px-1.5">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyAction(c)}
                          title={onCopyColeta ? 'Copiar p/ nova coleta (137)' : 'Copiar pedido'}
                          className={`px-1 py-0.5 rounded-[2px] cursor-pointer inline-flex items-center gap-0.5 text-[10px] font-bold ${
                            copyMode
                              ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                              : 'hover:text-[#0F2C4C]'
                          }`}
                        >
                          <Copy className="w-3 h-3 inline" />
                          {copyMode && <span>Copiar</span>}
                        </button>
                        {!isCanceled && (
                          <button
                            type="button"
                            disabled={lock.locked}
                            onClick={() => setCancelTarget(c)}
                            title={lock.locked ? lock.reason : `Cancelar coleta ${c.numero}`}
                            className="p-0.5 text-[#B91C1C] hover:bg-red-100 rounded-[2px] disabled:opacity-35 cursor-pointer"
                          >
                            {lock.locked ? <Lock className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Footer totals & status badges */}
        <div className="bg-[#F7F7F7] border-t border-[#B0B0B0] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
          <div className="flex items-center gap-4 font-mono">
            <span>VOL: {totalVolumes}</span>
            <span>PESO: {formatKg(totalPeso)}</span>
            <span>TOTAL COLETAS: {filtered.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="px-2 py-0.5 bg-[#DFF2E1] border border-[#16A34A] text-[#14532D]">
              Finalizada : {counts.finalizada}
            </span>
            <span className="px-2 py-0.5 bg-white border border-[#999]">
              No prazo : {counts.noPrazo}
            </span>
            <span className="px-2 py-0.5 bg-[#FEF08A] border border-[#CA8A04]">
              24 Horas : {counts.h24}
            </span>
            <span className="px-2 py-0.5 bg-[#BFDBFE] border border-[#2563EB]">
              Mesmo dia : {counts.mesmoDia}
            </span>
          </div>
        </div>
      </div>

      {cancelTarget && (
        <div className="fixed inset-0 z-[95] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#999] shadow-2xl w-full max-w-sm">
            <div className="px-3 py-2 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#991B1B]">
                Cancelar Coleta {cancelTarget.numero}
              </span>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="cursor-pointer text-[#666] hover:text-[#111]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 text-[11px] text-[#333] space-y-2">
              <p>
                Confirma o cancelamento da coleta <strong>{cancelTarget.numero}</strong> ({cancelTarget.solicitante})?
              </p>
              <p className="text-[10px] text-[#666]">
                Apenas coletas sem vínculo em documentos ou viagens podem ser canceladas.
              </p>
            </div>
            <div className="px-3 py-2 bg-[#F9FAFB] border-t border-[#E5E7EB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="h-[26px] px-3 bg-white border border-[#BDBDBD] text-[11px] font-bold hover:bg-[#F3F4F6] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={canceling}
                onClick={() => void handleConfirmCancel()}
                className="h-[26px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
              >
                {canceling ? 'Cancelando...' : 'Confirmar Cancelamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {printColeta && (
        <RomaneioColetaModal
          open
          coleta={printColeta}
          workspace={data.workspace}
          onClose={() => setPrintColeta(null)}
        />
      )}

      {mapOpen && (
        <div className="fixed inset-0 z-[90] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#999] shadow-2xl w-full max-w-lg max-h-[75vh] flex flex-col">
            <div className="px-3 py-2 bg-[#F2F2F2] border-b border-[#CCC] flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#111]">Mapa de Coletas (por Cidade/UF)</span>
              <button type="button" onClick={() => setMapOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3 overflow-y-auto space-y-2 text-[11px]">
              {filtered.map((c) => (
                <div key={c.id} className="border border-[#D5D5D5] p-2 bg-[#FAFAFA] flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">{c.numero} — {c.solicitante}</div>
                    <div className="text-[#444]">{c.endereco} ({c.cidadeUf})</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 283 - Agendamento de Coletas Automáticas (image_77f7ed75.png)
// -----------------------------------------------------------------------------
export function AgendamentoColetasView({
  data,
  onRefresh,
  onNotify,
  onOpenEmitir,
}: {
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onOpenEmitir: () => void;
}) {
  const [search, setSearch] = useState('');
  const [dataInicial, setDataInicial] = useState(todayISO());
  const [dataFinal, setDataFinal] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<'habilitadas' | 'desabilitadas' | 'todas'>('habilitadas');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.coletas.filter((c) => {
      if (statusFiltro === 'habilitadas' && c.status === 'cancelada') return false;
      if (statusFiltro === 'desabilitadas' && c.status !== 'cancelada') return false;
      if (dataInicial && c.dataColeta < dataInicial && statusFiltro === 'todas') return false;
      if (dataFinal && c.dataColeta > dataFinal) return false;
      if (!q) return true;
      return (
        c.solicitante.toLowerCase().includes(q) ||
        c.endereco.toLowerCase().includes(q) ||
        c.numero.toLowerCase().includes(q)
      );
    });
  }, [data.coletas, search, dataInicial, dataFinal, statusFiltro]);

  const handleBulkStatus = async (next: 'agendada' | 'cancelada' | 'pendente') => {
    if (selectedIds.length === 0) {
      onNotify('Selecione ao menos um agendamento.', 'error');
      return;
    }
    const candidates = data.coletas.filter(
      (c) => selectedIds.includes(c.id) && c.status !== next && c.status !== 'coletada',
    );
    const eligible =
      next === 'cancelada'
        ? candidates.filter((c) => !getColetaCancelLock(c, data.minutas, data.manifestos).locked)
        : candidates;
    const blockedCount = candidates.length - eligible.length;
    if (eligible.length === 0) {
      onNotify(
        blockedCount > 0
          ? 'As coletas selecionadas já estão em trânsito ou vinculadas a documento/viagem e não podem ser canceladas.'
          : 'Nenhuma coleta elegível para essa alteração de status.',
        blockedCount > 0 ? 'error' : 'success',
      );
      setSelectedIds([]);
      return;
    }
    try {
      await Promise.all(eligible.map((c) => updateRecord('coletas', c.id, { status: next })));
      await onRefresh();
      setSelectedIds([]);
      onNotify(
        next === 'cancelada'
          ? `${eligible.length} coleta(s) desabilitada(s).${blockedCount > 0 ? ` ${blockedCount} protegida(s) (em trânsito/vinculada).` : ''}`
          : next === 'agendada'
            ? `${eligible.length} coleta(s) habilitada(s).`
            : `${eligible.length} coleta(s) gerada(s) como pendentes.`,
      );
    } catch {
      onNotify('Erro ao atualizar agendamentos.', 'error');
    }
  };

  const handleExport = () => {
    exportToCsv(
      'agendamentos_coleta.csv',
      ['Base', 'Data', 'Janela', 'Local de Coleta', 'Endereço', 'Serviço', 'Status'],
      filtered.map((c) => [
        c.filialInclusao || 'MATRIZ',
        formatDateBR(c.dataColeta),
        c.janela || '08:00-18:00',
        c.solicitante,
        `${c.endereco} - ${c.cidadeUf}`,
        c.servico || 'RODOVIÁRIO',
        c.status.toUpperCase(),
      ]),
    );
  };

  return (
    <div className="space-y-2 text-[#222]">
      <div className="flex flex-col xl:flex-row gap-2 items-stretch">
        <div className="flex-1 bg-white border border-[#C8C8C8] p-3">
          <div className="border-b border-dotted border-[#888] pb-1 mb-2">
            <h2 className="text-[13px] font-bold text-[#111]">283 - Agendamento de Coletas Automáticas</h2>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-[210px]">
              <label className="block text-[10px] font-bold mb-0.5">Base responsável / Fantasia</label>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className={whiteInputCls} />
            </div>
            <div className="w-[125px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Inicial</label>
              <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className={reqCls} />
            </div>
            <div className="w-[125px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Final</label>
              <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className={reqCls} />
            </div>
            <div className="w-[130px]">
              <label className="block text-[10px] font-bold mb-0.5">Filtro Status</label>
              <select
                value={statusFiltro}
                onChange={(e) => setStatusFiltro(e.target.value as 'habilitadas' | 'desabilitadas' | 'todas')}
                className={selCls}
              >
                <option value="habilitadas">Habilitadas</option>
                <option value="desabilitadas">Desabilitadas</option>
                <option value="todas">Todas</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-[24px] px-3 bg-[#F3F4F6] border border-[#999] text-[11px] font-bold hover:bg-[#E5E7EB] cursor-pointer"
            >
              Pesquisar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="h-[38px] px-3 bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold hover:bg-[#F0FDF4] cursor-pointer inline-flex items-center gap-1"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => void handleBulkStatus('cancelada')}
            className="h-[38px] px-3 bg-white border border-[#DC2626] text-[#B91C1C] text-[11px] font-bold hover:bg-[#FEF2F2] cursor-pointer inline-flex items-center gap-1"
          >
            <Lock className="w-3.5 h-3.5" />
            Desabilitar Coleta
          </button>
          <button
            type="button"
            onClick={() => void handleBulkStatus('agendada')}
            className="h-[38px] px-3 bg-white border border-[#2563EB] text-[#1D4ED8] text-[11px] font-bold hover:bg-[#EFF6FF] cursor-pointer inline-flex items-center gap-1"
          >
            <Unlock className="w-3.5 h-3.5" />
            Habilitar Coleta
          </button>
          <button
            type="button"
            onClick={onOpenEmitir}
            className="h-[38px] px-3 bg-white border border-[#059669] text-[#047857] text-[11px] font-bold hover:bg-[#ECFDF5] cursor-pointer inline-flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            Gerar Coleta
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[900px]">
          <thead>
            <tr className="bg-[#F6F2E4] text-[#333] border-b border-[#B0B0B0] font-bold text-[10px]">
              <th className="w-7 py-1.5 px-1 border-r border-[#D6D2C4]">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((c) => c.id) : [])}
                />
              </th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">BASE</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">DATA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">JANELA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">LOCAL DE COLETA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">ENDEREÇO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">SERVIÇO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">RESPONSÁVEL</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">OBSERVAÇÃO</th>
              <th className="px-2 py-1.5 text-center">STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-6 text-left px-3 text-[#444]">
                  Para inserir novos agendamentos acesse <strong>137 - Emitir Coleta</strong>.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.id} className="hover:bg-[#F3F8FD]">
                  <td className="text-center py-1.5 border-r border-[#EAEAEA]">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(c.id)}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                        )
                      }
                    />
                  </td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{c.filialInclusao || 'MATRIZ'}</td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{formatDateBR(c.dataColeta)}</td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{c.janela || '08:00 - 18:00'}</td>
                  <td className="px-2 py-1.5 font-semibold border-r border-[#EAEAEA]">{c.solicitante}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{c.endereco} - {c.cidadeUf}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{c.servico || 'RODOVIÁRIO'}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{c.contatoNome || 'Central'}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{c.observacoes || '—'}</td>
                  <td className="px-2 py-1.5 text-center">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold border ${
                        c.status === 'cancelada'
                          ? 'bg-red-50 text-red-700 border-red-300'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      }`}
                    >
                      {c.status === 'cancelada' ? 'DESABILITADA' : 'HABILITADA'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

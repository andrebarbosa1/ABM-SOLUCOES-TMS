import React, { useMemo, useState } from 'react';
import {
  Plus,
  ArrowRight,
  Trash2,
  Eye,
  Send,
  PackagePlus,
  CheckCircle2,
  Copy,
  Printer,
  MessageCircle,
  Mail,
  ExternalLink,
  MapPin,
  Phone,
  Calendar,
} from 'lucide-react';
import {
  APPROVAL_CHANNEL_LABEL,
  COTACAO_STATUS_META,
  UFS,
  buildCotacaoApprovalUrl,
  buildQuoteMailtoUrl,
  buildQuoteWhatsAppUrl,
  calculateFreight,
  clampNum,
  clampStr,
  formatBRL,
  formatDateBR,
  formatKg,
  generateApprovalToken,
  generateDocId,
  mapJanelaColetaToHorario,
  nextCotacaoNumero,
  todayISO,
} from '../../lib/tmsUtils';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import {
  createColetaFromCotacao,
  createRecord,
  deleteRecord,
  updateRecord,
} from '../../lib/tmsService';
import {
  Cotacao,
  CotacaoApprovalChannel,
  MinutaPrefill,
  ModalType,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import { CotacaoApprovalModal } from '../CotacaoApprovalModal';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

export function CotacoesScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  onConvertToMinuta,
  onNavigate,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onConvertToMinuta: (prefill: MinutaPrefill) => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [clienteId, setClienteId] = useState('');
  const [clienteNome, setClienteNome] = useState('');
  const [clienteTelefone, setClienteTelefone] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [enderecoColeta, setEnderecoColeta] = useState('');
  const [dataColetaPreferida, setDataColetaPreferida] = useState(todayISO());
  const [janelaColeta, setJanelaColeta] = useState<'Manhã' | 'Tarde'>('Manhã');
  const [modal, setModal] = useState<ModalType>('rodoviario');
  const [origem, setOrigem] = useState('São Paulo / SP');
  const [destino, setDestino] = useState('Porto Alegre / RS');
  const [pesoKg, setPesoKg] = useState('180');
  const [cubagemM3, setCubagemM3] = useState('0.8');
  const [valorNota, setValorNota] = useState('15000');
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);

  // Modals: Ver / Enviar / Gerar Pedido de Coleta / Preview Aprovação do Cliente
  const [viewCotacao, setViewCotacao] = useState<Cotacao | null>(null);
  const [sendCotacao, setSendCotacao] = useState<Cotacao | null>(null);
  const [manualColetaCotacao, setManualColetaCotacao] = useState<Cotacao | null>(null);
  const [confirmDataColeta, setConfirmDataColeta] = useState(todayISO());
  const [confirmJanela, setConfirmJanela] = useState<'Manhã' | 'Tarde'>('Manhã');
  const [confirmEndereco, setConfirmEndereco] = useState('');
  const [creatingColeta, setCreatingColeta] = useState(false);
  const [previewApproval, setPreviewApproval] = useState<Cotacao | null>(null);

  const compRodo = useMemo(
    () =>
      calculateFreight({
        modal: 'rodoviario',
        pesoKg: Number(pesoKg) || 0,
        cubagemM3: Number(cubagemM3) || 0,
        valorNota: Number(valorNota) || 0,
      }),
    [pesoKg, cubagemM3, valorNota],
  );

  const compAereo = useMemo(
    () =>
      calculateFreight({
        modal: 'aereo',
        pesoKg: Number(pesoKg) || 0,
        cubagemM3: Number(cubagemM3) || 0,
        valorNota: Number(valorNota) || 0,
      }),
    [pesoKg, cubagemM3, valorNota],
  );

  const activeCalc = modal === 'aereo' ? compAereo : compRodo;

  const resetForm = () => {
    setClienteId('');
    setClienteNome('');
    setClienteTelefone('');
    setClienteEmail('');
    setEnderecoColeta('');
    setDataColetaPreferida(todayISO());
    setJanelaColeta('Manhã');
    setModal('rodoviario');
    setOrigem('São Paulo / SP');
    setDestino('Porto Alegre / RS');
    setPesoKg('180');
    setCubagemM3('0.8');
    setValorNota('15000');
    setObservacoes('');
  };

  const handleClienteChange = (value: string) => {
    setClienteNome(value);
    const trimmed = value.trim().toLowerCase();
    const matched = data.clients.find(
      (cl) =>
        cl.razaoSocial.trim().toLowerCase() === trimmed ||
        (cl.nomeFantasia && cl.nomeFantasia.trim().toLowerCase() === trimmed),
    );
    if (matched) {
      setClienteId(matched.id);
      if (matched.endereco) {
        setEnderecoColeta(matched.endereco);
      }
      if (matched.cidade && matched.uf) {
        setOrigem(`${matched.cidade} / ${matched.uf}`);
      }
      if (matched.telefone) setClienteTelefone(matched.telefone);
      if (matched.email) setClienteEmail(matched.email);
    } else {
      setClienteId('');
    }
  };

  const handleSave = async (targetStatus: 'rascunho' | 'enviada') => {
    if (!clienteNome.trim()) {
      onNotify('Informe o nome do cliente.', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('COT');
      const numero = nextCotacaoNumero(data.cotacoes);
      const tokenAprovacao = generateApprovalToken();
      const payloadData = {
        numero,
        clienteId: clampStr(clienteId, 128),
        clienteNome: clampStr(clienteNome, 140),
        clienteTelefone: clampStr(clienteTelefone, 30),
        clienteEmail: clampStr(clienteEmail, 120),
        enderecoColeta: clampStr(enderecoColeta, 200),
        dataColetaPreferida: clampStr(dataColetaPreferida || todayISO(), 20),
        janelaColeta,
        modal,
        origem: clampStr(origem, 90),
        destino: clampStr(destino, 90),
        pesoKg: clampNum(pesoKg, 500000),
        cubagemM3: clampNum(cubagemM3, 1000),
        pesoTaxado: activeCalc.pesoTaxado,
        valorNota: clampNum(valorNota, 100000000),
        valorFrete: activeCalc.total,
        prazoDias: activeCalc.prazoDias,
        status: targetStatus,
        tokenAprovacao,
        coletaId: '',
        coletaNumero: '',
        aprovadoPorCanal: '' as const,
        observacoes: clampStr(observacoes, 400),
      };

      await createRecord('cotacoes', id, uid, payloadData);
      const createdObj: Cotacao = { id, ownerId: uid, ...payloadData };
      setModalOpen(false);
      resetForm();
      await onRefresh();

      if (targetStatus === 'enviada') {
        setSendCotacao(createdObj);
        onNotify(`Cotação ${numero} salva e pronta para envio ao cliente.`);
      } else {
        onNotify(`Rascunho ${numero} salvo.`);
      }
    } catch {
      onNotify('Erro ao salvar cotação.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSend = async (c: Cotacao) => {
    const token = c.tokenAprovacao || generateApprovalToken();
    const shouldUpdateStatus = c.status === 'rascunho' || c.status === 'em_analise';
    if (!c.tokenAprovacao || shouldUpdateStatus) {
      try {
        await updateRecord('cotacoes', c.id, {
          status: shouldUpdateStatus ? 'enviada' : c.status,
          tokenAprovacao: token,
        });
        await onRefresh();
      } catch {
        onNotify('Não foi possível preparar o link de envio.', 'error');
        return;
      }
    }
    setSendCotacao({
      ...c,
      status: shouldUpdateStatus ? 'enviada' : c.status,
      tokenAprovacao: token,
    });
  };

  const handleOpenManualColeta = (c: Cotacao) => {
    setManualColetaCotacao(c);
    setConfirmDataColeta(c.dataColetaPreferida || todayISO());
    setConfirmJanela(c.janelaColeta?.toLowerCase().includes('tard') ? 'Tarde' : 'Manhã');
    setConfirmEndereco(c.enderecoColeta || '');
  };

  const handleConfirmManualColeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualColetaCotacao) return;
    if (!confirmEndereco.trim()) {
      onNotify('Confirme o endereço de coleta.', 'error');
      return;
    }
    setCreatingColeta(true);
    try {
      const seqCol = data.workspace?.proximoColeta ?? 1001;
      const matchedCli = data.clients.find(
        (cl) =>
          (manualColetaCotacao.clienteId && cl.id === manualColetaCotacao.clienteId) ||
          cl.razaoSocial.trim().toLowerCase() === manualColetaCotacao.clienteNome.trim().toLowerCase(),
      );
      const { coletaNumero } = await createColetaFromCotacao({
        uid,
        cotacao: manualColetaCotacao,
        nextColetaSeq: seqCol,
        canal: 'manual',
        dataColeta: confirmDataColeta,
        janelaColeta: confirmJanela,
        enderecoColeta: confirmEndereco,
        solicitanteDoc: matchedCli?.documento || '',
      });
      setManualColetaCotacao(null);
      void onRefresh();
      onNotify(`Coleta ${coletaNumero} criada a partir da cotação ${manualColetaCotacao.numero}!`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao gerar pedido de coleta.'), 'error');
    } finally {
      setCreatingColeta(false);
    }
  };

  const handleApproveFromPreview = async (
    c: Cotacao,
    canal: CotacaoApprovalChannel,
  ): Promise<{ coletaNumero: string } | null> => {
    setCreatingColeta(true);
    try {
      const seqCol = data.workspace?.proximoColeta ?? 1001;
      const matchedCli = data.clients.find(
        (cl) =>
          (c.clienteId && cl.id === c.clienteId) ||
          cl.razaoSocial.trim().toLowerCase() === c.clienteNome.trim().toLowerCase(),
      );
      const { coletaId, coletaNumero } = await createColetaFromCotacao({
        uid,
        cotacao: c,
        nextColetaSeq: seqCol,
        canal,
        solicitanteDoc: matchedCli?.documento || '',
      });
      const updatedCot: Cotacao = {
        ...c,
        status: 'coleta_gerada',
        coletaId,
        coletaNumero,
        aprovadoPorCanal: canal,
      };
      setPreviewApproval(updatedCot);
      setViewCotacao((prev) => (prev && prev.id === c.id ? updatedCot : prev));
      void onRefresh();
      onNotify(
        `Nova coleta gerada! ${coletaNumero} (Cotação ${c.numero} aprovada por ${APPROVAL_CHANNEL_LABEL[canal]}).`,
      );
      return { coletaNumero };
    } catch (err) {
      onNotify(
        formatFirestoreErrorMessage(err, 'Falha ao aprovar cotação e criar coleta.'),
        'error',
      );
      return null;
    } finally {
      setCreatingColeta(false);
    }
  };

  const handleRejectFromPreview = async (c: Cotacao, canal: CotacaoApprovalChannel) => {
    setCreatingColeta(true);
    try {
      await updateRecord('cotacoes', c.id, {
        status: 'recusada',
        aprovadoPorCanal: canal,
      });
      setPreviewApproval({ ...c, status: 'recusada', aprovadoPorCanal: canal });
      await onRefresh();
      onNotify(`Cotação ${c.numero} marcada como recusada.`);
    } catch {
      onNotify('Falha ao recusar cotação.', 'error');
    } finally {
      setCreatingColeta(false);
    }
  };

  const handleDelete = async (c: Cotacao) => {
    try {
      await deleteRecord('cotacoes', c.id);
      await onRefresh();
      onNotify(`Cotação ${c.numero} removida.`);
    } catch {
      onNotify('Falha ao excluir cotação.', 'error');
    }
  };

  const copyApprovalLink = async (token: string) => {
    const url = buildCotacaoApprovalUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Link de aprovação copiado!');
    } catch {
      onNotify('Não foi possível copiar automaticamente. Selecione o link manualmente.', 'error');
    }
  };

  const sendApprovalUrl = sendCotacao?.tokenAprovacao
    ? buildCotacaoApprovalUrl(sendCotacao.tokenAprovacao)
    : '';

  return (
    <div>
      {/* Hidden Printable PDF Proposal Mirror */}
      {sendCotacao && (
        <div className="hidden print:block p-8 bg-white text-[#0F172A]">
          <div className="border-b-2 border-[#F26522] pb-4 mb-5 flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-extrabold text-[#232E36]">
                {data.workspace?.companyName || 'Brudam TMS'}
              </h1>
              <p className="text-xs text-slate-700 mt-1">
                {data.workspace?.cnpj ? `CNPJ: ${data.workspace.cnpj}` : ''}
                {data.workspace?.telefone ? ` · Tel: ${data.workspace.telefone}` : ''}
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-600">PROPOSTA DE FRETE</div>
              <div className="text-xl font-mono font-bold text-[#F26522]">{sendCotacao.numero}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs mb-5">
            <div className="p-3 border border-slate-300 rounded">
              <div className="font-bold text-slate-600 mb-1">CLIENTE</div>
              <div className="font-bold text-sm">{sendCotacao.clienteNome}</div>
              {sendCotacao.clienteTelefone && <div>Tel/WhatsApp: {sendCotacao.clienteTelefone}</div>}
              {sendCotacao.clienteEmail && <div>E-mail: {sendCotacao.clienteEmail}</div>}
            </div>
            <div className="p-3 border border-slate-300 rounded">
              <div className="font-bold text-slate-600 mb-1">COLETA PROGRAMADA</div>
              <div>{sendCotacao.enderecoColeta || 'A confirmar'}</div>
              <div>
                Data preferida: {formatDateBR(sendCotacao.dataColetaPreferida)} ·{' '}
                {mapJanelaColetaToHorario(sendCotacao.janelaColeta)}
              </div>
            </div>
          </div>
          <table className="w-full text-xs border-collapse border border-slate-300 mb-5">
            <thead className="bg-[#232E36] text-white">
              <tr>
                <th className="p-2 text-left">Origem</th>
                <th className="p-2 text-left">Destino</th>
                <th className="p-2 text-left">Modal</th>
                <th className="p-2 text-right">Peso / Cubagem</th>
                <th className="p-2 text-right">Valor Mercadoria</th>
                <th className="p-2 text-right">Prazo</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2 border border-slate-300">{sendCotacao.origem}</td>
                <td className="p-2 border border-slate-300">{sendCotacao.destino}</td>
                <td className="p-2 border border-slate-300">
                  {sendCotacao.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'}
                </td>
                <td className="p-2 border border-slate-300 text-right font-mono">
                  {formatKg(sendCotacao.pesoKg)} / {sendCotacao.cubagemM3} m³
                </td>
                <td className="p-2 border border-slate-300 text-right font-mono">
                  {formatBRL(sendCotacao.valorNota)}
                </td>
                <td className="p-2 border border-slate-300 text-right font-mono">
                  {sendCotacao.prazoDias} dia(s) útil(eis)
                </td>
              </tr>
            </tbody>
          </table>
          <div className="text-right p-4 bg-[#FFF7F3] border border-[#F6C4A9] rounded mb-4">
            <div className="text-xs font-semibold text-slate-700">VALOR TOTAL DO FRETE</div>
            <div className="text-2xl font-mono font-extrabold text-[#F26522]">
              {formatBRL(sendCotacao.valorFrete)}
            </div>
          </div>
          {sendCotacao.observacoes && (
            <p className="text-xs text-slate-700 mb-3">
              <strong>Observações:</strong> {sendCotacao.observacoes}
            </p>
          )}
          {sendApprovalUrl && (
            <p className="text-[11px] text-slate-600 break-all">
              Link para aprovação online: {sendApprovalUrl}
            </p>
          )}
        </div>
      )}

      <div className="no-print">
        <PageHeader
          code="210"
          moduleName="Comercial"
          title="Cotações de Frete"
          description="Envio automático por E-mail/WhatsApp, aprovação do cliente e criação imediata da Ordem de Coleta."
          actions={
            <button
              type="button"
              onClick={() => {
                resetForm();
                setModalOpen(true);
              }}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              Nova cotação
            </button>
          }
        />

        {(() => {
          const pendentes = data.cotacoes.filter(
            (q) => q.status === 'aprovada' && !q.coletaId,
          );
          if (pendentes.length === 0) return null;
          return (
            <div className="mb-2.5 bg-amber-50 border border-amber-400 rounded-[2px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <span>
                <strong>{pendentes.length} cotação(ões) aprovada(s)</strong> aguardando geração da Ordem de Coleta.
              </span>
              <div className="flex flex-wrap gap-1.5">
                {pendentes.slice(0, 3).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleOpenManualColeta(q)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F26522] hover:bg-[#D95316] text-white text-[11px] font-bold cursor-pointer"
                  >
                    <PackagePlus className="w-3 h-3" />
                    Gerar Coleta ({q.numero})
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        <Panel>
          {data.cotacoes.length === 0 ? (
            <EmptyState
              title="Nenhuma cotação cadastrada"
              description="Calcule fretes rodoviários ou aéreos e envie propostas com link de aprovação aos clientes."
              actionLabel="Criar primeira cotação"
              onAction={() => {
                resetForm();
                setModalOpen(true);
              }}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                    <th className="py-2.5 px-3">Cotação</th>
                    <th className="py-2.5 px-3">Cliente / Coleta</th>
                    <th className="py-2.5 px-3">Modal</th>
                    <th className="py-2.5 px-3">Trecho</th>
                    <th className="py-2.5 px-3 text-right">Peso</th>
                    <th className="py-2.5 px-3 text-right">Frete</th>
                    <th className="py-2.5 px-3">Prazo</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6] text-xs">
                  {data.cotacoes.map((c) => {
                    const st = COTACAO_STATUS_META[c.status] || COTACAO_STATUS_META.em_analise;
                    const hasColeta = Boolean(c.coletaId || c.status === 'coleta_gerada');
                    const isRejected = c.status === 'recusada' || c.status === 'perdida';
                    const isConvertedMinuta = c.status === 'convertida';
                    return (
                      <tr key={c.id} className="hover:bg-[#FFF7F3]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#F26522] whitespace-nowrap">
                          {c.numero}
                        </td>
                        <td className="py-2.5 px-3 max-w-[230px]">
                          <div className="font-semibold text-[#0F172A] truncate" title={c.clienteNome}>
                            {c.clienteNome}
                          </div>
                          {(c.dataColetaPreferida || c.janelaColeta) && (
                            <div className="text-[11px] text-slate-700 truncate">
                              {formatDateBR(c.dataColetaPreferida)}
                              {c.janelaColeta ? ` · ${c.janelaColeta}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                          {c.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap max-w-[210px] truncate" title={`${c.origem} → ${c.destino}`}>
                          {c.origem} → {c.destino}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatKg(c.pesoTaxado)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0F172A] whitespace-nowrap">
                          {formatBRL(c.valorFrete)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {c.prazoDias}d
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                          {c.aprovadoPorCanal && (
                            <div className="text-[10px] text-slate-700 mt-0.5 font-medium">
                              via {APPROVAL_CHANNEL_LABEL[c.aprovadoPorCanal] || c.aprovadoPorCanal}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setViewCotacao(c)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#1E293B] cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Ver
                            </button>

                            {!isRejected && !isConvertedMinuta && (
                              <button
                                type="button"
                                onClick={() => void handleOpenSend(c)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#93C5FD] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-semibold text-[#1D4ED8] cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                Enviar
                              </button>
                            )}

                            {hasColeta ? (
                              <button
                                type="button"
                                onClick={() => onNavigate('382')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] hover:bg-[#15803D] text-[11px] font-bold text-white cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Coleta {c.coletaNumero || ''} Criada - Ver Coleta
                              </button>
                            ) : (
                              !isRejected &&
                              !isConvertedMinuta && (
                                <>
                                  {c.status !== 'aprovada' && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewApproval(c)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] hover:bg-[#15803D] text-[11px] font-bold text-white cursor-pointer"
                                      title="Registrar aprovação do cliente e gerar pedido de coleta"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      Aprovar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenManualColeta(c)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F26522] hover:bg-[#D95316] text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    <PackagePlus className="w-3 h-3" />
                                    {c.status === 'aprovada' ? 'Gerar Ordem de Coleta' : 'Gerar Coleta'}
                                  </button>
                                </>
                              )
                            )}

                            {!isRejected && !isConvertedMinuta && (c.status === 'aprovada' || hasColeta) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onConvertToMinuta({
                                    sourceType: 'cotacao',
                                    sourceId: c.id,
                                    remetente: c.clienteNome,
                                    origem: c.origem,
                                    destino: c.destino,
                                    modal: c.modal,
                                    pesoKg: c.pesoKg,
                                    cubagemM3: c.cubagemM3,
                                    valorNota: c.valorNota,
                                    observacoes: c.observacoes,
                                  })
                                }
                                title="Emitir minuta / CT-e"
                                className="inline-flex items-center gap-0.5 text-[#F26522] hover:underline text-[11px] font-semibold cursor-pointer px-1"
                              >
                                Minuta
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleDelete(c)}
                              aria-label={`Excluir cotação ${c.numero}`}
                              className="p-1 text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* Modal: Nova Cotação de Frete */}
      <ModalShell
        open={modalOpen}
        title="Nova Cotação de Frete"
        subtitle="Preencha os dados da carga e da coleta para salvar rascunho ou enviar ao cliente"
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Cliente" required>
              <input
                type="text"
                required
                maxLength={140}
                list="cotacao-clients"
                value={clienteNome}
                onChange={(e) => handleClienteChange(e.target.value)}
                placeholder="Digite ou selecione um cliente cadastrado"
                className={`${inputCls} placeholder:text-slate-600`}
              />
            </Field>
            <Field label="Valor da mercadoria (R$)" required>
              <input
                type="number"
                min={0}
                step={0.01}
                required
                value={valorNota}
                onChange={(e) => setValorNota(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Origem (Cidade / UF)" required>
              <input
                type="text"
                required
                maxLength={90}
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Destino (Cidade / UF)" required>
              <input
                type="text"
                required
                maxLength={90}
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Peso real (kg)" required>
              <input
                type="number"
                min={0.1}
                step={0.1}
                required
                value={pesoKg}
                onChange={(e) => setPesoKg(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Cubagem (m³)">
              <input
                type="number"
                min={0}
                step={0.01}
                value={cubagemM3}
                onChange={(e) => setCubagemM3(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          {/* Seção A: Quem vai coletar? */}
          <div className="p-3.5 rounded-md bg-[#FFF7F3] border border-[#F6C4A9] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#232E36] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#F26522]" />
                Quem vai coletar?
              </div>
              <span className="text-[11px] font-medium text-slate-700">
                Preenchido automaticamente ao escolher um cliente
              </span>
            </div>

            <Field label="Endereço de coleta">
              <input
                type="text"
                maxLength={200}
                value={enderecoColeta}
                onChange={(e) => setEnderecoColeta(e.target.value)}
                placeholder="Rua, número, bairro, doca/portaria"
                className={`${inputCls} placeholder:text-slate-600`}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Contato / Telefone / WhatsApp">
                <input
                  type="text"
                  maxLength={30}
                  value={clienteTelefone}
                  onChange={(e) => setClienteTelefone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className={`${inputCls} font-mono placeholder:text-slate-600`}
                />
              </Field>
              <Field label="E-mail do cliente (PDF da cotação)">
                <input
                  type="email"
                  maxLength={120}
                  value={clienteEmail}
                  onChange={(e) => setClienteEmail(e.target.value)}
                  placeholder="logistica@cliente.com.br"
                  className={`${inputCls} placeholder:text-slate-600`}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <Field label="Data preferida da coleta">
                <input
                  type="date"
                  value={dataColetaPreferida}
                  onChange={(e) => setDataColetaPreferida(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </Field>
              <Field label="Janela preferida">
                <div className="grid grid-cols-2 gap-2">
                  {(['Manhã', 'Tarde'] as const).map((j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setJanelaColeta(j)}
                      className={`py-2 px-3 rounded text-xs font-bold border transition-colors cursor-pointer ${
                        janelaColeta === j
                          ? 'bg-[#232E36] text-white border-[#232E36]'
                          : 'bg-white text-slate-800 border-[#CBD5E1] hover:bg-slate-50'
                      }`}
                    >
                      {j} ({j === 'Manhã' ? '08h–12h' : '13h–18h'})
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setModal('rodoviario')}
              className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                modal === 'rodoviario'
                  ? 'border-[#F26522] bg-[#FFF7F3]'
                  : 'border-[#D4DCE4] hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-semibold text-[#232E36]">Modal Rodoviário</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#F26522] mt-1">
                {formatBRL(compRodo.total)}
              </div>
              <div className="text-[11px] text-slate-700 mt-0.5">
                Peso taxado {formatKg(compRodo.pesoTaxado)} · {compRodo.prazoDias} dias úteis
              </div>
            </button>
            <button
              type="button"
              onClick={() => setModal('aereo')}
              className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                modal === 'aereo'
                  ? 'border-[#F26522] bg-[#FFF7F3]'
                  : 'border-[#D4DCE4] hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-semibold text-[#232E36]">Modal Aéreo</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#F26522] mt-1">
                {formatBRL(compAereo.total)}
              </div>
              <div className="text-[11px] text-slate-700 mt-0.5">
                Peso taxado {formatKg(compAereo.pesoTaxado)} · {compAereo.prazoDias} dia útil
              </div>
            </button>
          </div>

          <Field label="Observações">
            <input
              type="text"
              maxLength={400}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Informações adicionais de coleta ou entrega"
              className={`${inputCls} placeholder:text-slate-600`}
            />
          </Field>

          <datalist id="cotacao-clients">
            {data.clients.map((c) => (
              <option key={c.id} value={c.razaoSocial} />
            ))}
          </datalist>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('rascunho')}
              className={btnSecondaryCls}
            >
              {saving ? 'Salvando...' : 'Salvar Rascunho'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('enviada')}
              className={btnPrimaryCls}
            >
              <Send className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Enviar p/ Cliente'}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Modal: Enviar Proposta ao Cliente (WhatsApp / E-mail / PDF / Link de Aprovação) */}
      <ModalShell
        open={Boolean(sendCotacao)}
        title={`Enviar Proposta ${sendCotacao?.numero || ''}`}
        subtitle="Compartilhe por WhatsApp, E-mail ou PDF com link direto para [APROVAR] / [RECUSAR]"
        onClose={() => setSendCotacao(null)}
        maxWidth="max-w-xl"
      >
        {sendCotacao && (
          <div className="space-y-4">
            <div className="p-3.5 rounded bg-[#FFF7F3] border border-[#F6C4A9] text-xs space-y-1.5">
              <div className="font-bold text-[#232E36]">Prévia da mensagem para o cliente:</div>
              <p className="text-slate-800 leading-relaxed">
                Seu frete <strong>{sendCotacao.origem} → {sendCotacao.destino}</strong> ficou{' '}
                <strong className="font-mono text-[#F26522]">{formatBRL(sendCotacao.valorFrete)}</strong>{' '}
                - <strong>{sendCotacao.prazoDias} dia(s) útil(eis)</strong>.{' '}
                <span className="font-bold text-emerald-800">[APROVAR]</span>{' '}
                <span className="font-bold text-red-700">[RECUSAR]</span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={buildQuoteWhatsAppUrl({
                  phone: sendCotacao.clienteTelefone,
                  numero: sendCotacao.numero,
                  origem: sendCotacao.origem,
                  destino: sendCotacao.destino,
                  valorFrete: sendCotacao.valorFrete,
                  prazoDias: sendCotacao.prazoDias,
                  approvalUrl: sendApprovalUrl,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar por WhatsApp
              </a>
              <a
                href={buildQuoteMailtoUrl({
                  email: sendCotacao.clienteEmail,
                  numero: sendCotacao.numero,
                  clienteNome: sendCotacao.clienteNome,
                  origem: sendCotacao.origem,
                  destino: sendCotacao.destino,
                  pesoKg: sendCotacao.pesoKg,
                  cubagemM3: sendCotacao.cubagemM3,
                  modal: sendCotacao.modal,
                  valorFrete: sendCotacao.valorFrete,
                  prazoDias: sendCotacao.prazoDias,
                  approvalUrl: sendApprovalUrl,
                  enderecoColeta: sendCotacao.enderecoColeta,
                })}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded text-xs font-bold bg-[#1565C0] hover:bg-[#0D47A1] text-white transition-colors"
              >
                <Mail className="w-4 h-4" />
                Enviar por E-mail
              </a>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 block">
                Link único de aprovação do cliente
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={sendApprovalUrl}
                  className={`${inputCls} font-mono text-[11px] bg-slate-50`}
                />
                <button
                  type="button"
                  onClick={() => sendCotacao.tokenAprovacao && void copyApprovalLink(sendCotacao.tokenAprovacao)}
                  className={`${btnSecondaryCls} shrink-0`}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EEF2F6]">
              <button
                type="button"
                onClick={() => window.print()}
                className={btnSecondaryCls}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / Salvar PDF
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = sendCotacao;
                    setSendCotacao(null);
                    setPreviewApproval(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-bold bg-[#232E36] hover:bg-[#182127] text-white cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir tela de aprovação
                </button>
                <button type="button" onClick={() => setSendCotacao(null)} className={btnSecondaryCls}>
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal: Ver detalhes da Cotação */}
      <ModalShell
        open={Boolean(viewCotacao)}
        title={`Cotação ${viewCotacao?.numero || ''}`}
        subtitle={viewCotacao?.clienteNome}
        onClose={() => setViewCotacao(null)}
        maxWidth="max-w-xl"
      >
        {viewCotacao && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3.5 bg-[#F8FAFC] border border-[#D4DCE4] rounded">
              <div>
                <div className="text-[11px] text-slate-600 font-semibold">Rota</div>
                <div className="font-bold text-[#0F172A] mt-0.5">
                  {viewCotacao.origem} → {viewCotacao.destino}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-600 font-semibold">Frete Total</div>
                <div className="font-mono font-extrabold text-base text-[#F26522]">
                  {formatBRL(viewCotacao.valorFrete)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-600 font-semibold">Modal / Prazo</div>
                <div className="text-slate-900 font-medium mt-0.5">
                  {viewCotacao.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} · {viewCotacao.prazoDias} dia(s)
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-600 font-semibold">Peso / Cubagem</div>
                <div className="font-mono text-slate-900 font-medium mt-0.5">
                  {formatKg(viewCotacao.pesoKg)} / {viewCotacao.cubagemM3} m³
                </div>
              </div>
            </div>

            <div className="p-3.5 border border-[#D4DCE4] rounded space-y-1.5">
              <div className="font-bold text-[#232E36] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#F26522]" />
                Dados de Coleta & Contato
              </div>
              <div className="text-slate-800">
                <strong>Endereço:</strong> {viewCotacao.enderecoColeta || 'Não informado'}
              </div>
              <div className="text-slate-800 flex items-center gap-1.5">
                <Phone className="w-3 h-3 text-slate-600" />
                <span>{viewCotacao.clienteTelefone || 'Sem telefone'}</span>
                {viewCotacao.clienteEmail ? <span>· {viewCotacao.clienteEmail}</span> : null}
              </div>
              <div className="text-slate-800 flex items-center gap-1.5">
                <Calendar className="w-3 h-3 text-slate-600" />
                <span>
                  {formatDateBR(viewCotacao.dataColetaPreferida)} ·{' '}
                  {mapJanelaColetaToHorario(viewCotacao.janelaColeta)}
                </span>
              </div>
            </div>

            {viewCotacao.observacoes && (
              <div className="p-3 bg-slate-50 border border-[#D4DCE4] rounded text-slate-800">
                <strong>Observações:</strong> {viewCotacao.observacoes}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EEF2F6]">
              <div className="flex flex-wrap items-center gap-2">
                {viewCotacao.coletaId || viewCotacao.status === 'coleta_gerada' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setViewCotacao(null);
                      onNavigate('382');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Coleta {viewCotacao.coletaNumero || ''} Criada - Ver Coleta
                  </button>
                ) : (
                  viewCotacao.status !== 'recusada' &&
                  viewCotacao.status !== 'perdida' &&
                  viewCotacao.status !== 'convertida' && (
                    <>
                      {viewCotacao.status !== 'aprovada' && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = viewCotacao;
                            setViewCotacao(null);
                            setPreviewApproval(target);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Aprovar e Gerar Coleta
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const target = viewCotacao;
                          setViewCotacao(null);
                          handleOpenManualColeta(target);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-bold bg-[#F26522] hover:bg-[#D95316] text-white cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Gerar Pedido de Coleta
                      </button>
                    </>
                  )
                )}
              </div>
              <button type="button" onClick={() => setViewCotacao(null)} className={btnSecondaryCls}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal: Gerar Pedido de Coleta Manualmente */}
      <ModalShell
        open={Boolean(manualColetaCotacao)}
        title={`Gerar Pedido de Coleta — ${manualColetaCotacao?.numero || ''}`}
        subtitle="Confirme a data, janela e endereço para criar a ordem de coleta em #382"
        onClose={() => setManualColetaCotacao(null)}
        maxWidth="max-w-lg"
      >
        {manualColetaCotacao && (
          <form onSubmit={handleConfirmManualColeta} className="space-y-4">
            <div className="p-3 rounded bg-[#F8FAFC] border border-[#D4DCE4] text-xs space-y-1">
              <div className="font-bold text-[#0F172A]">{manualColetaCotacao.clienteNome}</div>
              <div className="text-slate-700">
                {manualColetaCotacao.origem} → {manualColetaCotacao.destino} ·{' '}
                {manualColetaCotacao.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} ·{' '}
                <strong className="font-mono text-[#F26522]">{formatBRL(manualColetaCotacao.valorFrete)}</strong>
              </div>
              <div className="font-mono text-[11px] text-slate-700">
                {formatKg(manualColetaCotacao.pesoKg)} · {manualColetaCotacao.cubagemM3} m³
              </div>
            </div>

            <Field label="Endereço de coleta" required>
              <input
                type="text"
                required
                maxLength={200}
                value={confirmEndereco}
                onChange={(e) => setConfirmEndereco(e.target.value)}
                placeholder="Rua, número, bairro, doca/portaria"
                className={`${inputCls} placeholder:text-slate-600`}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <Field label="Data da coleta" required>
                <input
                  type="date"
                  required
                  value={confirmDataColeta}
                  onChange={(e) => setConfirmDataColeta(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </Field>
              <Field label="Janela">
                <div className="grid grid-cols-2 gap-2">
                  {(['Manhã', 'Tarde'] as const).map((j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setConfirmJanela(j)}
                      className={`py-2 px-2 rounded text-xs font-bold border cursor-pointer ${
                        confirmJanela === j
                          ? 'bg-[#232E36] text-white border-[#232E36]'
                          : 'bg-white text-slate-800 border-[#CBD5E1]'
                      }`}
                    >
                      {j}
                    </button>
                  ))}
                </div>
              </Field>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
              <button
                type="button"
                onClick={() => setManualColetaCotacao(null)}
                className={btnSecondaryCls}
              >
                Cancelar
              </button>
              <button type="submit" disabled={creatingColeta} className={btnPrimaryCls}>
                <PackagePlus className="w-3.5 h-3.5" />
                {creatingColeta ? 'Criando coleta...' : 'Confirmar e Criar Coleta'}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal: Tela de Aprovação do Cliente ([APROVAR] / [RECUSAR]) */}
      <CotacaoApprovalModal
        open={Boolean(previewApproval)}
        cotacao={previewApproval}
        workspace={data.workspace}
        defaultChannel="whatsapp"
        submitting={creatingColeta}
        onApprove={handleApproveFromPreview}
        onReject={handleRejectFromPreview}
        onGoToColetas={() => onNavigate('382')}
        onClose={() => setPreviewApproval(null)}
      />
    </div>
  );
}

export function TabelasScreen({
  uid,
  data,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [nome, setNome] = useState('');
  const [modal, setModal] = useState<ModalType>('rodoviario');
  const [ufOrigem, setUfOrigem] = useState('SP');
  const [ufDestino, setUfDestino] = useState('RJ');
  const [valorPorKg, setValorPorKg] = useState('1.45');
  const [freteMinimo, setFreteMinimo] = useState('85');
  const [adValoremPct, setAdValoremPct] = useState('0.3');
  const [grisPct, setGrisPct] = useState('0.2');
  const [pedagio, setPedagio] = useState('15');
  const [prazoDias, setPrazoDias] = useState('2');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setSaving(true);
    try {
      await createRecord('tabelas', generateDocId('TAB'), uid, {
        nome: clampStr(nome, 100),
        modal,
        ufOrigem,
        ufDestino,
        valorPorKg: clampNum(valorPorKg, 5000),
        freteMinimo: clampNum(freteMinimo, 100000),
        adValoremPct: clampNum(adValoremPct, 100),
        grisPct: clampNum(grisPct, 100),
        pedagio: clampNum(pedagio, 100000),
        prazoDias: Math.max(0, Math.round(clampNum(prazoDias, 120))),
      });
      setModalOpen(false);
      setNome('');
      await onRefresh();
      onNotify('Tabela de frete cadastrada.');
    } catch {
      onNotify('Erro ao cadastrar tabela de frete.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        code="220"
        moduleName="Comercial"
        title="Tabelas de Preço"
        description="Configure tarifas por UF e modal utilizadas automaticamente na emissão de minutas (001)."
        actions={
          <button type="button" onClick={() => setModalOpen(true)} className={btnPrimaryCls}>
            <Plus className="w-4 h-4" />
            Nova tabela
          </button>
        }
      />

      <Panel>
        {data.tabelas.length === 0 ? (
          <EmptyState
            title="Nenhuma tabela de preço cadastrada"
            description="Crie regras tarifárias personalizadas para cálculo automático de frete."
            actionLabel="Cadastrar tabela"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-4">Nome da tabela</th>
                  <th className="py-2.5 px-4">Modal</th>
                  <th className="py-2.5 px-4">Trecho UF</th>
                  <th className="py-2.5 px-4 text-right">R$/kg</th>
                  <th className="py-2.5 px-4 text-right">Mínimo</th>
                  <th className="py-2.5 px-4 text-right">Ad Val. / GRIS</th>
                  <th className="py-2.5 px-4 text-right">Pedágio</th>
                  <th className="py-2.5 px-4 text-right">Prazo</th>
                  <th className="py-2.5 px-4 text-right">Excluir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {data.tabelas.map((t) => (
                  <tr key={t.id} className="hover:bg-[#FFF7F3]">
                    <td className="py-2.5 px-4 font-medium text-[#232E36]">{t.nome}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {t.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">
                      {t.ufOrigem} → {t.ufDestino}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatBRL(t.valorPorKg)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatBRL(t.freteMinimo)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {t.adValoremPct}% / {t.grisPct}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatBRL(t.pedagio)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {t.prazoDias}d
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        aria-label={`Excluir tabela ${t.nome}`}
                        onClick={() =>
                          void deleteRecord('tabelas', t.id).then(() => {
                            void onRefresh();
                            onNotify('Tabela excluída.');
                          })
                        }
                        className="text-red-600 hover:text-red-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title="Nova Tabela de Frete"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nome da tabela" required>
              <input
                type="text"
                required
                maxLength={100}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: SP → RJ Fracionado"
                className={inputCls}
              />
            </Field>
            <Field label="Modal">
              <select
                value={modal}
                onChange={(e) => setModal(e.target.value as ModalType)}
                className={inputCls}
              >
                <option value="rodoviario">Rodoviário</option>
                <option value="aereo">Aéreo</option>
              </select>
            </Field>
            <Field label="UF Origem">
              <select
                value={ufOrigem}
                onChange={(e) => setUfOrigem(e.target.value)}
                className={inputCls}
              >
                {UFS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="UF Destino">
              <select
                value={ufDestino}
                onChange={(e) => setUfDestino(e.target.value)}
                className={inputCls}
              >
                {UFS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Valor por kg (R$)" required>
              <input
                type="number"
                min={0}
                step={0.01}
                required
                value={valorPorKg}
                onChange={(e) => setValorPorKg(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Frete mínimo (R$)" required>
              <input
                type="number"
                min={0}
                step={0.01}
                required
                value={freteMinimo}
                onChange={(e) => setFreteMinimo(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Ad Valorem (%)">
              <input
                type="number"
                min={0}
                step={0.01}
                value={adValoremPct}
                onChange={(e) => setAdValoremPct(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="GRIS (%)">
              <input
                type="number"
                min={0}
                step={0.01}
                value={grisPct}
                onChange={(e) => setGrisPct(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Pedágio fixo (R$)">
              <input
                type="number"
                min={0}
                step={0.01}
                value={pedagio}
                onChange={(e) => setPedagio(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Prazo (dias úteis)">
              <input
                type="number"
                min={0}
                step={1}
                value={prazoDias}
                onChange={(e) => setPrazoDias(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar tabela'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

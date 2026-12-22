import { Coleta, ColetaStatus, Manifesto, Minuta } from '../../lib/types';
import {
  clampNum,
  clampStr,
  formatDateBR,
  formatKg,
  todayISO,
} from '../../lib/tmsUtils';

export const xpGroupBoxCls =
  'border border-[#9BB6D3] bg-[#DCE8F5] rounded-[2px] px-2.5 pt-1.5 pb-2 relative shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]';
export const xpLegendCls =
  'text-[11px] font-semibold text-[#1B3A5C] px-1 leading-none';
export const xpLabelCls =
  'block text-[11px] text-[#142840] leading-tight mb-0.5 whitespace-nowrap';
export const xpInputCls =
  'h-[22px] w-full bg-white border border-[#7F9DB9] rounded-[1px] px-1.5 text-[11px] text-[#0F172A] focus:outline-none focus:border-[#0054A6] focus:bg-[#FFFDF2] disabled:bg-[#E7EFF7] disabled:text-[#475569]';
export const xpReadonlyCls =
  'h-[22px] w-full bg-[#EAF1F8] border border-[#9BB0C7] rounded-[1px] px-1.5 text-[11px] text-[#1E293B]';
export const xpSelectCls =
  'h-[22px] w-full bg-white border border-[#7F9DB9] rounded-[1px] px-1 text-[11px] text-[#0F172A] focus:outline-none focus:border-[#0054A6] disabled:bg-[#E7EFF7] disabled:text-[#475569]';
export const xpTextareaCls =
  'w-full bg-white border border-[#7F9DB9] rounded-[1px] px-1.5 py-1 text-[11px] text-[#0F172A] focus:outline-none focus:border-[#0054A6] focus:bg-[#FFFDF2] disabled:bg-[#E7EFF7] disabled:text-[#475569] resize-none';
export const xpMiniBtnCls =
  'h-[22px] w-[22px] shrink-0 inline-flex items-center justify-center rounded-[1px] border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] hover:from-[#FFFFFF] hover:to-[#BCD4EC] text-[#1E3B59] disabled:opacity-45 cursor-pointer';
export const xpClearBtnCls =
  'h-[22px] w-[20px] shrink-0 inline-flex items-center justify-center rounded-[1px] border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] hover:from-[#FFFFFF] hover:to-[#F7D7D7] text-[#1E6BB8] hover:text-[#B91C1C] font-bold disabled:opacity-45 cursor-pointer';

export const SERVICOS_OPTIONS = [
  'Rodoviário Normal',
  'Rodoviário Expresso',
  'Aéreo Convencional',
  'Aéreo Expresso',
  'Carga Lotação',
  'Carga Fracionada',
  'Dedicado / Urgente',
] as const;

export const PARTICIPANTE_TIPOS = [
  'Pagador',
  'Consignatário',
  'Redespachador',
  'Despachante',
  'Representante',
  'Terceiro',
] as const;

export const TOMADOR_OPTIONS = [
  'Remetente',
  'Destinatário',
  'Pagador / Consignatário',
  'Terceiro',
] as const;

export const NEGOCIACAO_OPTIONS = ['CIF', 'FOB', 'À Vista', 'Faturado'] as const;

export const OPERACAO_OPTIONS = [
  'Coleta Normal',
  'Coleta Urgente',
  'Devolução',
  'Reentrega',
  'Transferência',
] as const;

export const TIPO_VEICULO_OPTIONS = [
  'Utilitário',
  'VUC',
  'Toco',
  'Truck',
  'Carreta',
  'Bi-trem',
] as const;

export const SUBTIPO_VEICULO_OPTIONS = [
  'Baú',
  'Sider',
  'Aberto / Grade Baixa',
  'Refrigerado',
  'Furgão',
  'Plataforma',
] as const;

export interface ColetaFormState {
  filialInclusao: string;
  filialColeta: string;
  numero: string;
  numeroAct: string;
  serieAct: string;
  status: ColetaStatus;
  dataConclusao: string;
  rota: string;
  ddd: string;
  telefone: string;
  contatoNome: string;
  contatoComplemento: string;
  contatoEmail: string;
  servico: string;
  solicitante: string;
  solicitanteDoc: string;
  participanteTipo: string;
  participanteNome: string;
  participanteEndereco: string;
  origemCotacaoId: string;
  origemCotacaoNumero: string;
  cartaCorrecao: boolean;
  concluidoRadio: boolean;
  pedidoRef: string;
  cep: string;
  endereco: string;
  cidadeUf: string;
  contatoLocalColeta: string;
  redespachador: boolean;
  redespachadorNome: string;
  destinatario: string;
  destinatarioDoc: string;
  destinatarioEndereco: string;
  destino: string;
  tomadorServico: string;
  negociacao: string;
  operacao: string;
  dataSolicitacao: string;
  dataColeta: string;
  coletarAte: string;
  previsaoEntrega: string;
  janela: string;
  tipoVeiculo: string;
  subtipoVeiculo: string;
  cargaPaletizada: boolean;
  fobDirigido: boolean;
  utilizadoCalendario: boolean;
  clienteEpp: boolean;
  volumes: string;
  pesoKg: string;
  cubagemM3: string;
  valorFrete: string;
  modal: '' | 'rodoviario' | 'aereo';
  motoristaNome: string;
  veiculoPlaca: string;
  chaveNfe: string;
  observacoes: string;
}

export function createEmptyColetaForm(defaultBranch: string, defaultCityUf: string): ColetaFormState {
  const today = todayISO();
  return {
    filialInclusao: defaultBranch,
    filialColeta: defaultBranch,
    numero: '',
    numeroAct: '',
    serieAct: '',
    status: 'pendente',
    dataConclusao: '',
    rota: '',
    ddd: '',
    telefone: '',
    contatoNome: '',
    contatoComplemento: '',
    contatoEmail: '',
    servico: 'Rodoviário Normal',
    solicitante: '',
    solicitanteDoc: '',
    participanteTipo: '',
    participanteNome: '',
    participanteEndereco: '',
    origemCotacaoId: '',
    origemCotacaoNumero: '',
    cartaCorrecao: false,
    concluidoRadio: false,
    pedidoRef: '',
    cep: '',
    endereco: '',
    cidadeUf: defaultCityUf || 'São Paulo / SP',
    contatoLocalColeta: '',
    redespachador: false,
    redespachadorNome: '',
    destinatario: '',
    destinatarioDoc: '',
    destinatarioEndereco: '',
    destino: '',
    tomadorServico: 'Remetente',
    negociacao: 'CIF',
    operacao: 'Coleta Normal',
    dataSolicitacao: `${today}T08:00`,
    dataColeta: today,
    coletarAte: `${today}T18:00`,
    previsaoEntrega: '',
    janela: '08:00 às 18:00',
    tipoVeiculo: '',
    subtipoVeiculo: '',
    cargaPaletizada: false,
    fobDirigido: false,
    utilizadoCalendario: false,
    clienteEpp: false,
    volumes: '1',
    pesoKg: '10',
    cubagemM3: '0',
    valorFrete: '0',
    modal: 'rodoviario',
    motoristaNome: '',
    veiculoPlaca: '',
    chaveNfe: '',
    observacoes: '',
  };
}

function splitPhone(raw?: string): { ddd: string; telefone: string } {
  if (!raw) return { ddd: '', telefone: '' };
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 10) {
    return {
      ddd: digits.slice(0, 2),
      telefone: digits.slice(2),
    };
  }
  return { ddd: '', telefone: raw.trim() };
}

export function coletaToFormState(
  c: Coleta,
  defaultBranch: string,
  asCopy = false,
): ColetaFormState {
  const split = splitPhone(c.contatoCliente);
  const today = todayISO();
  return {
    filialInclusao: c.filialInclusao || defaultBranch,
    filialColeta: c.filialColeta || c.filialInclusao || defaultBranch,
    numero: asCopy ? '' : c.numero,
    numeroAct: asCopy ? '' : c.numeroAct || '',
    serieAct: asCopy ? '' : c.serieAct || '',
    status: asCopy ? 'pendente' : c.status,
    dataConclusao: asCopy ? '' : c.dataConclusao || '',
    rota: c.rota || (c.cidadeUf && c.destino ? `${c.cidadeUf} → ${c.destino}` : ''),
    ddd: c.ddd || split.ddd,
    telefone: split.telefone || '',
    contatoNome: c.contatoNome || '',
    contatoComplemento: c.contatoComplemento || '',
    contatoEmail: c.contatoEmail || '',
    servico: c.servico || (c.modal === 'aereo' ? 'Aéreo Convencional' : 'Rodoviário Normal'),
    solicitante: c.solicitante,
    solicitanteDoc: c.solicitanteDoc || '',
    participanteTipo: c.participanteTipo || '',
    participanteNome: c.participanteNome || '',
    participanteEndereco: c.participanteEndereco || '',
    origemCotacaoId: asCopy ? '' : c.origemCotacaoId || '',
    origemCotacaoNumero: asCopy ? '' : c.origemCotacaoNumero || '',
    cartaCorrecao: asCopy ? false : Boolean(c.cartaCorrecao),
    concluidoRadio: asCopy ? false : Boolean(c.concluidoRadio),
    pedidoRef: asCopy ? '' : c.pedidoRef || '',
    cep: '',
    endereco: c.endereco,
    cidadeUf: c.cidadeUf,
    contatoLocalColeta: c.contatoLocalColeta || '',
    redespachador: Boolean(c.redespachador),
    redespachadorNome: c.redespachadorNome || '',
    destinatario: c.destinatario || '',
    destinatarioDoc: c.destinatarioDoc || '',
    destinatarioEndereco: c.destinatarioEndereco || '',
    destino: c.destino || '',
    tomadorServico: c.tomadorServico || 'Remetente',
    negociacao: c.negociacao || 'CIF',
    operacao: c.operacao || 'Coleta Normal',
    dataSolicitacao: asCopy ? `${today}T08:00` : c.dataSolicitacao || `${c.dataColeta || today}T08:00`,
    dataColeta: asCopy ? today : c.dataColeta || today,
    coletarAte: asCopy ? `${today}T18:00` : c.coletarAte || `${c.dataColeta || today}T18:00`,
    previsaoEntrega: asCopy ? '' : c.previsaoEntrega || '',
    janela: c.janela || '08:00 às 18:00',
    tipoVeiculo: c.tipoVeiculo || '',
    subtipoVeiculo: c.subtipoVeiculo || '',
    cargaPaletizada: Boolean(c.cargaPaletizada),
    fobDirigido: Boolean(c.fobDirigido),
    utilizadoCalendario: Boolean(c.utilizadoCalendario),
    clienteEpp: Boolean(c.clienteEpp),
    volumes: String(c.volumes || 1),
    pesoKg: String(c.pesoKg || 0),
    cubagemM3: String(c.cubagemM3 || 0),
    valorFrete: String(c.valorFrete || 0),
    modal: c.modal === 'aereo' || c.modal === 'rodoviario' ? c.modal : 'rodoviario',
    motoristaNome: asCopy ? '' : c.motoristaNome || '',
    veiculoPlaca: asCopy ? '' : c.veiculoPlaca || '',
    chaveNfe: asCopy ? '' : c.chaveNfe || '',
    observacoes: asCopy
      ? `${c.observacoes ? `${c.observacoes} ` : ''}(Copiado de ${c.numero})`.trim().slice(0, 400)
      : c.observacoes || '',
  };
}

export function buildColetaPayload(
  form: ColetaFormState,
  numero: string,
  includeNumero: boolean,
): Record<string, unknown> {
  const contatoFull = [form.ddd ? `(${form.ddd.replace(/\D/g, '')})` : '', form.telefone.trim()]
    .filter(Boolean)
    .join(' ')
    .trim();

  const resolvedModal: '' | 'rodoviario' | 'aereo' = form.servico.toLowerCase().includes('aéreo')
    ? 'aereo'
    : form.modal || 'rodoviario';

  const nextStatus: ColetaStatus =
    form.status === 'pendente' && (form.motoristaNome.trim() || form.veiculoPlaca.trim())
      ? 'agendada'
      : form.status;

  const base: Record<string, unknown> = {
    solicitante: clampStr(form.solicitante, 140),
    solicitanteDoc: clampStr(form.solicitanteDoc, 20),
    contatoCliente: clampStr(contatoFull, 30),
    endereco: clampStr(form.endereco, 200),
    cidadeUf: clampStr(form.cidadeUf, 90),
    destinatario: clampStr(form.destinatario, 140),
    destinatarioDoc: clampStr(form.destinatarioDoc, 20),
    destinatarioEndereco: clampStr(form.destinatarioEndereco, 200),
    destino: clampStr(form.destino, 90),
    dataColeta: clampStr(form.dataColeta || todayISO(), 20),
    janela: clampStr(form.janela, 40),
    volumes: Math.max(1, Math.round(clampNum(form.volumes, 100000))),
    pesoKg: clampNum(form.pesoKg, 500000),
    cubagemM3: clampNum(form.cubagemM3, 1000),
    valorFrete: clampNum(form.valorFrete, 10000000),
    modal: resolvedModal,
    motoristaNome: clampStr(form.motoristaNome, 120),
    veiculoPlaca: clampStr(form.veiculoPlaca.toUpperCase(), 12),
    chaveNfe: clampStr(form.chaveNfe.replace(/\D/g, '') || form.chaveNfe.trim(), 44),
    status: nextStatus,
    observacoes: clampStr(form.observacoes, 400),
    filialInclusao: clampStr(form.filialInclusao, 80),
    filialColeta: clampStr(form.filialColeta, 80),
    numeroAct: clampStr(form.numeroAct, 30),
    serieAct: clampStr(form.serieAct, 16),
    servico: clampStr(form.servico, 40),
    ddd: clampStr(form.ddd.replace(/\D/g, ''), 6),
    contatoNome: clampStr(form.contatoNome, 80),
    contatoComplemento: clampStr(form.contatoComplemento, 100),
    contatoEmail: clampStr(form.contatoEmail, 120),
    contatoLocalColeta: clampStr(form.contatoLocalColeta, 100),
    pedidoRef: clampStr(form.pedidoRef, 40),
    dataConclusao: clampStr(
      nextStatus === 'coletada' && !form.dataConclusao
        ? `${todayISO()}T${new Date().toTimeString().slice(0, 5)}`
        : form.dataConclusao,
      30,
    ),
    dataSolicitacao: clampStr(form.dataSolicitacao, 30),
    coletarAte: clampStr(form.coletarAte, 30),
    previsaoEntrega: clampStr(form.previsaoEntrega, 30),
    tomadorServico: clampStr(form.tomadorServico, 40),
    negociacao: clampStr(form.negociacao, 30),
    operacao: clampStr(form.operacao, 40),
    tipoVeiculo: clampStr(form.tipoVeiculo, 40),
    subtipoVeiculo: clampStr(form.subtipoVeiculo, 40),
    redespachador: Boolean(form.redespachador),
    redespachadorNome: clampStr(form.redespachadorNome, 120),
    cartaCorrecao: Boolean(form.cartaCorrecao),
    concluidoRadio: Boolean(form.concluidoRadio),
    cargaPaletizada: Boolean(form.cargaPaletizada),
    fobDirigido: Boolean(form.fobDirigido),
    utilizadoCalendario: Boolean(form.utilizadoCalendario),
    clienteEpp: Boolean(form.clienteEpp),
    participanteTipo: clampStr(form.participanteTipo, 40),
    participanteNome: clampStr(form.participanteNome, 140),
    participanteEndereco: clampStr(form.participanteEndereco, 200),
    rota: clampStr(
      form.rota || (form.cidadeUf && form.destino ? `${form.cidadeUf} → ${form.destino}` : ''),
      120,
    ),
  };

  if (includeNumero) {
    base.numero = clampStr(numero, 24);
    if (form.origemCotacaoId) base.origemCotacaoId = clampStr(form.origemCotacaoId, 128);
    if (form.origemCotacaoNumero) base.origemCotacaoNumero = clampStr(form.origemCotacaoNumero, 24);
  }

  return base;
}

export function getColetaLinkedInfo(
  coleta: Coleta,
  minutas: Minuta[],
  manifestos: Manifesto[],
): { linkedMinuta: Minuta | null; linkedManifesto: Manifesto | null } {
  const linkedMinuta =
    minutas.find(
      (m) =>
        m.coletaId === coleta.id ||
        (m.coletaNumero && m.coletaNumero.toUpperCase() === coleta.numero.toUpperCase()),
    ) ?? null;

  const colPlate = (coleta.veiculoPlaca || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const colDriver = (coleta.motoristaNome || '').trim().toLowerCase();

  const linkedManifesto =
    (colPlate
      ? manifestos.find(
          (m) =>
            m.status !== 'cancelado' &&
            m.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase() === colPlate &&
            (!colDriver || m.motoristaNome.trim().toLowerCase() === colDriver),
        )
      : null) ?? null;

  return { linkedMinuta, linkedManifesto };
}

export function formatColetaCreatedAtDate(c: Coleta): string {
  const raw = c.createdAt as { toDate?: () => Date; seconds?: number } | undefined;
  if (raw && typeof raw.toDate === 'function') {
    return raw.toDate().toISOString().slice(0, 10);
  }
  if (raw && typeof raw.seconds === 'number') {
    return new Date(raw.seconds * 1000).toISOString().slice(0, 10);
  }
  return c.dataColeta || todayISO();
}

export function formatColetaCreatedAtBR(c: Coleta): string {
  const raw = c.createdAt as { toDate?: () => Date; seconds?: number } | undefined;
  if (raw && typeof raw.toDate === 'function') {
    return raw.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }
  if (raw && typeof raw.seconds === 'number') {
    return new Date(raw.seconds * 1000).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }
  return formatDateBR(c.dataColeta);
}

export function formatColetaClipboardText(c: Coleta, statusLabel: string): string {
  return [
    `PEDIDO DE COLETA: ${c.numero}${c.numeroAct ? ` | ACT: ${c.numeroAct}${c.serieAct ? `-${c.serieAct}` : ''}` : ''}`,
    `Status: ${statusLabel}`,
    `Filial: ${c.filialInclusao || c.cidadeUf}`,
    `Data da Coleta: ${formatDateBR(c.dataColeta)} (${c.janela || 'Comercial'})`,
    `Remetente / Solicitante: ${c.solicitante}${c.solicitanteDoc ? ` (${c.solicitanteDoc})` : ''}`,
    `Local de Coleta: ${c.endereco} - ${c.cidadeUf}`,
    c.destinatario ? `Destinatário: ${c.destinatario}${c.destinatarioDoc ? ` (${c.destinatarioDoc})` : ''}` : '',
    c.destinatarioEndereco || c.destino ? `Entrega: ${[c.destinatarioEndereco, c.destino].filter(Boolean).join(' - ')}` : '',
    `Carga: ${c.volumes} vol | ${formatKg(c.pesoKg)}${c.cubagemM3 ? ` | ${c.cubagemM3} m³` : ''}`,
    c.chaveNfe ? `NF-e: ${c.chaveNfe}` : '',
    c.motoristaNome || c.veiculoPlaca ? `Motorista/Veículo: ${c.motoristaNome || '-'} | ${c.veiculoPlaca || '-'}` : '',
    c.observacoes ? `Observações: ${c.observacoes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function getColetaStatusLabelERP(status: ColetaStatus, hasDriverOrPlate: boolean): string {
  switch (status) {
    case 'cancelada':
      return 'Cancelado';
    case 'coletada':
      return 'Concluído';
    case 'em_rota':
      return 'Em Trânsito';
    case 'agendada':
      return 'Ag. Distribuição';
    case 'pendente':
      return hasDriverOrPlate ? 'Pendente' : 'Em Elaboração';
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

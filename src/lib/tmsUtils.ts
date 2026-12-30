import {
  Coleta,
  ColetaStatus,
  ConferenciaVolume,
  CotacaoStatus,
  FinanceiroStatus,
  Manifesto,
  ManifestoStatus,
  Minuta,
  MinutaStatus,
  ModalType,
  Ocorrencia,
  OcorrenciaStatus,
  ScreenCode,
  TabelaFrete,
} from './types';

export interface ScreenMeta {
  code: ScreenCode;
  module: string;
  label: string;
  shortLabel: string;
  description: string;
  keywords: string;
}

export const SCREENS: ScreenMeta[] = [
  {
    code: '000',
    module: 'Gerência',
    label: 'Dashboard Gerencial',
    shortLabel: 'Dashboard',
    description: 'Indicadores operacionais, velocímetros de performance e financeiro.',
    keywords: 'painel inicio home bi indicadores kpi resumo',
  },
  {
    code: '001',
    module: 'Operacional',
    label: 'Emitir Minuta / CT-e',
    shortLabel: 'Emitir Minuta',
    description: 'Emissão rodoviária e aérea com XML NF-e, cubagem e etiquetas.',
    keywords: 'cte minuta nota fiscal nfe awb emitir frete xml',
  },
  {
    code: '126',
    module: 'Operacional',
    label: 'Rastreamento de Remessa',
    shortLabel: 'Rastreamento',
    description: 'Consulta avançada, canhoto digital (POD), etiquetas e linha do tempo.',
    keywords: 'rastreio tracking entrega status remessa canhoto pod',
  },
  {
    code: '127',
    module: 'Operacional',
    label: 'Consulta do Cliente',
    shortLabel: 'Portal Rastreio',
    description: 'Tela simplificada para consultar status por NF-e, minuta ou AWB.',
    keywords: 'portal cliente rastreio publico consulta nfe',
  },
  {
    code: '129',
    module: 'Operacional',
    label: 'Despachos & Manifestos',
    shortLabel: 'Manifestos',
    description: 'Montagem de romaneios, MDF-e, CIOT e impressão de manifesto.',
    keywords: 'mdfe despacho romaneio viagem carga ciot',
  },
  {
    code: '130',
    module: 'Viagens',
    label: 'Controle de Viagens',
    shortLabel: 'Viagens',
    description: 'Painel completo de viagens montadas e em trânsito com filtros, SMP, detalhes e abas operacionais.',
    keywords: 'viagens viagem controle transito montada pre-viagem smp transbordo placas motorista',
  },
  {
    code: '131',
    module: 'Viagens',
    label: 'Criar Viagem & Leitura',
    shortLabel: 'Criar Viagem',
    description: 'Monte a viagem com preenchimento automático do motorista pela placa e leitura/bipagem de documentos.',
    keywords: 'criar viagem nova viagem bipar ler documento nfe minuta placa motorista mdfe',
  },
  {
    code: '140',
    module: 'Operacional',
    label: 'Torre de Controle Operacional',
    shortLabel: 'Torre ao Vivo',
    description: 'Monitoramento em tempo real de cargas em trânsito, atrasos, ocorrências, coletas e manifestos ativos.',
    keywords: 'torre controle ao vivo realtime tempo real transito atrasadas monitor painel',
  },
  {
    code: '382',
    module: 'Operacional',
    label: 'Operacional',
    shortLabel: 'Operacional',
    description: 'Central operacional unificada: Emissão, Coletas, Rastreamento, Manifestos, Despachos, CT-e e Ferramentas.',
    keywords: 'operacional coleta ordem minuta cte manifesto despacho rastreamento ferramentas',
  },
  {
    code: '210',
    module: 'Comercial',
    label: 'Cotações de Frete',
    shortLabel: 'Cotações',
    description: 'Cálculo comparativo rodoviário e aéreo com conversão em minuta.',
    keywords: 'cotacao orcamento comercial preco proposta',
  },
  {
    code: '220',
    module: 'Comercial',
    label: 'Tabelas de Preço',
    shortLabel: 'Tabelas',
    description: 'Regras tarifárias por UF, modal, peso, Ad Valorem, GRIS e pedágio.',
    keywords: 'tabela tarifa preco frete regra',
  },
  {
    code: '230',
    module: 'Comercial',
    label: 'CRM Comercial & Ocorrências',
    shortLabel: 'CRM Comercial',
    description: 'Área exclusiva comercial para tratativa de ocorrências, SLA, histórico CRM e permissões.',
    keywords: 'crm comercial ocorrencia sac atendimento cliente pipeline kanban permissao',
  },
  {
    code: '400',
    module: 'Cadastro',
    label: 'Cadastro',
    shortLabel: 'Cadastro',
    description: 'Central de cadastros: Clientes, Fornecedores, Motoristas, Funcionários, Veículos, Carretas, Parceiras, Filiais, Unidades, Mercadorias e Tabelas.',
    keywords: 'cadastro cadastros clientes fornecedores motoristas funcionarios veiculos carretas reboques parceiras agentes filiais unidades mercadorias tabelas',
  },
  {
    code: '410',
    module: 'Frota & Cadastros',
    label: 'Clientes & Parceiros',
    shortLabel: 'Clientes',
    description: 'Cadastro com consulta automática de CNPJ e CEP.',
    keywords: 'cliente parceiro remetente destinatario cnpj cep cadastro',
  },
  {
    code: '437',
    module: 'Frota & Cadastros',
    label: 'Veículos & Frota',
    shortLabel: 'Veículos',
    description: 'Controle de placas, capacidade de peso/m³ e status.',
    keywords: 'veiculo frota caminhao placa carreta vuc',
  },
  {
    code: '438',
    module: 'Frota & Cadastros',
    label: 'Abastecimentos (km/L)',
    shortLabel: 'Abastecimento',
    description: 'Controle de combustível, litros, média km/L e envio ao financeiro.',
    keywords: 'abastecimento diesel combustivel posto litros kml consumo',
  },
  {
    code: '439',
    module: 'Frota & Cadastros',
    label: 'Manutenção & Pedágio',
    shortLabel: 'Manutenção',
    description: 'Preventiva, corretiva, pneus, pedágio e seguros por veículo.',
    keywords: 'manutencao oficina pneu pedagio seguro revisao',
  },
  {
    code: '450',
    module: 'Frota & Cadastros',
    label: 'Motoristas',
    shortLabel: 'Motoristas',
    description: 'Cadastro de motoristas próprios, agregados e terceiros.',
    keywords: 'motorista condutor cnh cpf',
  },
  {
    code: '350',
    module: 'RH',
    label: 'Recursos Humanos (RH)',
    shortLabel: 'RH',
    description: 'Gestão de colaboradores, motoristas & CNH, ponto, folha de pagamento e férias/afastamentos.',
    keywords: 'rh recursos humanos colaboradores funcionarios folha ponto ferias afastamentos salario cnh',
  },
  {
    code: '510',
    module: 'SAC',
    label: 'Gestão de Pendências',
    shortLabel: 'Pendências',
    description: 'Gestão de pendências, ocorrências, (re)entrega, devolução, liberação e estornos.',
    keywords: 'pendencia gestao pendencias ocorrencia sac sinistro avaria atraso recusa reentrega devolucao liberar',
  },
  {
    code: '610',
    module: 'Financeiro',
    label: 'Contas a Receber',
    shortLabel: 'Receber',
    description: 'Emissão de faturas, baixas de recebimento e exportação CSV.',
    keywords: 'financeiro receber fatura boleto cobranca receita',
  },
  {
    code: '620',
    module: 'Financeiro',
    label: 'Contas a Pagar',
    shortLabel: 'Pagar',
    description: 'Abastecimento, pedágio, manutenção, seguro e fretes terceiros.',
    keywords: 'financeiro pagar despesa custo combustivel pedagio',
  },
  {
    code: '630',
    module: 'Financeiro',
    label: 'Fechamento & Repasses',
    shortLabel: 'Fechamento',
    description: 'Cálculo de comissão/repasse de motoristas e agentes terceiros.',
    keywords: 'fechamento repasse comissao motorista agente terceiro',
  },
  {
    code: '700',
    module: 'Operacional',
    label: 'App do Motorista (Mobile)',
    shortLabel: 'App Motorista',
    description: 'Versão mobile para coletas, entregas com assinatura digital, foto do canhoto, ocorrências e despesas na rota.',
    keywords: 'app motorista mobile celular entrega coleta assinatura gps canhoto pod rota',
  },
  {
    code: '710',
    module: 'Operacional',
    label: 'App do Conferente (Volumes)',
    shortLabel: 'App Conferente',
    description: 'Aplicativo mobile para conferentes biparem recebimentos, despachos e ocorrências de volumes com identificação do operador.',
    keywords: 'app conferente volumes recebimento despacho bipagem doca etiqueta ocorrencia',
  },
  {
    code: '800',
    module: 'Integrações',
    label: 'Central de Integrações',
    shortLabel: 'Integrações',
    description: 'Conectores SEFAZ, Mapas, Averbação, CIOT, Bancos, EDI, Rastreamento, WhatsApp, Webhooks e logs.',
    keywords: 'integracoes api conector webhook edi ocoren notfis sefaz cte mdfe whatsapp mapas ciot rastreador',
  },
  {
    code: '900',
    module: 'Sistema',
    label: 'Sistema',
    shortLabel: 'Sistema',
    description: 'Configurações da empresa, white-label, usuários, grupos e portal de clientes.',
    keywords: 'sistema configuracao empresa usuarios grupos clientes permissoes',
  },
  {
    code: '910',
    module: 'Sistema',
    label: 'Usuários & Permissões',
    shortLabel: 'Usuários',
    description: 'Cadastro de usuários (login e senha), cargos e liberação individual de acesso por rotina.',
    keywords: 'usuario usuarios senha login permissao permissoes cargo acesso controle rbac',
  },
  {
    code: '920',
    module: 'Sistema',
    label: 'Auditoria & Destravamento',
    shortLabel: 'Destravamento',
    description: 'Painel exclusivo de Admin/Gerência para destravar viagens, liberar veículos, corrigir KM, resolver ocorrências e estornar baixas.',
    keywords: 'auditoria destravar destravamento estorno estornar bloqueada bloqueado km veiculo preso ocorrencia baixa duplicata admin gerente',
  },
];

export const SCREEN_MODULES = [
  'Gerência',
  'Operacional',
  'Viagens',
  'Comercial',
  'Cadastro',
  'Frota & Cadastros',
  'RH',
  'SAC',
  'Financeiro',
  'Integrações',
  'Sistema',
] as const;

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export const OCORRENCIA_CODIGOS = [
  { codigo: '01', motivo: 'Entrega realizada' },
  { codigo: '02', motivo: 'Cliente ausente no local' },
  { codigo: '03', motivo: 'Endereço incorreto ou não localizado' },
  { codigo: '04', motivo: 'Avaria parcial ou total de carga' },
  { codigo: '05', motivo: 'Recusa do destinatário' },
  { codigo: '06', motivo: 'Atraso operacional / rota' },
  { codigo: '07', motivo: 'Extravio ou sinistro' },
] as const;

export const COMPANHIAS_AEREAS = ['LATAM Cargo', 'GOLLOG', 'Azul Cargo'] as const;

export const DESPESA_CATEGORIAS = [
  'Abastecimento',
  'Pedágio',
  'Manutenção',
  'Frete Terceiro',
  'Comissão / Repasse',
  'Seguro RCTR-C / RCFD-C',
  'Diária / Estadia',
  'Outros',
] as const;

export const MINUTA_STATUS_META: Record<MinutaStatus, { label: string; colorClass: string; hex: string }> = {
  emitida: { label: 'Emitida', colorClass: 'text-slate-800', hex: '#334155' },
  em_transito: { label: 'Em trânsito', colorClass: 'text-[#1565C0]', hex: '#1565C0' },
  saiu_entrega: { label: 'Saiu p/ entrega', colorClass: 'text-[#EA580C]', hex: '#EA580C' },
  entregue: { label: 'Entregue', colorClass: 'text-emerald-700', hex: '#15803D' },
  ocorrencia: { label: 'Ocorrência', colorClass: 'text-red-700', hex: '#B91C1C' },
  cancelada: { label: 'Cancelada', colorClass: 'text-red-800', hex: '#991B1B' },
};

export const COLETA_STATUS_META: Record<ColetaStatus, { label: string; colorClass: string }> = {
  pendente: { label: 'Pendente', colorClass: 'text-amber-700' },
  agendada: { label: 'Agendada', colorClass: 'text-slate-700' },
  em_rota: { label: 'Em rota', colorClass: 'text-blue-700' },
  coletada: { label: 'Coletada', colorClass: 'text-emerald-700' },
  cancelada: { label: 'Cancelada', colorClass: 'text-red-700' },
};

export const MANIFESTO_STATUS_META: Record<ManifestoStatus, { label: string; colorClass: string }> = {
  aberto: { label: 'Em elaboração', colorClass: 'text-amber-800' },
  em_viagem: { label: 'Em trânsito', colorClass: 'text-blue-700' },
  encerrado: { label: 'Encerrado', colorClass: 'text-emerald-700' },
  cancelado: { label: 'Cancelado', colorClass: 'text-red-700' },
};

export type ViagemDisplayStage =
  | 'em_elaboracao'
  | 'em_transito'
  | 'aguardando_finalizacao'
  | 'finalizada'
  | 'cancelada';

export type DocRecebimentoStage =
  | 'aguardando_recebimento'
  | 'em_recebimento'
  | 'recebido'
  | null;

export const VIAGEM_STAGE_META: Record<
  ViagemDisplayStage,
  { label: string; colorClass: string; badgeClass: string; pillClass: string }
> = {
  em_elaboracao: {
    label: 'Em elaboração',
    colorClass: 'text-amber-800',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    pillClass: 'bg-amber-100 text-amber-900',
  },
  em_transito: {
    label: 'Em trânsito',
    colorClass: 'text-[#1565C0]',
    badgeClass: 'bg-blue-50 text-[#1565C0] border-blue-300',
    pillClass: 'bg-blue-100 text-blue-800',
  },
  aguardando_finalizacao: {
    label: 'Aguardando finalização',
    colorClass: 'text-[#C2410C]',
    badgeClass: 'bg-orange-50 text-[#9A3412] border-orange-300',
    pillClass: 'bg-orange-100 text-[#9A3412]',
  },
  finalizada: {
    label: 'Encerrado',
    colorClass: 'text-emerald-700',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    pillClass: 'bg-emerald-100 text-emerald-800',
  },
  cancelada: {
    label: 'Cancelado',
    colorClass: 'text-red-700',
    badgeClass: 'bg-red-50 text-red-700 border-red-300',
    pillClass: 'bg-red-100 text-red-800',
  },
};

export const DOC_RECEBIMENTO_META: Record<
  Exclude<DocRecebimentoStage, null>,
  { label: string; colorClass: string; badgeClass: string }
> = {
  aguardando_recebimento: {
    label: 'Aguardando recebimento',
    colorClass: 'text-[#1565C0]',
    badgeClass: 'bg-blue-50 text-[#1565C0] border-blue-300',
  },
  em_recebimento: {
    label: 'Em recebimento',
    colorClass: 'text-amber-800',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-400',
  },
  recebido: {
    label: 'Recebido',
    colorClass: 'text-emerald-700',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
};

export interface ViagemRecebimentoState {
  veiculoRecebido: boolean;
  receivedMinutaIds: Set<string>;
  receivedDocsCount: number;
  stage: ViagemDisplayStage;
  stageLabel: string;
  stageColorClass: string;
  stageBadgeClass: string;
  stagePillClass: string;
}

export function getViagemRecebimentoState(
  manifesto: Manifesto,
  conferenciasVolumes: ConferenciaVolume[] = [],
): ViagemRecebimentoState {
  const idSet = new Set(manifesto.minutaIds ?? []);
  const receivedMinutaIds = new Set<string>();
  let veiculoRecebido = false;

  for (const c of conferenciasVolumes) {
    if (c.tipo !== 'recebimento' && c.tipo !== 'descarga') continue;
    const sameManifesto = Boolean(c.manifestoNumero && c.manifestoNumero === manifesto.numero);
    const sameDoc = Boolean(c.minutaId && idSet.has(c.minutaId));
    if (!sameManifesto && !sameDoc) continue;
    veiculoRecebido = true;
    if (c.minutaId && idSet.has(c.minutaId)) {
      receivedMinutaIds.add(c.minutaId);
    }
  }

  let stage: ViagemDisplayStage;
  if (manifesto.status === 'aberto') {
    stage = 'em_elaboracao';
  } else if (manifesto.status === 'em_viagem') {
    stage = veiculoRecebido ? 'aguardando_finalizacao' : 'em_transito';
  } else if (manifesto.status === 'encerrado') {
    stage = 'finalizada';
  } else {
    stage = 'cancelada';
  }

  const meta = VIAGEM_STAGE_META[stage];
  return {
    veiculoRecebido,
    receivedMinutaIds,
    receivedDocsCount: receivedMinutaIds.size,
    stage,
    stageLabel: meta.label,
    stageColorClass: meta.colorClass,
    stageBadgeClass: meta.badgeClass,
    stagePillClass: meta.pillClass,
  };
}

export function getDocRecebimentoStage(
  doc: Minuta,
  manifesto: Manifesto,
  recebState: ViagemRecebimentoState,
): DocRecebimentoStage {
  if (doc.status === 'entregue' || doc.status === 'cancelada') return null;
  if (recebState.receivedMinutaIds.has(doc.id)) return 'recebido';
  if (recebState.veiculoRecebido) return 'em_recebimento';
  if (manifesto.status === 'em_viagem' || doc.status === 'em_transito') {
    return 'aguardando_recebimento';
  }
  return null;
}

export const COTACAO_STATUS_META: Record<CotacaoStatus, { label: string; colorClass: string; badgeClass: string }> = {
  rascunho: { label: 'Pendente (Rascunho)', colorClass: 'text-slate-700', badgeClass: 'bg-slate-100 text-slate-700 border-slate-300' },
  em_analise: { label: 'Pendente', colorClass: 'text-amber-700', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  enviada: { label: 'Enviada', colorClass: 'text-blue-700', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200' },
  aprovada: { label: 'Aprovada', colorClass: 'text-emerald-700', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  coleta_gerada: { label: 'Coleta Gerada', colorClass: 'text-[#EA580C]', badgeClass: 'bg-orange-50 text-[#C2410C] border-orange-300' },
  recusada: { label: 'Recusada', colorClass: 'text-red-700', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
  convertida: { label: 'Convertida em minuta', colorClass: 'text-emerald-800', badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  perdida: { label: 'Perdida', colorClass: 'text-red-700', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
};

export const APPROVAL_CHANNEL_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  manual: 'Manual',
};

export function generateApprovalToken(): string {
  const bytes = new Uint8Array(9);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function buildCotacaoApprovalUrl(token: string): string {
  if (typeof window === 'undefined') return `/?aprovarCotacao=${encodeURIComponent(token)}`;
  return `${window.location.origin}/?aprovarCotacao=${encodeURIComponent(token)}`;
}

export function normalizePhoneForWhatsApp(rawPhone?: string): string {
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

export function buildQuoteWhatsAppUrl(params: {
  phone?: string;
  numero: string;
  origem: string;
  destino: string;
  valorFrete: number;
  prazoDias: number;
  approvalUrl: string;
}): string {
  const text = `Cotação ${params.numero}: Seu frete ${params.origem} -> ${params.destino} ficou ${formatBRL(params.valorFrete)} - ${params.prazoDias} dia(s) útil(eis).\n\nClique para [APROVAR] ou [RECUSAR]:\n${params.approvalUrl}`;
  const normalized = normalizePhoneForWhatsApp(params.phone);
  return normalized
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildQuoteMailtoUrl(params: {
  email?: string;
  numero: string;
  clienteNome: string;
  origem: string;
  destino: string;
  pesoKg: number;
  cubagemM3: number;
  modal: ModalType;
  valorFrete: number;
  prazoDias: number;
  approvalUrl: string;
  enderecoColeta?: string;
}): string {
  const subject = `Proposta de Frete ${params.numero} — ${params.origem} → ${params.destino}`;
  const body = [
    `Olá, ${params.clienteNome}!`,
    '',
    `Segue sua cotação de frete ${params.numero}:`,
    `• Rota: ${params.origem} -> ${params.destino}`,
    `• Modal: ${params.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'}`,
    `• Peso / Cubagem: ${params.pesoKg} kg / ${params.cubagemM3} m³`,
    params.enderecoColeta ? `• Local de coleta: ${params.enderecoColeta}` : '',
    `• Valor total: ${formatBRL(params.valorFrete)}`,
    `• Prazo estimado: ${params.prazoDias} dia(s) útil(eis)`,
    '',
    'Para APROVAR (e agendar a coleta automaticamente) ou RECUSAR:',
    params.approvalUrl,
  ]
    .filter((line) => line !== undefined && line !== '')
    .join('\n');
  return `mailto:${encodeURIComponent(params.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function mapJanelaColetaToHorario(janela?: string): string {
  if (!janela) return '08:00 às 12:00 (Manhã)';
  const lower = janela.toLowerCase();
  if (lower.includes('manh')) return '08:00 às 12:00 (Manhã)';
  if (lower.includes('tard')) return '13:00 às 18:00 (Tarde)';
  return janela;
}

export const OCORRENCIA_STATUS_META: Record<OcorrenciaStatus, { label: string; colorClass: string }> = {
  aberta: { label: 'Aberta', colorClass: 'text-red-700' },
  em_tratativa: { label: 'Em tratativa', colorClass: 'text-amber-700' },
  resolvida: { label: 'Resolvida', colorClass: 'text-emerald-700' },
  estornada: { label: 'Estornada', colorClass: 'text-slate-500' },
};

export function isOcorrenciaAtiva(status?: OcorrenciaStatus): boolean {
  return status !== 'resolvida' && status !== 'estornada';
}

export const OCORRENCIA_ETAPAS_CRM: Array<{
  id: 'nova' | 'em_analise' | 'aguardando_cliente' | 'aguardando_operacao' | 'resolvida';
  label: string;
  shortLabel: string;
  headerBg: string;
  badgeCls: string;
}> = [
  { id: 'nova', label: 'Nova / Triagem', shortLabel: 'Nova', headerBg: 'bg-[#B91C1C]', badgeCls: 'bg-red-50 text-red-800 border-red-300' },
  { id: 'em_analise', label: 'Em Análise', shortLabel: 'Análise', headerBg: 'bg-[#1D4ED8]', badgeCls: 'bg-blue-50 text-blue-800 border-blue-300' },
  { id: 'aguardando_cliente', label: 'Aguardando Cliente', shortLabel: 'Ag. Cliente', headerBg: 'bg-[#B45309]', badgeCls: 'bg-amber-50 text-amber-900 border-amber-300' },
  { id: 'aguardando_operacao', label: 'Aguardando Operação', shortLabel: 'Ag. Operação', headerBg: 'bg-[#475569]', badgeCls: 'bg-slate-100 text-slate-800 border-slate-300' },
  { id: 'resolvida', label: 'Resolvida', shortLabel: 'Resolvida', headerBg: 'bg-[#15803D]', badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
];

export const OCORRENCIA_PRIORIDADE_META: Record<
  'baixa' | 'media' | 'alta' | 'urgente',
  { label: string; badgeCls: string }
> = {
  baixa: { label: 'Baixa', badgeCls: 'bg-slate-100 text-slate-700 border-slate-300' },
  media: { label: 'Média', badgeCls: 'bg-blue-50 text-blue-800 border-blue-200' },
  alta: { label: 'Alta', badgeCls: 'bg-orange-50 text-[#C2410C] border-orange-300' },
  urgente: { label: 'Urgente', badgeCls: 'bg-red-100 text-red-900 border-red-400' },
};

export const CRM_PERFIL_LABEL: Record<string, string> = {
  comercial: 'Comercial / CRM',
  sac: 'SAC / Atendimento',
  gerente: 'Gerente',
  operacional: 'Operacional',
};

export const CRM_TRATATIVA_CANAL_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  telefone: 'Telefone',
  nota_interna: 'Nota Interna',
  sistema: 'Sistema',
};

export const FINANCEIRO_STATUS_META: Record<FinanceiroStatus, { label: string; colorClass: string }> = {
  aberto: { label: 'Em aberto', colorClass: 'text-blue-700' },
  pago: { label: 'Pago', colorClass: 'text-emerald-700' },
  vencido: { label: 'Vencido', colorClass: 'text-red-700' },
  cancelado: { label: 'Cancelado', colorClass: 'text-slate-500' },
};

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatKg(value: number): string {
  return `${new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0)} kg`;
}

export function formatDateBR(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const match = isoOrDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return isoOrDate;
}

export function formatTimestampBR(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function formatIsoDateTimeBR(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, Math.round(days)));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function subtractDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - Math.max(0, Math.round(days)));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function timestampToISODate(
  ts?: { toDate?: () => Date } | string | null,
  fallback = '',
): string {
  if (!ts) return fallback;
  if (typeof ts === 'string') {
    const m = ts.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    }
    return fallback;
  }
  if (typeof ts.toDate === 'function') {
    const d = ts.toDate();
    if (!Number.isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
  }
  return fallback;
}

export function nextCotacaoNumero(cotacoes: Array<{ numero?: string }>): string {
  const year = new Date().getFullYear();
  let maxSeq = 100;
  for (const c of cotacoes) {
    const m = (c.numero || '').match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq && n < 999999) {
        maxSeq = n;
      }
    }
  }
  return `COT-${year}/${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateSeqCode(prefix: string, seqNumber?: number): string {
  if (seqNumber && seqNumber > 0) {
    return `${prefix}-${String(Math.round(seqNumber)).padStart(5, '0')}`;
  }
  return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function clampStr(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function clampNum(value: number | string, maxVal: number): number {
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(Number(parsed.toFixed(2)), maxVal);
}

export interface FreightCalcResult {
  pesoCubado: number;
  pesoTaxado: number;
  fretePeso: number;
  adValorem: number;
  gris: number;
  pedagio: number;
  total: number;
  prazoDias: number;
}

export function calculateFreight(params: {
  modal: ModalType;
  pesoKg: number;
  cubagemM3: number;
  valorNota: number;
  tabela?: TabelaFrete | null;
}): FreightCalcResult {
  const peso = Math.max(0, params.pesoKg);
  const cubagem = Math.max(0, params.cubagemM3);
  const valorNota = Math.max(0, params.valorNota);

  const fator = params.modal === 'aereo' ? 166.7 : 300;
  const pesoCubado = Number((cubagem * fator).toFixed(2));
  const pesoTaxado = Number(Math.max(peso, pesoCubado).toFixed(2));

  const valorPorKg = params.tabela
    ? params.tabela.valorPorKg
    : params.modal === 'aereo'
      ? 6.8
      : 1.45;
  const freteMinimo = params.tabela
    ? params.tabela.freteMinimo
    : params.modal === 'aereo'
      ? 145
      : 78;
  const adValoremPct = params.tabela
    ? params.tabela.adValoremPct
    : params.modal === 'aereo'
      ? 0.45
      : 0.3;
  const grisPct = params.tabela
    ? params.tabela.grisPct
    : params.modal === 'aereo'
      ? 0.25
      : 0.2;
  const pedagio = params.tabela
    ? params.tabela.pedagio
    : params.modal === 'aereo'
      ? 0
      : Math.max(12, Math.ceil(pesoTaxado / 100) * 8.5);
  const prazoDias = params.tabela
    ? params.tabela.prazoDias
    : params.modal === 'aereo'
      ? 1
      : 3;

  const fretePeso = Number(Math.max(freteMinimo, pesoTaxado * valorPorKg).toFixed(2));
  const adValorem = Number((valorNota * (adValoremPct / 100)).toFixed(2));
  const gris = Number((valorNota * (grisPct / 100)).toFixed(2));
  const pedagioFinal = Number(pedagio.toFixed(2));
  const total = Number((fretePeso + adValorem + gris + pedagioFinal).toFixed(2));

  return {
    pesoCubado,
    pesoTaxado,
    fretePeso,
    adValorem,
    gris,
    pedagio: pedagioFinal,
    total,
    prazoDias,
  };
}

// ---- Exportação CSV compatível com Microsoft Excel (UTF-8 BOM + ponto e vírgula) ----
export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const esc = (v: string | number) => {
    const str = String(v ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csv = [
    headers.map(esc).join(';'),
    ...rows.map((r) => r.map(esc).join(';')),
  ].join('\r\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---- Consultas Públicas de CNPJ e CEP (BrasilAPI / ViaCEP) ----
export interface CnpjResult {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  cidade: string;
  uf: string;
  cep: string;
  endereco: string;
  telefone: string;
  email: string;
}

export async function lookupCnpj(rawCnpj: string): Promise<CnpjResult> {
  const digits = rawCnpj.replace(/\D/g, '');
  if (digits.length !== 14) {
    throw new Error('Informe um CNPJ com 14 dígitos.');
  }
  const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`);
  if (!res.ok) {
    throw new Error('CNPJ não localizado na Receita Federal.');
  }
  const json = (await res.json()) as Record<string, string>;
  const logradouro = [json.descricao_tipo_de_logradouro, json.logradouro, json.numero]
    .filter(Boolean)
    .join(' ');
  const endereco = [logradouro, json.bairro].filter(Boolean).join(' - ');
  return {
    razaoSocial: json.razao_social || '',
    nomeFantasia: json.nome_fantasia || '',
    cnpj: digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'),
    cidade: json.municipio || '',
    uf: (json.uf || 'SP').toUpperCase(),
    cep: json.cep ? json.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2') : '',
    endereco,
    telefone: json.ddd_telefone_1 || '',
    email: json.email || '',
  };
}

export function formatCpfOrCnpj(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  }
  if (digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  if (digits.length > 11) {
    return digits
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }
  return digits
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

export interface PartyLookupResult {
  source: 'cadastro' | 'receita';
  nome: string;
  documento: string;
  cidade: string;
  uf: string;
  cidadeUf: string;
  cep: string;
  endereco: string;
  telefone: string;
  email: string;
}

export async function lookupPartyByDocument(
  rawDoc: string,
  clients: Array<{
    razaoSocial: string;
    documento: string;
    cidade: string;
    uf: string;
    cep?: string;
    endereco?: string;
    telefone?: string;
    email?: string;
  }>,
): Promise<PartyLookupResult> {
  const digits = rawDoc.replace(/\D/g, '');
  if (digits.length !== 11 && digits.length !== 14) {
    throw new Error('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).');
  }

  const matched = clients.find((c) => c.documento.replace(/\D/g, '') === digits);
  if (matched) {
    return {
      source: 'cadastro',
      nome: matched.razaoSocial,
      documento: formatCpfOrCnpj(digits),
      cidade: matched.cidade,
      uf: matched.uf.toUpperCase(),
      cidadeUf: matched.cidade && matched.uf ? `${matched.cidade} / ${matched.uf.toUpperCase()}` : matched.cidade || '',
      cep: matched.cep ?? '',
      endereco: matched.endereco ?? '',
      telefone: matched.telefone ?? '',
      email: matched.email ?? '',
    };
  }

  if (digits.length === 14) {
    const res = await lookupCnpj(digits);
    return {
      source: 'receita',
      nome: res.razaoSocial,
      documento: res.cnpj,
      cidade: res.cidade,
      uf: res.uf,
      cidadeUf: res.cidade && res.uf ? `${res.cidade} / ${res.uf}` : res.cidade || '',
      cep: res.cep,
      endereco: res.endereco,
      telefone: res.telefone,
      email: res.email,
    };
  }

  throw new Error('CPF não encontrado no cadastro de Clientes (#410). Preencha os dados manualmente.');
}

export interface CepResult {
  cep: string;
  endereco: string;
  cidade: string;
  uf: string;
}

export async function lookupCep(rawCep: string): Promise<CepResult> {
  const digits = rawCep.replace(/\D/g, '');
  if (digits.length !== 8) {
    throw new Error('Informe um CEP com 8 dígitos.');
  }
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cep/v2/${digits}`);
    if (res.ok) {
      const j = (await res.json()) as Record<string, string>;
      return {
        cep: digits.replace(/^(\d{5})(\d{3})$/, '$1-$2'),
        endereco: [j.street, j.neighborhood].filter(Boolean).join(' - '),
        cidade: j.city || '',
        uf: (j.state || 'SP').toUpperCase(),
      };
    }
  } catch {
    // Fallback para ViaCEP abaixo
  }
  const res2 = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
  if (!res2.ok) {
    throw new Error('Não foi possível consultar o CEP.');
  }
  const j2 = (await res2.json()) as Record<string, string | boolean>;
  if (j2.erro) {
    throw new Error('CEP não encontrado.');
  }
  return {
    cep: digits.replace(/^(\d{5})(\d{3})$/, '$1-$2'),
    endereco: [j2.logradouro as string, j2.bairro as string].filter(Boolean).join(' - '),
    cidade: (j2.localidade as string) || '',
    uf: ((j2.uf as string) || 'SP').toUpperCase(),
  };
}

// ---- Persistência local de prévia do Canhoto Digital (evita blobs grandes no Firestore) ----
export function saveCanhotoPreviewLocal(minutaId: string, dataUrl: string): void {
  try {
    localStorage.setItem(`brudam_pod_${minutaId}`, dataUrl);
  } catch {
    // Ignora limite de quota do navegador
  }
}

export function getCanhotoPreviewLocal(minutaId: string): string | null {
  try {
    return localStorage.getItem(`brudam_pod_${minutaId}`);
  } catch {
    return null;
  }
}

export function saveSignaturePreviewLocal(minutaId: string, dataUrl: string): void {
  try {
    localStorage.setItem(`brudam_sig_${minutaId}`, dataUrl);
  } catch {
    // Ignora limite de quota do navegador
  }
}

export function getSignaturePreviewLocal(minutaId: string): string | null {
  try {
    return localStorage.getItem(`brudam_sig_${minutaId}`);
  } catch {
    return null;
  }
}

// ---- Leitura e extração real da chave de 44 dígitos da NF-e (código de barras) ----
const IBGE_UF_MAP: Record<string, string> = {
  '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
  '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL',
  '28': 'SE', '29': 'BA', '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP',
  '41': 'PR', '42': 'SC', '43': 'RS',
  '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF',
};

export interface ParsedNfeBarcode {
  isChave44: boolean;
  raw: string;
  cleanDigits: string;
  chave44?: string;
  uf?: string;
  anoMes?: string;
  cnpjDigits?: string;
  cnpjFormatted?: string;
  modelo?: string;
  serie?: string;
  numeroNfe: string;
}

export function formatCnpjDigits(digits: string): string {
  const d = digits.replace(/\D/g, '');
  if (d.length !== 14) return digits;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function parseNfeBarcode(raw: string): ParsedNfeBarcode {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 44) {
    const ufCode = digits.slice(0, 2);
    const aa = digits.slice(2, 4);
    const mm = digits.slice(4, 6);
    const cnpjDigits = digits.slice(6, 20);
    const modelo = digits.slice(20, 22);
    const serieNum = parseInt(digits.slice(22, 25), 10);
    const nfeNum = parseInt(digits.slice(25, 34), 10);
    return {
      isChave44: true,
      raw: trimmed,
      cleanDigits: digits,
      chave44: digits,
      uf: IBGE_UF_MAP[ufCode],
      anoMes: `${mm}/20${aa}`,
      cnpjDigits,
      cnpjFormatted: formatCnpjDigits(cnpjDigits),
      modelo,
      serie: Number.isFinite(serieNum) ? String(serieNum) : digits.slice(22, 25),
      numeroNfe: Number.isFinite(nfeNum) ? String(nfeNum) : digits.slice(25, 34),
    };
  }
  return {
    isChave44: false,
    raw: trimmed,
    cleanDigits: digits,
    numeroNfe: trimmed.slice(0, 44),
  };
}

export function findMinutaByBarcode<
  T extends { numero: string; numeroNfe: string; awb?: string },
>(minutas: T[], rawToken: string): T | null {
  const token = rawToken.trim().toUpperCase().replace(/\s+/g, '');
  if (!token) return null;
  const parsed = parseNfeBarcode(rawToken);
  const digitsOnly = parsed.cleanDigits;

  // 1. Match exato por número do CT-e/Minuta, chave NF-e completa ou AWB
  const exact = minutas.find((m) => {
    const num = m.numero.trim().toUpperCase().replace(/\s+/g, '');
    const nfe = (m.numeroNfe ?? '').trim().toUpperCase().replace(/\s+/g, '');
    const awb = (m.awb ?? '').trim().toUpperCase().replace(/\s+/g, '');
    if (num === token || nfe === token || (awb && awb === token)) return true;
    if (digitsOnly.length === 44) {
      const mDigits = nfe.replace(/\D/g, '');
      if (mDigits === digitsOnly) return true;
      const mParsed = parseNfeBarcode(nfe);
      if (mDigits === parsed.numeroNfe || mParsed.numeroNfe === parsed.numeroNfe) return true;
    }
    return false;
  });
  if (exact) return exact;

  // 2. Match flexível (sufixo de minuta, número da NF-e contido na chave de 44 dígitos, AWB)
  return (
    minutas.find((m) => {
      const num = m.numero.trim().toUpperCase().replace(/\s+/g, '');
      const nfe = (m.numeroNfe ?? '').trim().toUpperCase().replace(/\s+/g, '');
      const mDigits = nfe.replace(/\D/g, '');
      const awb = (m.awb ?? '').trim().toUpperCase().replace(/\s+/g, '');
      if (num.includes(token) || (awb && awb.includes(token))) return true;
      if (nfe && nfe.includes(token)) return true;
      if (digitsOnly.length >= 4 && mDigits.includes(digitsOnly)) return true;
      if (mDigits.length === 44 && digitsOnly.length >= 3) {
        const mNum = parseNfeBarcode(mDigits).numeroNfe;
        if (mNum === digitsOnly.replace(/^0+/, '')) return true;
      }
      return false;
    }) ?? null
  );
}

// ---- Código de barras / Chave de Acesso CT-e (SEFAZ Modelo 57) e filtro estrito de leitura ----
const UF_TO_IBGE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(IBGE_UF_MAP).map(([code, uf]) => [uf, code]),
);

function calcMod11Dv(key43: string): string {
  let weight = 2;
  let sum = 0;
  for (let i = key43.length - 1; i >= 0; i -= 1) {
    sum += Number(key43[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rem = sum % 11;
  const dv = rem === 0 || rem === 1 ? 0 : 11 - rem;
  return String(dv);
}

export function extractSeqDigits(code: string): string {
  const digits = code.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/^0+/, '') || '0';
}

export function generateCteAccessKey(
  numeroMinuta: string,
  origem?: string,
  cnpj?: string,
  dateIso?: string,
): string {
  const ufMatch = (origem ?? '').match(/\/\s*([A-Z]{2})\s*$/i);
  const uf = ufMatch ? ufMatch[1].toUpperCase() : 'SP';
  const cUF = UF_TO_IBGE_MAP[uf] || '35';

  const datePart = dateIso?.match(/^(\d{4})-(\d{2})/);
  const aa = datePart ? datePart[1].slice(2, 4) : String(new Date().getFullYear()).slice(2, 4);
  const mm = datePart ? datePart[2] : String(new Date().getMonth() + 1).padStart(2, '0');
  const aamm = `${aa}${mm}`;

  const cleanCnpj = (cnpj ?? '').replace(/\D/g, '');
  const cnpj14 = cleanCnpj.length === 14 ? cleanCnpj : '12345678000195';

  const mod = '57'; // CT-e SEFAZ Modelo 57
  const serie = '001';
  const seqRaw = numeroMinuta.replace(/\D/g, '') || '1';
  const nCT = seqRaw.slice(-9).padStart(9, '0');
  const tpEmis = '1';
  const cCT = nCT.split('').reverse().join('').slice(0, 8).padStart(8, '0');

  const base43 = `${cUF}${aamm}${cnpj14}${mod}${serie}${nCT}${tpEmis}${cCT}`;
  return `${base43}${calcMod11Dv(base43)}`;
}

export type DocReadFilter = 'todos' | 'minuta' | 'cte' | 'nfe';
export type DetectedDocType = 'minuta' | 'cte' | 'nfe' | 'awb' | 'desconhecido';

export const DOC_READ_FILTERS: Array<{ id: DocReadFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'minuta', label: 'Minuta' },
  { id: 'cte', label: 'CT-e' },
  { id: 'nfe', label: 'NF-e' },
];

const DOC_TYPE_LABEL: Record<DetectedDocType, string> = {
  minuta: 'Minuta',
  cte: 'CT-e',
  nfe: 'NF-e',
  awb: 'AWB',
  desconhecido: 'não reconhecido',
};

const FILTER_LABEL: Record<DocReadFilter, string> = {
  todos: 'Todos',
  minuta: 'Minuta',
  cte: 'CT-e',
  nfe: 'NF-e',
};

export function matchMinutaByBarcodeWithFilter<
  T extends { numero: string; numeroNfe: string; awb?: string },
>(
  minutas: T[],
  rawToken: string,
  filter: DocReadFilter = 'todos',
): { doc: T | null; detectedType: DetectedDocType; error?: string } {
  const trimmed = rawToken.trim();
  const token = trimmed.toUpperCase().replace(/\s+/g, '');
  if (!token) return { doc: null, detectedType: 'desconhecido', error: 'Informe um código para leitura.' };

  const digits = token.replace(/\D/g, '');
  const isChave44 = digits.length === 44;
  const model44 = isChave44 ? digits.slice(20, 22) : '';

  // Detecta o tipo real do documento lido
  let detectedType: DetectedDocType = 'desconhecido';
  let cteDoc: T | null = null;
  let minutaDoc: T | null = null;
  let nfeDoc: T | null = null;
  let awbDoc: T | null = null;

  // Verifica match por Minuta (MIN-...)
  if (token.startsWith('MIN')) {
    detectedType = 'minuta';
    const seq = extractSeqDigits(token);
    minutaDoc =
      minutas.find((m) => m.numero.trim().toUpperCase().replace(/\s+/g, '') === token) ??
      minutas.find((m) => seq && extractSeqDigits(m.numero) === seq) ??
      null;
  } else if (isChave44 && model44 === '57') {
    // Chave 44 dígitos CT-e (Modelo 57)
    detectedType = 'cte';
    const nCTSeq = extractSeqDigits(digits.slice(25, 34));
    cteDoc =
      minutas.find((m) => nCTSeq && extractSeqDigits(m.numero) === nCTSeq) ??
      null;
  } else if (token.startsWith('CTE') || token.startsWith('CT-E')) {
    // Código textual CT-e (CTE-XXXXX)
    detectedType = 'cte';
    const seq = extractSeqDigits(token);
    cteDoc =
      minutas.find((m) => m.numero.trim().toUpperCase().replace(/\s+/g, '') === token) ??
      minutas.find((m) => seq && extractSeqDigits(m.numero) === seq) ??
      null;
  } else if (isChave44 && (model44 === '55' || model44 === '65')) {
    // Chave 44 dígitos NF-e / NFC-e (Modelo 55 / 65)
    detectedType = 'nfe';
    const nfeSeq = extractSeqDigits(digits.slice(25, 34));
    nfeDoc =
      minutas.find((m) => (m.numeroNfe ?? '').replace(/\D/g, '') === digits) ??
      minutas.find((m) => {
        const mDigits = (m.numeroNfe ?? '').replace(/\D/g, '');
        if (!mDigits) return false;
        if (mDigits.length === 44) return extractSeqDigits(mDigits.slice(25, 34)) === nfeSeq;
        return extractSeqDigits(mDigits) === nfeSeq;
      }) ??
      null;
  } else {
    // Código curto/numérico ou AWB: verifica em qual campo bate
    minutaDoc =
      minutas.find((m) => m.numero.trim().toUpperCase().replace(/\s+/g, '') === token) ?? null;
    if (minutaDoc) {
      detectedType = minutaDoc.numero.toUpperCase().startsWith('CTE') ? 'cte' : 'minuta';
    } else {
      nfeDoc =
        minutas.find((m) => {
          const nfe = (m.numeroNfe ?? '').trim().toUpperCase().replace(/\s+/g, '');
          const mDigits = nfe.replace(/\D/g, '');
          if (!nfe) return false;
          if (nfe === token) return true;
          if (digits.length >= 4 && mDigits === digits) return true;
          if (mDigits.length === 44 && digits.length >= 1) {
            return extractSeqDigits(mDigits.slice(25, 34)) === extractSeqDigits(digits);
          }
          if (digits.length >= 4 && mDigits.includes(digits)) return true;
          return false;
        }) ?? null;
      if (nfeDoc) {
        detectedType = 'nfe';
      } else {
        awbDoc =
          minutas.find((m) => {
            const awb = (m.awb ?? '').trim().toUpperCase().replace(/\s+/g, '');
            return awb && (awb === token || awb.includes(token));
          }) ?? null;
        if (awbDoc) {
          detectedType = 'awb';
        }
      }
    }
  }

  // Validação estrita da opção selecionada
  if (filter !== 'todos') {
    if (detectedType === 'desconhecido') {
      return {
        doc: null,
        detectedType,
        error: `Documento "${trimmed}" não encontrado no formato ${FILTER_LABEL[filter]}.`,
      };
    }
    if (detectedType !== filter) {
      return {
        doc: null,
        detectedType,
        error: `Leitura bloqueada: você selecionou "${FILTER_LABEL[filter]}", mas o código lido é ${DOC_TYPE_LABEL[detectedType]}. Altere o tipo ou selecione "Todos".`,
      };
    }
  }

  const resolvedDoc =
    filter === 'minuta'
      ? minutaDoc
      : filter === 'cte'
        ? cteDoc
        : filter === 'nfe'
          ? nfeDoc
          : minutaDoc ?? cteDoc ?? nfeDoc ?? awbDoc;

  if (!resolvedDoc) {
    return {
      doc: null,
      detectedType,
      error: `Documento "${trimmed}" (${DOC_TYPE_LABEL[detectedType]}) não encontrado na base de minutas/CT-es.`,
    };
  }

  return { doc: resolvedDoc, detectedType };
}

export interface DocumentCancelLock {
  locked: boolean;
  reason: string;
  linkedManifesto: Manifesto | null;
  linkedMinuta?: Minuta | null;
}

/**
 * Bloqueia o cancelamento de minutas/CT-es que já estão canceladas, entregues,
 * em trânsito ("na via" / saiu para entrega) ou vinculadas a alguma viagem/manifesto ativo ou encerrado.
 */
export function getMinutaCancelLock(
  minuta: Minuta,
  manifestos: Manifesto[],
): DocumentCancelLock {
  const linkedManifesto =
    manifestos.find(
      (m) => m.status !== 'cancelado' && Array.isArray(m.minutaIds) && m.minutaIds.includes(minuta.id),
    ) ?? null;

  if (minuta.status === 'cancelada') {
    return { locked: true, reason: 'Este documento já está cancelado.', linkedManifesto };
  }
  if (minuta.status === 'entregue') {
    return {
      locked: true,
      reason: 'Documento já entregue não pode ser cancelado.',
      linkedManifesto,
    };
  }
  if (minuta.status === 'em_transito' || minuta.status === 'saiu_entrega') {
    return {
      locked: true,
      reason: linkedManifesto
        ? `Documento em trânsito na viagem ${linkedManifesto.numero} e não pode ser cancelado.`
        : 'Documento já está em trânsito e não pode ser cancelado.',
      linkedManifesto,
    };
  }
  if (linkedManifesto) {
    return {
      locked: true,
      reason: `Documento vinculado à viagem ${linkedManifesto.numero} e não pode ser cancelado.`,
      linkedManifesto,
    };
  }
  return { locked: false, reason: '', linkedManifesto: null };
}

/**
 * Bloqueia o cancelamento de pedidos de coleta que já estão cancelados, concluídos,
 * em trânsito (em_rota) ou vinculados a uma minuta/CT-e ou viagem/manifesto não cancelado.
 */
export function getColetaCancelLock(
  coleta: Coleta,
  minutas: Minuta[],
  manifestos: Manifesto[],
): DocumentCancelLock {
  const linkedMinuta =
    minutas.find(
      (m) =>
        m.status !== 'cancelada' &&
        (m.coletaId === coleta.id ||
          (Boolean(m.coletaNumero) &&
            m.coletaNumero!.trim().toUpperCase() === coleta.numero.trim().toUpperCase())),
    ) ?? null;

  const colPlate = (coleta.veiculoPlaca || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const colDriver = (coleta.motoristaNome || '').trim().toLowerCase();

  const linkedManifesto =
    manifestos.find((m) => {
      if (m.status === 'cancelado') return false;
      if (linkedMinuta && Array.isArray(m.minutaIds) && m.minutaIds.includes(linkedMinuta.id)) {
        return true;
      }
      if (colPlate) {
        const manPlate = (m.veiculoPlaca || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        if (manPlate === colPlate && (!colDriver || m.motoristaNome.trim().toLowerCase() === colDriver)) {
          return true;
        }
      }
      return false;
    }) ?? null;

  if (coleta.status === 'cancelada') {
    return { locked: true, reason: 'Esta coleta já está cancelada.', linkedManifesto, linkedMinuta };
  }
  if (coleta.status === 'coletada') {
    return {
      locked: true,
      reason: 'Coleta já concluída não pode ser cancelada.',
      linkedManifesto,
      linkedMinuta,
    };
  }
  if (coleta.status === 'em_rota') {
    return {
      locked: true,
      reason: linkedManifesto
        ? `Coleta em trânsito na viagem ${linkedManifesto.numero} e não pode ser cancelada.`
        : 'Coleta já está em trânsito e não pode ser cancelada.',
      linkedManifesto,
      linkedMinuta,
    };
  }
  if (linkedMinuta) {
    return {
      locked: true,
      reason: `Coleta vinculada ao documento ${linkedMinuta.numero} e não pode ser cancelada.`,
      linkedManifesto,
      linkedMinuta,
    };
  }
  if (linkedManifesto) {
    return {
      locked: true,
      reason: `Coleta vinculada à viagem ${linkedManifesto.numero} e não pode ser cancelada.`,
      linkedManifesto,
      linkedMinuta,
    };
  }
  return { locked: false, reason: '', linkedManifesto: null, linkedMinuta: null };
}

export interface TripStartLock {
  locked: boolean;
  reason: string;
  isFinalized: boolean;
  allDocsFinished: boolean;
}

/**
 * Impede iniciar/despachar viagens que já estão finalizadas/canceladas, em trânsito,
 * ou cujos documentos vinculados já estão todos concluídos (entregues/cancelados).
 */
export function getManifestoStartLock(
  manifesto: Manifesto,
  minutas: Minuta[],
): TripStartLock {
  if (manifesto.status === 'encerrado') {
    return {
      locked: true,
      isFinalized: true,
      allDocsFinished: false,
      reason: 'Viagem já finalizada. Para ajustes, utilize o estorno da viagem.',
    };
  }
  if (manifesto.status === 'cancelado') {
    return {
      locked: true,
      isFinalized: true,
      allDocsFinished: false,
      reason: 'Viagem cancelada não pode ser iniciada.',
    };
  }
  if (manifesto.status === 'em_viagem') {
    return {
      locked: true,
      isFinalized: false,
      allDocsFinished: false,
      reason: 'Esta viagem já está em trânsito.',
    };
  }
  const ids = Array.isArray(manifesto.minutaIds) ? manifesto.minutaIds : [];
  if (ids.length > 0) {
    const idSet = new Set(ids);
    const linked = minutas.filter((m) => idSet.has(m.id));
    if (
      linked.length > 0 &&
      linked.every((m) => m.status === 'entregue' || m.status === 'cancelada')
    ) {
      return {
        locked: true,
        isFinalized: false,
        allDocsFinished: true,
        reason:
          'Todos os documentos desta viagem já estão concluídos/finalizados. Não é permitido iniciar a viagem.',
      };
    }
  }
  return {
    locked: false,
    isFinalized: false,
    allDocsFinished: false,
    reason: '',
  };
}

export interface ManifestoCancelLock {
  locked: boolean;
  reason: string;
  activeMinutasCount: number;
  ocorrenciasCount: number;
}

/**
 * Permite cancelar manifesto, despacho ou viagem somente se ainda não estiver em viagem/encerrado/cancelado,
 * não possuir documentos ativos vinculados e não tiver nenhuma ocorrência registrada nos documentos da viagem.
 */
export function getManifestoCancelLock(
  manifesto: Manifesto,
  minutas: Minuta[],
  ocorrencias: Ocorrencia[],
): ManifestoCancelLock {
  const ids = Array.isArray(manifesto.minutaIds) ? manifesto.minutaIds : [];
  const idSet = new Set(ids);
  const linkedMinutas = minutas.filter((m) => idSet.has(m.id));
  const activeMinutas = linkedMinutas.filter((m) => m.status !== 'cancelada');
  const linkedNums = new Set(
    linkedMinutas.map((m) => m.numero.trim().toUpperCase()).filter(Boolean),
  );
  const linkedOccs = ocorrencias.filter(
    (o) =>
      idSet.has(o.minutaId) ||
      (Boolean(o.minutaNumero) && linkedNums.has(o.minutaNumero.trim().toUpperCase())),
  );

  if (manifesto.status === 'cancelado') {
    return {
      locked: true,
      activeMinutasCount: activeMinutas.length,
      ocorrenciasCount: linkedOccs.length,
      reason: 'Este manifesto/despacho já está cancelado.',
    };
  }
  if (manifesto.status === 'encerrado') {
    return {
      locked: true,
      activeMinutasCount: activeMinutas.length,
      ocorrenciasCount: linkedOccs.length,
      reason: 'Viagem/manifesto já finalizado. Para ajustes, utilize o estorno.',
    };
  }
  if (manifesto.status === 'em_viagem') {
    return {
      locked: true,
      activeMinutasCount: activeMinutas.length,
      ocorrenciasCount: linkedOccs.length,
      reason: 'Manifesto/despacho já está em viagem e não pode ser cancelado.',
    };
  }
  if (linkedOccs.length > 0) {
    return {
      locked: true,
      activeMinutasCount: activeMinutas.length,
      ocorrenciasCount: linkedOccs.length,
      reason: `Há ${linkedOccs.length} ocorrência(s) vinculada(s) aos documentos desta viagem. Cancelamento bloqueado.`,
    };
  }
  if (activeMinutas.length > 0) {
    return {
      locked: true,
      activeMinutasCount: activeMinutas.length,
      ocorrenciasCount: 0,
      reason: `Há ${activeMinutas.length} documento(s) vinculado(s) a este manifesto/despacho. Desvincule antes de cancelar.`,
    };
  }
  return {
    locked: false,
    activeMinutasCount: 0,
    ocorrenciasCount: 0,
    reason: '',
  };
}

/**
 * Normaliza nome de motorista/pessoa para comparação sem acentos, caixa ou espaços duplicados.
 */
export function normalizePersonName(name?: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Verifica se o motorista já possui uma viagem/manifesto com status `em_viagem`.
 * Retorna o manifesto conflitante ou `null` se estiver livre.
 */
export function findActiveTripForDriver(
  manifestos: Manifesto[],
  motoristaNome: string,
  excludeManifestoId?: string,
): Manifesto | null {
  const target = normalizePersonName(motoristaNome);
  if (!target) return null;
  return (
    manifestos.find(
      (m) =>
        m.id !== excludeManifestoId &&
        m.status === 'em_viagem' &&
        normalizePersonName(m.motoristaNome) === target,
    ) ?? null
  );
}

/**
 * Resolve o motorista vinculado a uma placa:
 * 1) Última viagem/manifesto registrada para a placa
 * 2) Última coleta registrada para a placa
 * 3) Proprietário do veículo cadastrado (quando corresponde a um motorista cadastrado ou vínculo agregado/terceiro)
 */
export function findDriverByPlate(params: {
  rawPlate: string;
  vehicles: Array<{
    placa: string;
    modelo: string;
    tipoVeiculo: string;
    capacidadeKg: number;
    vinculo?: string;
    proprietario?: string;
  }>;
  drivers: Array<{ nome: string }>;
  manifestos: Manifesto[];
  coletas: Array<{ numero: string; veiculoPlaca?: string; motoristaNome?: string; dataColeta?: string }>;
}): {
  motoristaNome: string;
  sourceLabel: string;
  vehicle: {
    placa: string;
    modelo: string;
    tipoVeiculo: string;
    capacidadeKg: number;
    vinculo?: string;
    proprietario?: string;
  } | null;
} {
  const normPlate = params.rawPlate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (!normPlate || normPlate.length < 4) {
    return { motoristaNome: '', sourceLabel: '', vehicle: null };
  }

  const vehicle =
    params.vehicles.find(
      (v) => v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate,
    ) ?? null;

  // 1) Última viagem/manifesto com essa placa
  const latestManifesto = [...params.manifestos]
    .sort((a, b) => (b.dataSaida || '').localeCompare(a.dataSaida || ''))
    .find(
      (m) =>
        m.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate &&
        (m.motoristaNome || '').trim().length > 0,
    );

  if (latestManifesto) {
    return {
      motoristaNome: latestManifesto.motoristaNome.trim(),
      sourceLabel: `última viagem ${latestManifesto.numero}`,
      vehicle,
    };
  }

  // 2) Última coleta com essa placa
  const latestColeta = [...params.coletas]
    .sort((a, b) => (b.dataColeta || '').localeCompare(a.dataColeta || ''))
    .find(
      (c) =>
        (c.veiculoPlaca || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate &&
        (c.motoristaNome || '').trim().length > 0,
    );

  if (latestColeta?.motoristaNome) {
    return {
      motoristaNome: latestColeta.motoristaNome.trim(),
      sourceLabel: `última coleta ${latestColeta.numero}`,
      vehicle,
    };
  }

  // 3) Proprietário do veículo cadastrado (prioriza match exato em motoristas)
  const propRaw = (vehicle?.proprietario || '').trim();
  if (propRaw) {
    const propNorm = normalizePersonName(propRaw);
    const matchedDriver = params.drivers.find(
      (d) => normalizePersonName(d.nome) === propNorm,
    );
    if (matchedDriver) {
      return {
        motoristaNome: matchedDriver.nome.trim(),
        sourceLabel: `cadastro do veículo ${vehicle?.placa}`,
        vehicle,
      };
    }
    if (vehicle?.vinculo && vehicle.vinculo !== 'Próprio') {
      return {
        motoristaNome: propRaw,
        sourceLabel: `proprietário vinculado à placa ${vehicle.placa}`,
        vehicle,
      };
    }
  }

  return { motoristaNome: '', sourceLabel: '', vehicle };
}


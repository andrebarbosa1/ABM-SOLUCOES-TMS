import React, { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Webhook,
} from 'lucide-react';
import {
  createRecord,
  deleteRecord,
  registerIntegracaoLog,
  updateRecord,
} from '../../lib/tmsService';
import {
  clampStr,
  exportToCsv,
  formatTimestampBR,
  generateDocId,
} from '../../lib/tmsUtils';
import {
  IntegracaoAmbiente,
  IntegracaoConector,
  IntegracaoConectorStatus,
  IntegracaoWebhook,
  TmsDataState,
} from '../../lib/types';
import { useModuleSubnavPortal } from '../ModuleSubnavContext';
import { Field, ModalShell, btnPrimaryCls, btnSecondaryCls, inputCls } from '../UiPrimitives';

interface ConnectorTemplate {
  chave: string;
  titulo: string;
  categoria: string;
  provedorPadrao: string;
  ambientePadrao: IntegracaoAmbiente;
  sugestaoEndpoint: string;
  sugestaoSecretRef: string;
  provedoresOpcoes: string[];
}

const DEFAULT_CONNECTORS: ConnectorTemplate[] = [
  {
    chave: 'google_maps',
    titulo: 'API de Mapas e Roteirização',
    categoria: 'mapas',
    provedorPadrao: 'google_maps',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: 'https://routes.googleapis.com',
    sugestaoSecretRef: 'GOOGLE_MAPS_API_KEY',
    provedoresOpcoes: ['google_maps', 'mapbox', 'here_maps', 'openrouteservice'],
  },
  {
    chave: 'atm_averbacao',
    titulo: 'Averbação de Cargas (AT&M / Porto)',
    categoria: 'averbacao',
    provedorPadrao: 'atm',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: 'https://webserver.averba.com.br',
    sugestaoSecretRef: 'ATM_AVERBACAO_TOKEN',
    provedoresOpcoes: ['atm', 'porto_seguro', 'elt', 'tokiomarine'],
  },
  {
    chave: 'efrete_ciot',
    titulo: 'CIOT / Pagamento de Frete (ANTT)',
    categoria: 'ciot',
    provedorPadrao: 'efrete',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: 'https://api.efrete.com.br',
    sugestaoSecretRef: 'EFRETE_CIOT_TOKEN',
    provedoresOpcoes: ['efrete', 'repom', 'pamcard', 'target'],
  },
  {
    chave: 'asaas_boleto',
    titulo: 'Cobrança Bancária & Boletos',
    categoria: 'banco_boleto',
    provedorPadrao: 'asaas',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: 'https://sandbox.asaas.com/api/v3',
    sugestaoSecretRef: 'ASAAS_API_KEY',
    provedoresOpcoes: ['asaas', 'inter', 'cora', 'itau', 'sicoob'],
  },
  {
    chave: 'procedda_edi',
    titulo: 'EDI NOTFIS / OCOREN / CONEMB',
    categoria: 'edi_ocoren',
    provedorPadrao: 'procedda',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: '',
    sugestaoSecretRef: 'EDI_SFTP_SECRET',
    provedoresOpcoes: ['procedda', 'neogrid', 'tivit', 'sftp_custom'],
  },
  {
    chave: 'sascar_rastreador',
    titulo: 'Rastreador / Telemetria Veicular',
    categoria: 'rastreador',
    provedorPadrao: 'sascar',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: 'https://api.sascar.com.br',
    sugestaoSecretRef: 'SASCAR_API_TOKEN',
    provedoresOpcoes: ['sascar', 'omnilink', 'autotrac', 'onixsat', 'cobli'],
  },
  {
    chave: 'focus_cte',
    titulo: 'SEFAZ / CT-e (Provedor Autorizado)',
    categoria: 'sefaz_cte',
    provedorPadrao: 'focus_nfe',
    ambientePadrao: 'HOMOLOGATION',
    sugestaoEndpoint: 'https://homologacao.focusnfe.com.br',
    sugestaoSecretRef: 'FOCUS_NFE_CTE_TOKEN',
    provedoresOpcoes: ['focus_nfe', 'nuvem_fiscal', 'tecnospeed', 'webmania'],
  },
  {
    chave: 'focus_mdfe',
    titulo: 'SEFAZ / MDF-e',
    categoria: 'sefaz_mdfe',
    provedorPadrao: 'focus_nfe',
    ambientePadrao: 'HOMOLOGATION',
    sugestaoEndpoint: 'https://homologacao.focusnfe.com.br',
    sugestaoSecretRef: 'FOCUS_NFE_MDFE_TOKEN',
    provedoresOpcoes: ['focus_nfe', 'nuvem_fiscal', 'tecnospeed', 'webmania'],
  },
  {
    chave: 'meta_whatsapp',
    titulo: 'WhatsApp Business Cloud API',
    categoria: 'whatsapp',
    provedorPadrao: 'meta_cloud',
    ambientePadrao: 'SANDBOX',
    sugestaoEndpoint: 'https://graph.facebook.com/v20.0',
    sugestaoSecretRef: 'META_WA_CLOUD_TOKEN',
    provedoresOpcoes: ['meta_cloud', 'z_api', 'evolution_api', 'twilio'],
  },
];

const STATUS_BADGE_META: Record<
  IntegracaoConectorStatus,
  { label: string; cls: string }
> = {
  nao_configurada: {
    label: 'NÃO CONFIGURADA',
    cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  },
  configurada: {
    label: 'CONFIGURADA',
    cls: 'bg-blue-50 text-[#1D4ED8] border-blue-200',
  },
  ativa: {
    label: 'ATIVA',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  },
  pausada: {
    label: 'PAUSADA',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  erro: {
    label: 'ERRO',
    cls: 'bg-red-50 text-red-700 border-red-300',
  },
};

const WEBHOOK_EVENTOS = [
  'coleta.criada',
  'coleta.coletada',
  'minuta.emitida',
  'minuta.em_transito',
  'minuta.entregue',
  'ocorrencia.aberta',
  'ocorrencia.resolvida',
  'manifesto.iniciado',
  'manifesto.encerrado',
  'financeiro.pago',
] as const;

function padRight(v: string, len: number): string {
  return (v || '').replace(/[\r\n]/g, ' ').slice(0, len).padEnd(len, ' ');
}

function padLeftZero(v: string | number, len: number): string {
  return String(v ?? '').replace(/\D/g, '').slice(-len).padStart(len, '0');
}

export function IntegracoesScreen({
  uid,
  operatorLabel,
  data,
  canEdit,
  onRefresh,
  onNotify,
}: {
  uid: string;
  operatorLabel: string;
  data: TmsDataState;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'conectores' | 'webhooks' | 'logs'>('conectores');
  const [refreshing, setRefreshing] = useState(false);

  // Modal de configuração do conector
  const [editingTpl, setEditingTpl] = useState<ConnectorTemplate | null>(null);
  const [cfgProvedor, setCfgProvedor] = useState('');
  const [cfgAmbiente, setCfgAmbiente] = useState<IntegracaoAmbiente>('SANDBOX');
  const [cfgEndpoint, setCfgEndpoint] = useState('');
  const [cfgSecretRef, setCfgSecretRef] = useState('');
  const [cfgStatus, setCfgStatus] = useState<IntegracaoConectorStatus>('configurada');
  const [cfgTimeout, setCfgTimeout] = useState('15000');
  const [cfgRetries, setCfgRetries] = useState('3');
  const [cfgObs, setCfgObs] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  // Modal de webhook
  const [webhookModalOpen, setWebhookModalOpen] = useState(false);
  const [editingWebhook, setEditingWebhook] = useState<IntegracaoWebhook | null>(null);
  const [whNome, setWhNome] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whSecretHeaderRef, setWhSecretHeaderRef] = useState('');
  const [whEventos, setWhEventos] = useState<string[]>(['minuta.entregue', 'ocorrencia.aberta']);
  const [whAtivo, setWhAtivo] = useState(true);
  const [whObs, setWhObs] = useState('');
  const [savingWh, setSavingWh] = useState(false);

  // Filtro de logs
  const [logStatusFilter, setLogStatusFilter] = useState<'todos' | 'sucesso' | 'erro' | 'pendente'>('todos');
  const [logSearch, setLogSearch] = useState('');

  const conectorByChave = useMemo(() => {
    const map = new Map<string, IntegracaoConector>();
    for (const c of data.integracoesConectores) {
      map.set(c.chave, c);
    }
    return map;
  }, [data.integracoesConectores]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return data.integracoesLogs.filter((l) => {
      if (logStatusFilter !== 'todos' && l.status !== logStatusFilter) return false;
      if (!q) return true;
      return (
        l.origem.toLowerCase().includes(q) ||
        l.evento.toLowerCase().includes(q) ||
        l.mensagem.toLowerCase().includes(q) ||
        (l.referencia ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.integracoesLogs, logStatusFilter, logSearch]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      onNotify('Central de Integrações atualizada.');
    } finally {
      setRefreshing(false);
    }
  };

  const openConfigModal = (tpl: ConnectorTemplate) => {
    const saved = conectorByChave.get(tpl.chave);
    setEditingTpl(tpl);
    setCfgProvedor(saved?.provedor || tpl.provedorPadrao);
    setCfgAmbiente(saved?.ambiente || tpl.ambientePadrao);
    setCfgEndpoint(saved?.endpoint || '');
    setCfgSecretRef(saved?.secretRef || '');
    setCfgStatus(
      saved?.status && saved.status !== 'nao_configurada'
        ? saved.status
        : 'configurada',
    );
    setCfgTimeout(String(saved?.timeoutMs ?? 15000));
    setCfgRetries(String(saved?.maxRetries ?? 3));
    setCfgObs(saved?.observacoes || '');
  };

  const handleSaveConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    if (!canEdit) {
      onNotify('Apenas Administrador ou Gerente pode alterar integrações.', 'error');
      return;
    }
    const endpoint = cfgEndpoint.trim();
    if (endpoint && !endpoint.startsWith('https://')) {
      onNotify('O endpoint deve iniciar com https:// para segurança.', 'error');
      return;
    }
    const secretRef = cfgSecretRef.trim();
    if (secretRef && !/^[A-Za-z0-9_.-]{1,80}$/.test(secretRef)) {
      onNotify(
        'Use apenas o nome da referência no servidor (ex.: FOCUS_NFE_TOKEN), sem espaços ou chaves brutas.',
        'error',
      );
      return;
    }

    setSavingCfg(true);
    try {
      const existing = conectorByChave.get(editingTpl.chave);
      const docId = existing?.id || `CON-${uid.slice(0, 12)}-${editingTpl.chave}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const payload = {
        chave: editingTpl.chave,
        titulo: clampStr(editingTpl.titulo, 120),
        categoria: clampStr(editingTpl.categoria, 40),
        provedor: clampStr(cfgProvedor || editingTpl.provedorPadrao, 60),
        ambiente: cfgAmbiente,
        endpoint: clampStr(endpoint, 240),
        secretRef: clampStr(secretRef, 80),
        status: cfgStatus,
        errosCount: existing?.errosCount ?? 0,
        timeoutMs: Math.max(1000, Math.min(120000, Math.round(Number(cfgTimeout) || 15000))),
        maxRetries: Math.max(0, Math.min(10, Math.round(Number(cfgRetries) || 3))),
        ultimoTesteEm: new Date().toISOString(),
        observacoes: clampStr(cfgObs, 400),
      };

      if (existing) {
        await updateRecord('integracoes_conectores', existing.id, payload);
      } else {
        await createRecord('integracoes_conectores', docId, uid, payload);
      }

      await registerIntegracaoLog({
        uid,
        tipo: 'conector',
        origem: editingTpl.categoria,
        evento: 'configuracao_salva',
        referencia: `${payload.provedor} (${payload.ambiente})`,
        status: 'sucesso',
        httpStatus: 200,
        tentativas: 1,
        mensagem: `Conector "${editingTpl.titulo}" salvo com status ${STATUS_BADGE_META[cfgStatus].label}.`,
        executadoPor: operatorLabel,
      }).catch(() => {});

      await onRefresh();
      setEditingTpl(null);
      onNotify(`Conector "${editingTpl.titulo}" atualizado.`);
    } catch (err) {
      console.error(err);
      onNotify('Não foi possível salvar a configuração do conector.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const openWebhookModal = (wh?: IntegracaoWebhook) => {
    setEditingWebhook(wh ?? null);
    setWhNome(wh?.nome ?? '');
    setWhUrl(wh?.url ?? '');
    setWhSecretHeaderRef(wh?.secretHeaderRef ?? '');
    setWhEventos(wh?.eventos?.length ? [...wh.eventos] : ['minuta.entregue', 'ocorrencia.aberta']);
    setWhAtivo(wh ? wh.ativo : true);
    setWhObs(wh?.observacoes ?? '');
    setWebhookModalOpen(true);
  };

  const toggleWebhookEvento = (ev: string) => {
    setWhEventos((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev],
    );
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onNotify('Apenas Administrador ou Gerente pode gerenciar webhooks.', 'error');
      return;
    }
    const nome = whNome.trim();
    const url = whUrl.trim();
    const secretHeaderRef = whSecretHeaderRef.trim();
    if (nome.length < 2) {
      onNotify('Informe o nome do webhook.', 'error');
      return;
    }
    if (!url.startsWith('https://')) {
      onNotify('A URL do webhook deve iniciar com https://.', 'error');
      return;
    }
    if (secretHeaderRef && !/^[A-Za-z0-9_.-]{1,80}$/.test(secretHeaderRef)) {
      onNotify('Informe apenas o nome da referência do header secreto (sem espaços).', 'error');
      return;
    }
    if (whEventos.length === 0) {
      onNotify('Selecione ao menos um evento para o webhook.', 'error');
      return;
    }

    setSavingWh(true);
    try {
      const payload = {
        nome: clampStr(nome, 100),
        url: clampStr(url, 240),
        eventos: whEventos.slice(0, 15),
        secretHeaderRef: clampStr(secretHeaderRef, 80),
        ativo: whAtivo,
        errosCount: editingWebhook?.errosCount ?? 0,
        observacoes: clampStr(whObs, 300),
      };
      if (editingWebhook) {
        await updateRecord('integracoes_webhooks', editingWebhook.id, payload);
      } else {
        await createRecord('integracoes_webhooks', generateDocId('WH'), uid, payload);
      }
      await registerIntegracaoLog({
        uid,
        tipo: 'webhook',
        origem: payload.nome,
        evento: editingWebhook ? 'webhook_atualizado' : 'webhook_criado',
        referencia: payload.url,
        status: 'sucesso',
        httpStatus: 200,
        tentativas: 1,
        mensagem: `Webhook "${payload.nome}" salvo (${payload.eventos.length} evento(s)).`,
        executadoPor: operatorLabel,
      }).catch(() => {});
      await onRefresh();
      setWebhookModalOpen(false);
      onNotify(`Webhook "${payload.nome}" salvo.`);
    } catch (err) {
      console.error(err);
      onNotify('Erro ao salvar webhook.', 'error');
    } finally {
      setSavingWh(false);
    }
  };

  const handleToggleWebhookAtivo = async (wh: IntegracaoWebhook) => {
    if (!canEdit) {
      onNotify('Apenas Administrador ou Gerente pode alterar webhooks.', 'error');
      return;
    }
    try {
      await updateRecord('integracoes_webhooks', wh.id, { ativo: !wh.ativo });
      await onRefresh();
      onNotify(`Webhook "${wh.nome}" ${!wh.ativo ? 'ativado' : 'pausado'}.`);
    } catch {
      onNotify('Não foi possível alterar o status do webhook.', 'error');
    }
  };

  const handleDeleteWebhook = async (wh: IntegracaoWebhook) => {
    if (!canEdit) {
      onNotify('Apenas Administrador ou Gerente pode excluir webhooks.', 'error');
      return;
    }
    try {
      await deleteRecord('integracoes_webhooks', wh.id);
      await onRefresh();
      onNotify(`Webhook "${wh.nome}" removido.`);
    } catch {
      onNotify('Não foi possível excluir o webhook.', 'error');
    }
  };

  const handleRegisterWebhookTest = async (wh: IntegracaoWebhook) => {
    try {
      await registerIntegracaoLog({
        uid,
        tipo: 'webhook',
        origem: wh.nome,
        evento: 'ping_validacao',
        referencia: wh.url,
        status: 'pendente',
        tentativas: 1,
        mensagem: 'Solicitação de disparo registrada na fila (requer endpoint server-side configurado).',
        executadoPor: operatorLabel,
      });
      await onRefresh();
      setTab('logs');
      onNotify(`Evento de teste registrado para "${wh.nome}" em Logs & Tentativas.`);
    } catch {
      onNotify('Não foi possível registrar o teste do webhook.', 'error');
    }
  };

  const handleExportEdiOcoren = async () => {
    const now = new Date();
    const ddmm = `${String(now.getDate()).padStart(2, '0')}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const yy = String(now.getFullYear()).slice(-2);
    const hhmm = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const cnpj = (data.workspace?.cnpj || '00000000000000').replace(/\D/g, '');
    const company = data.workspace?.companyName || 'TRANSPORTADORA';

    const lines: string[] = [];
    // Registro 000 - Cabeçalho de Intercâmbio (PROCEDDA OCOREN 3.1)
    lines.push(
      `000${padRight(company, 35)}${padRight('DESTINATARIO EDI', 35)}${ddmm}${yy}${hhmm}OCOREN${ddmm}${padRight('', 24)}`,
    );
    // Registro 340 - Cabeçalho do Documento
    lines.push(`340OCORR${ddmm}${padRight('', 108)}`);
    // Registro 341 - Dados da Transportadora
    lines.push(`341${padLeftZero(cnpj, 14)}${padRight(company, 40)}${padRight('', 63)}`);

    // Registros 342 - Ocorrências de Entrega
    const ocorrencias = data.ocorrencias;
    for (const occ of ocorrencias) {
      const min = data.minutas.find((m) => m.id === occ.minutaId);
      const nfeNum = (min?.numeroNfe || occ.minutaNumero).replace(/\D/g, '');
      const remDoc = (min?.remetenteDoc || '').replace(/\D/g, '');
      lines.push(
        `342${padLeftZero(remDoc, 14)}001${padLeftZero(nfeNum, 8)}${padLeftZero(occ.codigo, 2)}${ddmm}${yy}${hhmm}00${padRight(occ.motivo, 70)}`,
      );
    }

    // Se não houver ocorrências, incluir entregas realizadas como código 01
    if (ocorrencias.length === 0) {
      const entregues = data.minutas.filter((m) => m.status === 'entregue');
      for (const m of entregues) {
        lines.push(
          `342${padLeftZero(m.remetenteDoc || '', 14)}001${padLeftZero(m.numeroNfe || m.numero, 8)}01${ddmm}${yy}${hhmm}00${padRight('ENTREGA REALIZADA', 70)}`,
        );
      }
    }

    const filename = `OCOREN_${ddmm}${yy}_${hhmm}.txt`;
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    try {
      await registerIntegracaoLog({
        uid,
        tipo: 'edi',
        origem: 'edi_ocoren',
        evento: 'exportacao_ocoren',
        referencia: filename,
        status: 'sucesso',
        httpStatus: 200,
        tentativas: 1,
        mensagem: `Arquivo PROCEDDA ${filename} gerado com ${Math.max(0, lines.length - 3)} registro(s) de ocorrência.`,
        executadoPor: operatorLabel,
      });
      await onRefresh();
    } catch {
      // Mantém download concluído mesmo se o log falhar
    }
    onNotify(`Arquivo EDI ${filename} exportado com sucesso.`);
  };

  // Barra superior de abas ancorada logo abaixo do menu principal (estilo referência)
  const subnavBar = (
    <div className="bg-white border-b border-[#CFD6DF] px-2.5 sm:px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 relative z-40">
      <div className="flex items-center gap-1.5 overflow-x-auto brudam-scroll">
        <button
          type="button"
          onClick={() => setTab('conectores')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-[4px] border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            tab === 'conectores'
              ? 'bg-[#0B4F9C] border-[#0B4F9C] text-white font-bold shadow-xs'
              : 'bg-white border-[#CBD5E1] text-[#1E3A5F] font-semibold hover:bg-[#EFF6FF]'
          }`}
        >
          <Plug className="w-3.5 h-3.5" />
          <span>Conectores ({DEFAULT_CONNECTORS.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('webhooks')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-[4px] border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            tab === 'webhooks'
              ? 'bg-[#0B4F9C] border-[#0B4F9C] text-white font-bold shadow-xs'
              : 'bg-white border-[#CBD5E1] text-[#1E3A5F] font-semibold hover:bg-[#EFF6FF]'
          }`}
        >
          <Webhook className="w-3.5 h-3.5" />
          <span>Webhooks ({data.integracoesWebhooks.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-[4px] border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            tab === 'logs'
              ? 'bg-[#0B4F9C] border-[#0B4F9C] text-white font-bold shadow-xs'
              : 'bg-white border-[#CBD5E1] text-[#1E3A5F] font-semibold hover:bg-[#EFF6FF]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Logs &amp; Tentativas ({data.integracoesLogs.length})</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleExportEdiOcoren}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-[4px] text-[12px] font-semibold text-[#1E293B] cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-[#334155]" />
          <span>Exportar EDI OCOREN</span>
        </button>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          title="Atualizar integrações"
          className="inline-flex items-center justify-center w-8 h-[32px] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-[4px] text-[#334155] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );

  const subnavPortal = useModuleSubnavPortal(subnavBar);

  return (
    <div className="min-h-full bg-[#F1F5F9] flex flex-col">
      {subnavPortal}

      <div className="flex-1 p-3 sm:p-4">
        {/* ABA 1 — CONECTORES (9) */}
        {tab === 'conectores' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {DEFAULT_CONNECTORS.map((tpl) => {
              const saved = conectorByChave.get(tpl.chave);
              const status: IntegracaoConectorStatus = saved?.status ?? 'nao_configurada';
              const badge = STATUS_BADGE_META[status];
              const provedor = saved?.provedor || tpl.provedorPadrao;
              const ambiente = saved?.ambiente || tpl.ambientePadrao;
              const endpoint = saved?.endpoint || '';
              const secretRef = saved?.secretRef || '';
              const erros = saved?.errosCount ?? 0;

              return (
                <article
                  key={tpl.chave}
                  className="bg-white border border-[#CBD5E1] rounded-[4px] p-3.5 flex flex-col justify-between min-h-[146px] hover:border-[#94A3B8] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[13px] font-bold text-[#0F172A] leading-snug">
                        {tpl.titulo}
                      </h3>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold border rounded-[3px] whitespace-nowrap shrink-0 ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                      {tpl.categoria} • {provedor} • {ambiente}
                    </div>

                    <div className="mt-2.5 space-y-0.5 text-[11px] text-[#334155]">
                      <div className="truncate">
                        <span className="font-medium text-[#475569]">Endpoint:</span>{' '}
                        <span className="font-mono text-[#0F172A]">
                          {endpoint || 'Não configurado'}
                        </span>
                      </div>
                      <div className="truncate">
                        <span className="font-medium text-[#475569]">Ref. Secret (Servidor):</span>{' '}
                        <span className="font-mono text-[#0F172A]">{secretRef || '—'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold ${
                        erros > 0 ? 'text-red-700' : 'text-[#64748B]'
                      }`}
                    >
                      Erros: {erros}
                    </span>
                    <button
                      type="button"
                      onClick={() => openConfigModal(tpl)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-[3px] text-[11px] font-bold text-[#1E293B] cursor-pointer transition-colors"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#475569]" />
                      <span>Configurar</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* ABA 2 — WEBHOOKS */}
        {tab === 'webhooks' && (
          <div className="bg-white border border-[#CBD5E1] rounded-[4px] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-bold text-[#0F172A]">Webhooks de Saída</h2>
                <p className="text-[11px] text-[#475569]">
                  Notificações HTTPS para ERPs, torres de terceiros e portais de clientes.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openWebhookModal()}
                  className={btnPrimaryCls}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Webhook</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-bold uppercase text-[#334155] text-left">
                    <th className="py-2 px-3">Nome / URL</th>
                    <th className="py-2 px-3">Eventos</th>
                    <th className="py-2 px-3">Ref. Secret Header</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.integracoesWebhooks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-[#64748B]">
                        Nenhum webhook cadastrado ainda. Clique em <strong>Novo Webhook</strong> para configurar.
                      </td>
                    </tr>
                  ) : (
                    data.integracoesWebhooks.map((wh) => (
                      <tr key={wh.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-3">
                          <div className="font-bold text-[#0F172A]">{wh.nome}</div>
                          <div className="font-mono text-[10px] text-[#475569] truncate max-w-[300px]">
                            {wh.url}
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1 max-w-[280px]">
                            {wh.eventos.map((ev) => (
                              <span
                                key={ev}
                                className="px-1.5 py-0.5 bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] font-mono text-[10px] rounded-[2px]"
                              >
                                {ev}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 px-3 font-mono text-[#334155]">
                          {wh.secretHeaderRef || '—'}
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => handleToggleWebhookAtivo(wh)}
                            className={`px-2 py-0.5 text-[10px] font-bold border rounded-[3px] cursor-pointer ${
                              wh.ativo
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            {wh.ativo ? 'ATIVO' : 'PAUSADO'}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleRegisterWebhookTest(wh)}
                              title="Registrar teste em Logs"
                              className="px-2 py-1 bg-white border border-[#CBD5E1] rounded-[3px] text-[10px] font-bold text-[#0B4F9C] hover:bg-[#EFF6FF] cursor-pointer inline-flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              Testar
                            </button>
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openWebhookModal(wh)}
                                  className="px-2 py-1 bg-white border border-[#CBD5E1] rounded-[3px] text-[10px] font-bold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWebhook(wh)}
                                  title="Excluir webhook"
                                  className="p-1 bg-white border border-red-200 rounded-[3px] text-red-600 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ABA 3 — LOGS & TENTATIVAS */}
        {tab === 'logs' && (
          <div className="bg-white border border-[#CBD5E1] rounded-[4px] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Filtrar origem, evento ou mensagem..."
                    className="h-[30px] pl-7 pr-2.5 border border-[#CBD5E1] rounded-[3px] bg-white text-[12px] w-[240px] outline-none focus:border-[#0B4F9C]"
                  />
                </div>
                <select
                  value={logStatusFilter}
                  onChange={(e) =>
                    setLogStatusFilter(e.target.value as 'todos' | 'sucesso' | 'erro' | 'pendente')
                  }
                  className="h-[30px] px-2 border border-[#CBD5E1] rounded-[3px] bg-white text-[12px] font-semibold text-[#1E293B]"
                >
                  <option value="todos">Todos os status</option>
                  <option value="sucesso">Sucesso</option>
                  <option value="pendente">Pendente</option>
                  <option value="erro">Erro</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  exportToCsv(
                    'integracoes_logs.csv',
                    ['DATA', 'TIPO', 'ORIGEM', 'EVENTO', 'REFERENCIA', 'STATUS', 'HTTP', 'TENTATIVAS', 'MENSAGEM'],
                    filteredLogs.map((l) => [
                      formatTimestampBR(l.createdAt),
                      l.tipo,
                      l.origem,
                      l.evento,
                      l.referencia || '',
                      l.status,
                      l.httpStatus ?? '',
                      l.tentativas,
                      l.mensagem,
                    ]),
                  );
                  onNotify('Logs de integração exportados em CSV.');
                }}
                className={btnSecondaryCls}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-bold uppercase text-[#334155] text-left">
                    <th className="py-2 px-3">Data</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">Origem / Evento</th>
                    <th className="py-2 px-3">Referência</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Mensagem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-[#64748B]">
                        Nenhum registro de tentativa encontrado.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-[#475569]">
                          {formatTimestampBR(l.createdAt)}
                        </td>
                        <td className="py-2 px-3 uppercase font-mono text-[10px] font-bold text-[#334155]">
                          {l.tipo}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-bold text-[#0F172A]">{l.origem}</div>
                          <div className="font-mono text-[10px] text-[#64748B]">{l.evento}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-[#475569] max-w-[160px] truncate">
                          {l.referencia || '—'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold border rounded-[2px] uppercase ${
                              l.status === 'sucesso'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : l.status === 'erro'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {l.status}
                            {l.httpStatus ? ` (${l.httpStatus})` : ''}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-[#334155] max-w-[340px]">
                          {l.mensagem}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modal Configurar Conector */}
      <ModalShell
        open={Boolean(editingTpl)}
        title={editingTpl ? `Configurar — ${editingTpl.titulo}` : 'Configurar Conector'}
        subtitle={editingTpl?.categoria}
        onClose={() => setEditingTpl(null)}
        maxWidth="max-w-xl"
      >
        {editingTpl && (
          <form onSubmit={handleSaveConnector} className="space-y-3">
            <div className="flex items-start gap-2 p-2.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-[3px] text-[11px] text-[#1E3A8A]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Por segurança, não insira chaves ou tokens secretos aqui. Informe apenas o{' '}
                <strong>nome da variável/secret</strong> configurada no servidor.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Provedor" required>
                <select
                  value={cfgProvedor}
                  onChange={(e) => setCfgProvedor(e.target.value)}
                  className={inputCls}
                >
                  {editingTpl.provedoresOpcoes.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Ambiente" required>
                <select
                  value={cfgAmbiente}
                  onChange={(e) => setCfgAmbiente(e.target.value as IntegracaoAmbiente)}
                  className={inputCls}
                >
                  <option value="SANDBOX">SANDBOX</option>
                  <option value="HOMOLOGATION">HOMOLOGATION</option>
                  <option value="PRODUCTION">PRODUCTION</option>
                </select>
              </Field>
            </div>

            <Field label="Endpoint (HTTPS)" hint={editingTpl.sugestaoEndpoint ? `Ex.: ${editingTpl.sugestaoEndpoint}` : 'Opcional para integrações EDI/SFTP'}>
              <input
                value={cfgEndpoint}
                onChange={(e) => setCfgEndpoint(e.target.value)}
                placeholder={editingTpl.sugestaoEndpoint || 'https://api.provedor.com.br'}
                className={inputCls}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Ref. Secret (Servidor)" hint={`Ex.: ${editingTpl.sugestaoSecretRef}`}>
                <input
                  value={cfgSecretRef}
                  onChange={(e) => setCfgSecretRef(e.target.value)}
                  placeholder={editingTpl.sugestaoSecretRef}
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Status do Conector" required>
                <select
                  value={cfgStatus}
                  onChange={(e) => setCfgStatus(e.target.value as IntegracaoConectorStatus)}
                  className={inputCls}
                >
                  <option value="configurada">CONFIGURADA</option>
                  <option value="ativa">ATIVA</option>
                  <option value="pausada">PAUSADA</option>
                  <option value="erro">ERRO</option>
                  <option value="nao_configurada">NÃO CONFIGURADA</option>
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Timeout (ms)">
                <input
                  type="number"
                  min={1000}
                  max={120000}
                  value={cfgTimeout}
                  onChange={(e) => setCfgTimeout(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="Tentativas (Retry)">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={cfgRetries}
                  onChange={(e) => setCfgRetries(e.target.value)}
                  className={inputCls}
                />
              </Field>
            </div>

            <Field label="Observações">
              <textarea
                rows={2}
                value={cfgObs}
                onChange={(e) => setCfgObs(e.target.value)}
                placeholder="Notas operacionais, janela de homologação ou contato do provedor..."
                className={inputCls}
              />
            </Field>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CBD5E1]">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className={btnSecondaryCls}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingCfg || !canEdit}
                className={btnPrimaryCls}
              >
                {savingCfg ? 'Salvando...' : 'Salvar Configuração'}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal Criar/Editar Webhook */}
      <ModalShell
        open={webhookModalOpen}
        title={editingWebhook ? 'Editar Webhook' : 'Novo Webhook'}
        subtitle="Disparos HTTPS de eventos"
        onClose={() => setWebhookModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveWebhook} className="space-y-3">
          <Field label="Nome" required>
            <input
              value={whNome}
              onChange={(e) => setWhNome(e.target.value)}
              placeholder="Ex.: ERP Cliente — Notificação de Entrega"
              className={inputCls}
              required
            />
          </Field>
          <Field label="URL de destino (HTTPS)" required>
            <input
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              placeholder="https://erp.empresa.com.br/webhooks/tms"
              className={`${inputCls} font-mono`}
              required
            />
          </Field>
          <Field label="Ref. Secret Header (Servidor)" hint="Nome da variável de assinatura no servidor (ex.: ERP_WEBHOOK_SECRET)">
            <input
              value={whSecretHeaderRef}
              onChange={(e) => setWhSecretHeaderRef(e.target.value)}
              placeholder="ERP_WEBHOOK_SECRET"
              className={`${inputCls} font-mono`}
            />
          </Field>
          <div>
            <span className="block text-[11px] font-semibold text-[#173049] mb-1">
              Eventos assinados <span className="text-red-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-1.5 bg-white border border-[#CBD5E1] rounded-[3px] p-2 max-h-[160px] overflow-y-auto">
              {WEBHOOK_EVENTOS.map((ev) => {
                const checked = whEventos.includes(ev);
                return (
                  <label
                    key={ev}
                    className="flex items-center gap-1.5 text-[11px] font-mono text-[#1E293B] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleWebhookEvento(ev)}
                    />
                    <span>{ev}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#1E293B] cursor-pointer">
            <input
              type="checkbox"
              checked={whAtivo}
              onChange={(e) => setWhAtivo(e.target.checked)}
            />
            <span>Webhook ativo</span>
          </label>
          <Field label="Observações">
            <input
              value={whObs}
              onChange={(e) => setWhObs(e.target.value)}
              placeholder="Contato técnico ou finalidade..."
              className={inputCls}
            />
          </Field>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CBD5E1]">
            <button
              type="button"
              onClick={() => setWebhookModalOpen(false)}
              className={btnSecondaryCls}
            >
              Cancelar
            </button>
            <button type="submit" disabled={savingWh} className={btnPrimaryCls}>
              {savingWh ? 'Salvando...' : 'Salvar Webhook'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

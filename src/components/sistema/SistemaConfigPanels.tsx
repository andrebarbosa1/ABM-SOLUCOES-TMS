import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, KeyRound, Save } from 'lucide-react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import { OCORRENCIA_CODIGOS } from '../../lib/tmsUtils';
import { Workspace } from '../../lib/types';
import { copyTextToClipboard } from '../coletas/coletaDesktopHelpers';
import { ConfigSubKey } from './SistemaTopNav';

type LocalConfigMap = Record<string, string>;

const CONFIG_META: Record<
  ConfigSubKey,
  {
    title: string;
    subtitle: string;
    fields?: Array<{ key: string; label: string; type?: 'text' | 'select' | 'number'; options?: string[]; placeholder?: string; defaultValue?: string }>;
  }
> = {
  '384': {
    title: '384 - Documentos Eletronicos',
    subtitle: 'Parâmetros de emissão CT-e / MDF-e / NF-e e ambiente SEFAZ.',
    fields: [
      { key: '384_ambiente', label: 'Ambiente SEFAZ', type: 'select', options: ['Homologação', 'Produção'], defaultValue: 'Homologação' },
      { key: '384_serie_cte', label: 'Série CT-e', type: 'text', defaultValue: '1' },
      { key: '384_serie_mdfe', label: 'Série MDF-e', type: 'text', defaultValue: '1' },
      { key: '384_versao', label: 'Versão Schema XML', type: 'select', options: ['4.00', '3.00'], defaultValue: '4.00' },
      { key: '384_rntrc', label: 'RNTRC Emissão Automática', type: 'text', placeholder: '00000000' },
    ],
  },
  '435': {
    title: '435 - Etiqueta por Cliente',
    subtitle: 'Layout e formato padrão das etiquetas térmicas de volumes.',
    fields: [
      { key: '435_formato', label: 'Formato Padrão', type: 'select', options: ['100x150 mm (ZPL)', '100x100 mm', 'A4 (4 por folha)'], defaultValue: '100x150 mm (ZPL)' },
      { key: '435_codigo', label: 'Código de Barras', type: 'select', options: ['Code 128', 'QR Code', 'Code 128 + QR'], defaultValue: 'Code 128' },
      { key: '435_exibe_nfe', label: 'Exibir Chave NF-e na Etiqueta', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
    ],
  },
  '612': {
    title: '612 - Integração de sistema',
    subtitle: 'Configurações de troca de dados EDI / API entre unidades.',
    fields: [
      { key: '612_ativo', label: 'Integração Ativa', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'NÃO' },
      { key: '612_endpoint', label: 'URL Base de Integração', type: 'text', placeholder: 'https://api.empresa.com.br/tms' },
      { key: '612_intervalo', label: 'Intervalo de Sincronização (min)', type: 'number', defaultValue: '15' },
    ],
  },
  '555': {
    title: '555 - Alerta de Clientes sem emissão',
    subtitle: 'Define prazo em dias para alertar clientes inativos.',
    fields: [
      { key: '555_ativo', label: 'Ativar Alerta', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
      { key: '555_dias', label: 'Dias sem emissão', type: 'number', defaultValue: '30' },
      { key: '555_email', label: 'E-mail de notificação', type: 'text', placeholder: 'comercial@empresa.com.br' },
    ],
  },
  '562': {
    title: '562 - Agendador',
    subtitle: 'Horários de disparo de rotinas automáticas e fechamentos.',
    fields: [
      { key: '562_backup', label: 'Horário Resumo Diário', type: 'text', defaultValue: '23:00' },
      { key: '562_cobranca', label: 'Aviso de Faturas a Vencer', type: 'select', options: ['3 dias antes', '5 dias antes', 'No dia', 'Desativado'], defaultValue: '3 dias antes' },
      { key: '562_coletas', label: 'Alerta de Coletas Pendentes (min)', type: 'number', defaultValue: '60' },
    ],
  },
  '590': {
    title: '590 - Caixa de Saida de E-mails',
    subtitle: 'Servidor remetente para DACTE, cotações e avisos.',
    fields: [
      { key: '590_remetente', label: 'Nome do Remetente', type: 'text', placeholder: 'Operacional TMS' },
      { key: '590_email', label: 'E-mail de Envio', type: 'text', placeholder: 'noreply@empresa.com.br' },
      { key: '590_copia', label: 'Cópia Oculta (CCO)', type: 'text', placeholder: 'auditoria@empresa.com.br' },
    ],
  },
  '623': {
    title: '623 - Config. Emissão Automática',
    subtitle: 'Regras de faturamento e emissão automática a partir de XML/EDI.',
    fields: [
      { key: '623_auto_cte', label: 'Gerar CT-e ao importar NF-e', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'NÃO' },
      { key: '623_averbar', label: 'Averbar Seguro Automaticamente', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
      { key: '623_minimo', label: 'Regra de Frete Mínimo', type: 'select', options: ['Usar Tabela de Preço', 'Exigir Conferência Manual'], defaultValue: 'Usar Tabela de Preço' },
    ],
  },
  '629': {
    title: '629 - Integrações',
    subtitle: 'Conectores de rastreamento, seguradoras e ERPs fiscais.',
    fields: [
      { key: '629_brasilapi', label: 'Consulta CNPJ/CEP (BrasilAPI)', type: 'select', options: ['ATIVO', 'DESATIVADO'], defaultValue: 'ATIVO' },
      { key: '629_averbacao', label: 'Averbação de Carga', type: 'select', options: ['Desativado', 'AT&M', 'Porto Seguro', 'ELT'], defaultValue: 'Desativado' },
      { key: '629_rastreio', label: 'Portal Público de Rastreamento', type: 'select', options: ['ATIVO', 'DESATIVADO'], defaultValue: 'ATIVO' },
    ],
  },
  '697': {
    title: '697 - FTP Módulo Conexões',
    subtitle: 'Diretórios de intercâmbio EDI (NOTFIS, CONEMB, OCOREN).',
    fields: [
      { key: '697_host', label: 'Host FTP / SFTP', type: 'text', placeholder: 'sftp.parceiro.com.br' },
      { key: '697_porta', label: 'Porta', type: 'number', defaultValue: '22' },
      { key: '697_pasta_in', label: 'Pasta Entrada (NOTFIS)', type: 'text', defaultValue: '/edi/entrada' },
      { key: '697_pasta_out', label: 'Pasta Saída (OCOREN/CONEMB)', type: 'text', defaultValue: '/edi/saida' },
    ],
  },
  '634': {
    title: '634 - Configuração Mobile',
    subtitle: 'Regras de operação do App do Motorista (#700).',
    fields: [
      { key: '634_foto_pod', label: 'Exigir Foto do Canhoto na Baixa', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'NÃO' },
      { key: '634_assinatura', label: 'Exigir Assinatura Digital', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
      { key: '634_coleta_baixa', label: 'Exibir apenas "Coletada" na Coleta', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
    ],
  },
  '646': {
    title: '646 - Administradora de CIOT',
    subtitle: 'PEF habilitada para emissão de CIOT em viagens de terceiros.',
    fields: [
      { key: '646_adm', label: 'Administradora Padrão', type: 'select', options: ['Nenhuma', 'Repom', 'Pamcard', 'Target', 'eFrete', 'TruckPad'], defaultValue: 'Nenhuma' },
      { key: '646_matriz', label: 'CNPJ da Matriz Vinculada', type: 'text', placeholder: '00.000.000/0001-00' },
    ],
  },
  '666': {
    title: '666 - Formas de Pagamento CIOT',
    subtitle: 'Meios de liquidação habilitados para motoristas agregados/terceiros.',
    fields: [
      { key: '666_pix', label: 'PIX', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
      { key: '666_ted', label: 'TED / Conta Corrente', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
      { key: '666_cartao', label: 'Cartão Frete', type: 'select', options: ['SIM', 'NÃO'], defaultValue: 'SIM' },
      { key: '666_adiantamento', label: '% Máximo de Adiantamento', type: 'number', defaultValue: '70' },
    ],
  },
  '669': {
    title: '669 - Gestão de Tokens de API',
    subtitle: 'Identificadores internos do workspace (sem expor segredos no frontend).',
  },
  '024': {
    title: '024 - Status do Sistema',
    subtitle: 'Resumo operacional da conexão, banco e módulos ativos.',
  },
  '711': {
    title: '711 - Lista de Eventos',
    subtitle: 'Códigos padrão de ocorrência e rastreamento utilizados nas entregas.',
  },
};

export function SistemaConfigSubPanel({
  subKey,
  uid,
  workspace,
  onNotify,
}: {
  subKey: ConfigSubKey;
  uid: string;
  workspace: Workspace | null;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const storageKey = `tms_sys_subcfg_${uid}`;
  const [values, setValues] = useState<LocalConfigMap>({});

  useEffect(() => {
    let active = true;
    try {
      const raw = localStorage.getItem(storageKey);
      setValues(raw ? (JSON.parse(raw) as LocalConfigMap) : {});
    } catch {
      setValues({});
    }
    void loadWorkspaceKv<LocalConfigMap>(
      uid,
      'sistema_config',
      {},
      storageKey,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') setValues(cloud);
    });
    return () => {
      active = false;
    };
  }, [uid, storageKey]);

  const meta = CONFIG_META[subKey];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await saveWorkspaceKv(uid, 'sistema_config', values, storageKey);
    if (ok) {
      onNotify(`Configuração "${meta.title}" salva na nuvem.`);
    } else {
      onNotify('Configuração salva localmente, mas falhou ao sincronizar na nuvem.', 'err');
    }
  };

  return (
    <div className="bg-white border border-[#C0C0C0] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] text-[12px]">
      <div className="border-b border-dotted border-[#888] pb-2 mb-4">
        <h2 className="text-[14px] font-bold text-[#111]">{meta.title}</h2>
        <p className="text-[11px] text-[#555] mt-0.5">{meta.subtitle}</p>
      </div>

      {subKey === '024' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'Banco de Dados (Firestore)', value: 'Online', desc: `Workspace: ${workspace?.companyName || uid.slice(0, 10)}` },
            { label: 'Autenticação', value: 'Ativa', desc: 'Google + Usuário/Senha' },
            { label: 'Módulos Operacionais', value: 'OK', desc: 'Coletas, CT-e, Viagens, Frota e Financeiro' },
          ].map((card) => (
            <div key={card.label} className="border border-[#CCCCCC] bg-[#FAFAFA] p-3">
              <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-[12px]">
                <CheckCircle2 className="w-4 h-4" />
                {card.value}
              </div>
              <div className="font-bold text-[#222] mt-1">{card.label}</div>
              <div className="text-[11px] text-[#666]">{card.desc}</div>
            </div>
          ))}
        </div>
      ) : subKey === '711' ? (
        <div className="border border-[#C4C4C4] overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#C4C4C4]">
                <th className="py-1.5 px-3 w-24 border-r border-[#D0D0D0]">Código</th>
                <th className="py-1.5 px-3">Descrição do Evento / Ocorrência</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E0E0E0]">
              {OCORRENCIA_CODIGOS.map((ev) => (
                <tr key={ev.codigo} className="hover:bg-[#F7F9FC]">
                  <td className="py-1.5 px-3 font-mono font-bold border-r border-[#E0E0E0]">{ev.codigo}</td>
                  <td className="py-1.5 px-3">{ev.motivo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : subKey === '669' ? (
        <div className="space-y-3">
          <div className="bg-[#F8FAFC] border border-[#CBD5E1] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#1C4978]" />
              <div>
                <div className="font-bold text-[#111]">Identificador do Workspace (Owner ID)</div>
                <div className="font-mono text-[11px] text-[#475569]">{uid}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void copyTextToClipboard(uid).then((ok) =>
                  onNotify(ok ? 'ID do workspace copiado!' : 'Erro ao copiar.', ok ? 'ok' : 'err'),
                )
              }
              className="h-[28px] px-3 bg-white border border-[#9E9E9E] inline-flex items-center gap-1.5 text-[11px] cursor-pointer hover:bg-[#F0F0F0]"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar ID
            </button>
          </div>
          <p className="text-[11px] text-[#555]">
            Chaves privadas de API são gerenciadas exclusivamente no ambiente seguro do servidor.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(meta.fields ?? []).map((f) => {
              const val = values[f.key] ?? f.defaultValue ?? '';
              return (
                <div key={f.key}>
                  <label className="block text-[11px] font-bold text-[#222] mb-1">{f.label}</label>
                  {f.type === 'select' ? (
                    <select
                      value={val}
                      onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="h-[28px] w-full bg-white border border-[#9E9E9E] px-2 text-[11px]"
                    >
                      {(f.options ?? []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={f.type === 'number' ? 'number' : 'text'}
                      value={val}
                      placeholder={f.placeholder}
                      onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="h-[28px] w-full bg-white border border-[#9E9E9E] px-2 text-[11px]"
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex justify-end border-t border-[#E0E0E0] pt-3">
            <button
              type="submit"
              className="h-[30px] px-4 bg-white border border-[#2E7D32] text-[#1E6B24] font-bold text-[11px] inline-flex items-center gap-1.5 hover:bg-[#F1F8F1] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar Configurações
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

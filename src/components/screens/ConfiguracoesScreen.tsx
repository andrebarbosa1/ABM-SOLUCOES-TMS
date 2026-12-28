import React, { useEffect, useState } from 'react';
import { Palette, Save, Search, Trash2, Upload } from 'lucide-react';
import {
  BRAND_COLOR_PRESETS,
  BrandingConfig,
  compressLogoFile,
  DEFAULT_BRANDING,
  getBrandInitial,
  isValidLogoUrl,
  normalizeBranding,
  sanitizeHexColor,
  savePublicBranding,
  shiftHexColor,
} from '../../lib/branding';
import { clampStr, lookupCnpj, UFS } from '../../lib/tmsUtils';
import { updateRecord } from '../../lib/tmsService';
import { Client, ScreenCode, Workspace } from '../../lib/types';
import { SistemaClientesView } from '../sistema/SistemaClientesView';
import { SistemaConfigSubPanel } from '../sistema/SistemaConfigPanels';
import { SistemaSection, SistemaTopNav } from '../sistema/SistemaTopNav';
import { btnPrimaryCls, btnSecondaryCls, Field, inputCls, PageHeader, Panel } from '../UiPrimitives';

export function ConfiguracoesScreen({
  uid,
  workspace,
  branding,
  clients = [],
  onBrandingChanged,
  onChanged,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  workspace: Workspace | null;
  branding: BrandingConfig;
  clients?: Client[];
  onBrandingChanged: (next: BrandingConfig) => void;
  onChanged: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onNavigate?: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [section, setSection] = useState<SistemaSection>({ group: 'config', key: 'geral' });

  // Identidade visual (white-label)
  const [nomeEmpresa, setNomeEmpresa] = useState(branding.nomeEmpresa);
  const [nomeSistema, setNomeSistema] = useState(branding.nomeSistema);
  const [subtitulo, setSubtitulo] = useState(branding.subtitulo);
  const [logoUrl, setLogoUrl] = useState(branding.logoUrl);
  const [corPrimaria, setCorPrimaria] = useState(branding.corPrimaria);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Dados fiscais / operacionais
  const [companyName, setCompanyName] = useState(workspace?.companyName ?? '');
  const [cnpj, setCnpj] = useState(workspace?.cnpj ?? '');
  const [ie, setIe] = useState(workspace?.ie ?? '');
  const [rntrc, setRntrc] = useState(workspace?.rntrc ?? '');
  const [telefone, setTelefone] = useState(workspace?.telefone ?? '');
  const [city, setCity] = useState(workspace?.city ?? 'São Paulo');
  const [state, setState] = useState(workspace?.state ?? 'SP');
  const [seguradoraPadrao, setSeguradoraPadrao] = useState(workspace?.seguradoraPadrao ?? '');
  const [apolicePadrao, setApolicePadrao] = useState(workspace?.apolicePadrao ?? '');
  const [proximoMinuta, setProximoMinuta] = useState(String(workspace?.proximoMinuta ?? 1001));
  const [proximoColeta, setProximoColeta] = useState(String(workspace?.proximoColeta ?? 1001));
  const [proximoManifesto, setProximoManifesto] = useState(String(workspace?.proximoManifesto ?? 1001));
  const [proximoFatura, setProximoFatura] = useState(String(workspace?.proximoFatura ?? 1001));
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNomeEmpresa(branding.nomeEmpresa || workspace?.companyName || DEFAULT_BRANDING.nomeEmpresa);
    setNomeSistema(branding.nomeSistema || workspace?.nomeSistema || DEFAULT_BRANDING.nomeSistema);
    setSubtitulo(branding.subtitulo || DEFAULT_BRANDING.subtitulo);
    setLogoUrl(branding.logoUrl || workspace?.logoUrl || '');
    setCorPrimaria(sanitizeHexColor(branding.corPrimaria || workspace?.corPrimaria));
  }, [branding, workspace?.companyName, workspace?.nomeSistema, workspace?.logoUrl, workspace?.corPrimaria]);

  useEffect(() => {
    if (!workspace) return;
    setCompanyName(workspace.companyName ?? '');
    setCnpj(workspace.cnpj ?? '');
    setIe(workspace.ie ?? '');
    setRntrc(workspace.rntrc ?? '');
    setTelefone(workspace.telefone ?? '');
    setCity(workspace.city ?? 'São Paulo');
    setState(workspace.state ?? 'SP');
    setSeguradoraPadrao(workspace.seguradoraPadrao ?? '');
    setApolicePadrao(workspace.apolicePadrao ?? '');
    setProximoMinuta(String(workspace.proximoMinuta ?? 1001));
    setProximoColeta(String(workspace.proximoColeta ?? 1001));
    setProximoManifesto(String(workspace.proximoManifesto ?? 1001));
    setProximoFatura(String(workspace.proximoFatura ?? 1001));
  }, [workspace]);

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const dataUrl = await compressLogoFile(file);
      setLogoUrl(dataUrl);
      onNotify('Logo carregada na prévia. Clique em "Salvar configurações" para aplicar.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar logo.', 'err');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleLookupCnpj = async () => {
    setSearching(true);
    try {
      const data = await lookupCnpj(cnpj);
      setCompanyName(data.razaoSocial || companyName);
      setCnpj(data.cnpj);
      if (data.cidade) setCity(data.cidade);
      if (data.uf) setState(data.uf);
      if (data.telefone) setTelefone(data.telefone);
      onNotify('Dados da empresa preenchidos pela Receita Federal (BrasilAPI).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao consultar CNPJ.', 'err');
    } finally {
      setSearching(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      onNotify('Informe a razão social da transportadora.', 'err');
      return;
    }
    const trimmedLogo = logoUrl.trim();
    if (trimmedLogo && !isValidLogoUrl(trimmedLogo)) {
      onNotify('Use uma logo enviada pelo botão de upload ou um link HTTPS válido.', 'err');
      return;
    }

    const nextBranding = normalizeBranding({
      nomeEmpresa: nomeEmpresa.trim() || companyName.trim(),
      nomeSistema: nomeSistema.trim() || DEFAULT_BRANDING.nomeSistema,
      subtitulo: subtitulo.trim() || DEFAULT_BRANDING.subtitulo,
      logoUrl: trimmedLogo,
      corPrimaria: sanitizeHexColor(corPrimaria),
    });

    setSaving(true);
    try {
      await updateRecord('workspaces', uid, {
        companyName: clampStr(companyName, 120),
        nomeSistema: nextBranding.nomeSistema,
        logoUrl: nextBranding.logoUrl,
        corPrimaria: nextBranding.corPrimaria,
        cnpj: clampStr(cnpj, 20),
        ie: clampStr(ie, 25),
        rntrc: clampStr(rntrc, 20),
        telefone: clampStr(telefone, 25),
        city: clampStr(city, 60),
        state: clampStr(state.toUpperCase(), 2),
        seguradoraPadrao: clampStr(seguradoraPadrao, 100),
        apolicePadrao: clampStr(apolicePadrao, 50),
        proximoMinuta: Math.max(1, Math.round(Number(proximoMinuta) || 1001)),
        proximoColeta: Math.max(1, Math.round(Number(proximoColeta) || 1001)),
        proximoManifesto: Math.max(1, Math.round(Number(proximoManifesto) || 1001)),
        proximoFatura: Math.max(1, Math.round(Number(proximoFatura) || 1001)),
      });

      let brandingSaved = true;
      try {
        await savePublicBranding(uid, nextBranding);
      } catch (brandErr) {
        console.warn('Não foi possível atualizar a identidade pública de login:', brandErr);
        brandingSaved = false;
      }

      onBrandingChanged(nextBranding);
      await onChanged();
      if (brandingSaved) {
        onNotify('Configurações e identidade visual salvas! Tela de login atualizada.');
      } else {
        onNotify('Dados da transportadora salvos. Apenas administradores podem alterar a tela pública de login.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const previewColor = sanitizeHexColor(corPrimaria);
  const previewBorder = shiftHexColor(previewColor, -0.2);
  const previewInitial = getBrandInitial(nomeEmpresa || companyName);

  const handleSelectSection = (next: SistemaSection) => {
    if (next.group === 'usuarios') {
      try {
        sessionStorage.setItem('tms_usuarios_initial_tab', next.key);
      } catch {
        // Ignora indisponibilidade de storage
      }
      if (onNavigate) {
        onNavigate('910');
        return;
      }
    }
    setSection(next);
  };

  return (
    <div className="bg-[#E2E2E2] min-h-full flex flex-col">
      <SistemaTopNav
        activeSection={section}
        brandName={branding.nomeEmpresa || workspace?.companyName || 'Sistema'}
        onSelect={handleSelectSection}
        onOpenAuditoria={onNavigate ? () => onNavigate('920') : undefined}
      />

      <div className="p-2.5 flex-1">
        {section.group === 'clientes' ? (
          <SistemaClientesView
            workspaceOwnerId={uid}
            clients={clients}
            onNotify={onNotify}
          />
        ) : section.group === 'config' && section.key !== 'geral' ? (
          <SistemaConfigSubPanel
            subKey={section.key}
            uid={uid}
            workspace={workspace}
            onNotify={onNotify}
          />
        ) : (
          <div>
            <PageHeader
              code="900"
              moduleName="Sistema"
              title="Configurações da Transportadora"
              description="Identidade visual (nome, logo e cor), dados fiscais, RNTRC, apólice padrão e numeração."
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
            />

            <form onSubmit={handleSave} className="space-y-4">
        <Panel className="p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#232E36] border-b border-[#E2E8F0] pb-2 mb-3 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-[#F26522]" />
            Identidade Visual &amp; Tela de Login (White-label)
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="Nome da Empresa / Marca"
                hint="Exibido no login, cabeçalho e aba do navegador"
                required
              >
                <input
                  value={nomeEmpresa}
                  onChange={(e) => setNomeEmpresa(e.target.value)}
                  maxLength={80}
                  placeholder="Ex.: PATRUS ou SISTEMAS MB"
                  className={inputCls}
                />
              </Field>
              <Field
                label="Nome do Sistema"
                hint="Ex.: TMS Rodoviário & Aéreo"
              >
                <input
                  value={nomeSistema}
                  onChange={(e) => setNomeSistema(e.target.value)}
                  maxLength={100}
                  placeholder="TMS Rodoviário & Aéreo"
                  className={inputCls}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Subtítulo do login">
                  <input
                    value={subtitulo}
                    onChange={(e) => setSubtitulo(e.target.value)}
                    maxLength={120}
                    placeholder="Sistema Integrado de Gestão de Transportes"
                    className={inputCls}
                  />
                </Field>
              </div>
              <Field label="Cor primária">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={previewColor}
                    onChange={(e) => setCorPrimaria(e.target.value.toUpperCase())}
                    aria-label="Selecionar cor primária"
                    className="w-9 h-8 p-0.5 bg-white border border-[#94A3B8] rounded-[2px] cursor-pointer shrink-0"
                  />
                  <input
                    value={corPrimaria}
                    onChange={(e) => setCorPrimaria(e.target.value.toUpperCase())}
                    maxLength={7}
                    placeholder="#F26522"
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {BRAND_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      title={preset.label}
                      onClick={() => setCorPrimaria(preset.value)}
                      style={{ backgroundColor: preset.value }}
                      className={`w-5 h-5 rounded-[2px] border cursor-pointer ${
                        previewColor === preset.value
                          ? 'border-[#0F172A] ring-1 ring-[#0F172A]/40'
                          : 'border-white/70 shadow-sm'
                      }`}
                    />
                  ))}
                </div>
              </Field>
              <Field
                label="Logo da empresa"
                hint="Envie PNG/JPG/WebP ou informe um link HTTPS"
              >
                <div className="flex gap-1.5">
                  <label className={`${btnSecondaryCls} cursor-pointer`}>
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingLogo ? 'Enviando...' : 'Enviar logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleLogoFile(e)}
                      className="hidden"
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl('')}
                      className={`${btnSecondaryCls} text-red-700`}
                      title="Remover logo e usar letra inicial"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover
                    </button>
                  )}
                </div>
                <input
                  value={logoUrl.startsWith('data:') ? '' : logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder={
                    logoUrl.startsWith('data:')
                      ? 'Imagem enviada (salva no sistema)'
                      : 'Ou cole a URL HTTPS da logo...'
                  }
                  className={`${inputCls} mt-1.5 text-[11px]`}
                />
              </Field>
            </div>

            {/* Pré-visualização ao vivo do cabeçalho do login */}
            <div className="border border-[#CBD5E1] rounded-[3px] overflow-hidden bg-white self-start">
              <div className="bg-[#0F233A] px-3 py-1.5 flex items-center gap-2">
                {logoUrl && isValidLogoUrl(logoUrl) ? (
                  <img
                    src={logoUrl}
                    alt="Prévia"
                    className="w-4 h-4 rounded-[2px] object-contain bg-white p-[1px]"
                  />
                ) : (
                  <span
                    className="w-4 h-4 rounded-[2px] text-white text-[9px] font-extrabold flex items-center justify-center"
                    style={{ backgroundColor: previewColor }}
                  >
                    {previewInitial}
                  </span>
                )}
                <span className="text-[11px] font-bold text-white truncate">
                  {(/\btms\b/i.test(nomeEmpresa || companyName)
                    ? nomeEmpresa || companyName || 'TMS'
                    : `${nomeEmpresa || companyName || 'TMS'} TMS`)}{' '}
                  - Autenticação
                </span>
              </div>
              <div className="h-[3px]" style={{ backgroundColor: previewColor }} />
              <div className="p-3.5 bg-[#F8FAFC] flex items-center gap-2.5">
                {logoUrl && isValidLogoUrl(logoUrl) ? (
                  <div className="w-11 h-11 rounded-[3px] bg-white border border-[#CBD5E1] flex items-center justify-center p-1 shrink-0">
                    <img src={logoUrl} alt="Prévia da logo" className="w-full h-full object-contain" />
                  </div>
                ) : (
                  <div
                    className="w-11 h-11 rounded-[3px] text-white flex items-center justify-center font-extrabold text-xl border shrink-0"
                    style={{ backgroundColor: previewColor, borderColor: previewBorder }}
                  >
                    {previewInitial}
                  </div>
                )}
                <div className="min-w-0 leading-tight">
                  <div className="text-sm font-extrabold text-[#0F233A] truncate">
                    {nomeEmpresa || companyName || 'Nome da Empresa'}
                  </div>
                  <div className="text-[10px] font-bold truncate" style={{ color: previewColor }}>
                    {nomeSistema || DEFAULT_BRANDING.nomeSistema}
                  </div>
                  <div className="text-[10px] text-[#475569] truncate">
                    {subtitulo || DEFAULT_BRANDING.subtitulo}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#232E36] border-b border-[#E2E8F0] pb-2 mb-3">
            Dados cadastrais e fiscais
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Field label="CNPJ">
              <div className="flex gap-1.5">
                <input
                  value={cnpj}
                  onChange={(e) => setCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className={`${inputCls} font-mono`}
                />
                <button
                  type="button"
                  onClick={handleLookupCnpj}
                  disabled={searching}
                  className={btnSecondaryCls}
                  title="Buscar CNPJ via BrasilAPI"
                >
                  <Search className="w-3.5 h-3.5" />
                  {searching ? '...' : 'Buscar'}
                </button>
              </div>
            </Field>
            <div className="lg:col-span-2">
              <Field label="Razão Social / Nome da Transportadora" required>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={inputCls}
                  required
                />
              </Field>
            </div>
            <Field label="Inscrição Estadual (IE)">
              <input value={ie} onChange={(e) => setIe(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="RNTRC (ANTT)">
              <input value={rntrc} onChange={(e) => setRntrc(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Telefone comercial">
              <input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(11) 3000-0000" className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Cidade sede">
                <input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <Field label="UF">
              <select value={state} onChange={(e) => setState(e.target.value)} className={inputCls}>
                {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
          </div>
        </Panel>

        <Panel className="p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#232E36] border-b border-[#E2E8F0] pb-2 mb-3">
            Averbação e seguro padrão (RCTR-C / RCFD-C)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Seguradora padrão">
              <input
                value={seguradoraPadrao}
                onChange={(e) => setSeguradoraPadrao(e.target.value)}
                placeholder="Ex.: Porto Seguro / Tokio Marine"
                className={inputCls}
              />
            </Field>
            <Field label="Nº da apólice padrão">
              <input
                value={apolicePadrao}
                onChange={(e) => setApolicePadrao(e.target.value)}
                placeholder="Ex.: 0541200019283"
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
        </Panel>

        <Panel className="p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#232E36] border-b border-[#E2E8F0] pb-2 mb-3">
            Numeração sequencial automática
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Field label="Próxima Minuta (MIN)" hint="Ex.: MIN-01001">
              <input
                type="number"
                min="1"
                value={proximoMinuta}
                onChange={(e) => setProximoMinuta(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Próxima Coleta (COL)" hint="Ex.: COL-01001">
              <input
                type="number"
                min="1"
                value={proximoColeta}
                onChange={(e) => setProximoColeta(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Próximo Manifesto (MDF)" hint="Ex.: MDF-01001">
              <input
                type="number"
                min="1"
                value={proximoManifesto}
                onChange={(e) => setProximoManifesto(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Próxima Fatura (FAT)" hint="Ex.: FAT-01001">
              <input
                type="number"
                min="1"
                value={proximoFatura}
                onChange={(e) => setProximoFatura(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
        </Panel>

        <div className="flex justify-end">
          <button type="submit" disabled={saving || uploadingLogo} className={`${btnPrimaryCls} px-5 py-2`}>
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </button>
        </div>
      </form>
          </div>
        )}
      </div>
    </div>
  );
}

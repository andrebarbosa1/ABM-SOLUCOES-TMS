import React, { useEffect, useState } from 'react';
import { Save, Search } from 'lucide-react';
import { Workspace } from '../../lib/types';
import { clampStr, lookupCnpj, UFS } from '../../lib/tmsUtils';
import { updateRecord } from '../../lib/tmsService';
import { btnPrimaryCls, btnSecondaryCls, Field, inputCls, PageHeader, Panel } from '../UiPrimitives';

export function ConfiguracoesScreen({
  uid,
  workspace,
  onChanged,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  workspace: Workspace | null;
  onChanged: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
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
    setSaving(true);
    try {
      await updateRecord('workspaces', uid, {
        companyName: clampStr(companyName, 120),
        cnpj: clampStr(cnpj, 24),
        ie: clampStr(ie, 24),
        rntrc: clampStr(rntrc, 24),
        telefone: clampStr(telefone, 30),
        city: clampStr(city, 60),
        state: clampStr(state.toUpperCase(), 2),
        seguradoraPadrao: clampStr(seguradoraPadrao, 100),
        apolicePadrao: clampStr(apolicePadrao, 50),
        proximoMinuta: Math.max(1, Math.round(Number(proximoMinuta) || 1001)),
        proximoColeta: Math.max(1, Math.round(Number(proximoColeta) || 1001)),
        proximoManifesto: Math.max(1, Math.round(Number(proximoManifesto) || 1001)),
        proximoFatura: Math.max(1, Math.round(Number(proximoFatura) || 1001)),
      });
      await onChanged();
      onNotify('Configurações da transportadora salvas com sucesso.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        code="900"
        moduleName="Sistema"
        title="Configurações da Transportadora"
        description="Dados fiscais, RNTRC, apólice padrão de seguro e contadores sequenciais de numeração."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
      />

      <form onSubmit={handleSave} className="space-y-4">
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
          <button type="submit" disabled={saving} className={`${btnPrimaryCls} px-5 py-2`}>
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </button>
        </div>
      </form>
    </div>
  );
}

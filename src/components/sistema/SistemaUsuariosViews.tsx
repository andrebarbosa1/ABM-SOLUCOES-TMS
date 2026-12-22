import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { formatAuthErrorPtBr } from '../../lib/firebase';
import {
  ALL_SCREEN_CODES,
  getEffectiveScreens,
  getScreenPermissionState,
  ROLE_META,
  ROLE_ORDER,
  sanitizeUsername,
} from '../../lib/permissions';
import { SCREEN_MODULES, SCREENS } from '../../lib/tmsUtils';
import { AppUser, AppUserRole, ScreenCode, UserGroup, Workspace } from '../../lib/types';
import {
  createUserGroup,
  createWorkspaceUserAccount,
  deleteUserGroup,
  listUserGroups,
} from '../../lib/userService';

const reqInputCls =
  'h-[28px] w-full bg-white border border-[#E05252] rounded-[1px] px-2 text-[12px] text-[#222] outline-none focus:border-[#B91C1C]';

const optInputCls =
  'h-[28px] w-full bg-white border border-[#9FB3C8] rounded-[1px] px-2 text-[12px] text-[#222] outline-none focus:border-[#1D4ED8]';

const selInputCls =
  'h-[28px] w-full bg-white border border-[#333] rounded-[1px] px-2 text-[12px] text-[#222] font-semibold outline-none focus:border-[#0F2C4C]';

export function IncluirUsuarioView({
  workspaceOwnerId,
  workspace,
  brandName,
  existingUsers,
  onCreated,
  onOpenList,
  onNotify,
}: {
  workspaceOwnerId: string;
  workspace: Workspace | null;
  brandName: string;
  existingUsers: AppUser[];
  onCreated: (user: AppUser) => void;
  onOpenList: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const cleanBrand = brandName.trim() || workspace?.companyName || 'Sistema';
  const defaultUnit = workspace?.city
    ? `${workspace.city}${workspace.state ? ` - ${workspace.state}` : ''}`
    : 'MATRIZ';
  const defaultGroupName = `${cleanBrand.toUpperCase().replace(/[^A-Z0-9]+/g, '')}.SUPORTE`;

  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [acessoSistema, setAcessoSistema] = useState(true);
  const [acessoMobile, setAcessoMobile] = useState(false);
  const [acessoConferencia, setAcessoConferencia] = useState(false);

  const [refUserId, setRefUserId] = useState('');
  const [primeiroNome, setPrimeiroNome] = useState('');
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [celular, setCelular] = useState('');

  const [unidadePrincipal, setUnidadePrincipal] = useState(defaultUnit);
  const [grupoNome, setGrupoNome] = useState(defaultGroupName);
  const [cargoBase, setCargoBase] = useState<AppUserRole>('operacional');
  const [loginAcesso, setLoginAcesso] = useState('');
  const [ipsPermitidos, setIpsPermitidos] = useState('');
  const [sessaoExpiraMin, setSessaoExpiraMin] = useState('480');
  const [validadeSenhaDias, setValidadeSenhaDias] = useState('90');
  const [senha, setSenha] = useState('123456');
  const [vigencia, setVigencia] = useState('');

  const [horarioMode, setHorarioMode] = useState<'grupo' | 'personalizado'>('grupo');
  const [horarioInicio, setHorarioInicio] = useState('08:00');
  const [horarioFim, setHorarioFim] = useState('18:00');

  const [draftExtras, setDraftExtras] = useState<ScreenCode[]>([]);
  const [draftBlocked, setDraftBlocked] = useState<ScreenCode[]>([]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    listUserGroups(workspaceOwnerId)
      .then((list) => {
        if (!active) return;
        setGroups(list);
        if (list.length > 0 && grupoNome === defaultGroupName) {
          setGrupoNome(list[0].nome);
          setCargoBase(list[0].cargoBase);
        }
      })
      .catch(() => {
        // Silencioso: fallback para grupo padrão
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceOwnerId]);

  const unitOptions = useMemo(() => {
    const opts = new Set<string>([defaultUnit, 'MATRIZ']);
    existingUsers.forEach((u) => {
      if (u.unidadePrincipal) opts.add(u.unidadePrincipal);
    });
    return Array.from(opts);
  }, [defaultUnit, existingUsers]);

  const applyReferenceUser = (userId: string) => {
    setRefUserId(userId);
    if (!userId) return;
    const found = existingUsers.find((u) => u.id === userId);
    if (!found) return;
    setCargoBase(found.cargo);
    if (found.unidadePrincipal) setUnidadePrincipal(found.unidadePrincipal);
    if (found.grupoNome) setGrupoNome(found.grupoNome);
    setDraftExtras([...(found.permissoesExtras ?? [])]);
    setDraftBlocked([...(found.permissoesBloqueadas ?? [])]);
    if (found.tiposAcesso) {
      setAcessoSistema(found.tiposAcesso.includes('sistema'));
      setAcessoMobile(found.tiposAcesso.includes('mobile'));
      setAcessoConferencia(found.tiposAcesso.includes('conferencia'));
    }
    onNotify(`Permissões copiadas de ${found.nome}.`);
  };

  const handleGroupChange = (nextName: string) => {
    setGrupoNome(nextName);
    const match = groups.find((g) => g.nome === nextName);
    if (match) {
      setCargoBase(match.cargoBase);
      setDraftExtras([]);
      setDraftBlocked([]);
      if (match.horarioInicio) setHorarioInicio(match.horarioInicio);
      if (match.horarioFim) setHorarioFim(match.horarioFim);
    }
  };

  const handleCargoChange = (nextCargo: AppUserRole) => {
    setCargoBase(nextCargo);
    setDraftExtras([]);
    setDraftBlocked([]);
  };

  const toggleScreenPermission = (code: ScreenCode) => {
    const inRole = ROLE_META[cargoBase].defaultScreens.includes(code);
    if (inRole) {
      if (draftBlocked.includes(code)) {
        setDraftBlocked((prev) => prev.filter((c) => c !== code));
      } else {
        setDraftBlocked((prev) => [...prev, code]);
        setDraftExtras((prev) => prev.filter((c) => c !== code));
      }
    } else {
      if (draftExtras.includes(code)) {
        setDraftExtras((prev) => prev.filter((c) => c !== code));
      } else {
        setDraftExtras((prev) => [...prev, code]);
        setDraftBlocked((prev) => prev.filter((c) => c !== code));
      }
    }
  };

  const grantAllScreens = () => {
    const roleSet = new Set(ROLE_META[cargoBase].defaultScreens);
    setDraftBlocked([]);
    setDraftExtras(ALL_SCREEN_CODES.filter((c) => !roleSet.has(c)));
  };

  const resetRoleDefaults = () => {
    setDraftExtras([]);
    setDraftBlocked([]);
  };

  const effectiveCount = getEffectiveScreens(
    {
      cargo: cargoBase,
      permissoesExtras: draftExtras,
      permissoesBloqueadas: draftBlocked,
    },
    false,
  ).length;

  const resetForm = () => {
    setRefUserId('');
    setPrimeiroNome('');
    setNomeCompleto('');
    setEmail('');
    setDataNascimento('');
    setCelular('');
    setLoginAcesso('');
    setIpsPermitidos('');
    setSenha('123456');
    setVigencia('');
    setDraftExtras([]);
    setDraftBlocked([]);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const fullName = nomeCompleto.trim() || primeiroNome.trim();
    if (!primeiroNome.trim() || fullName.length < 2) {
      setErrorMsg('Preencha Primeiro Nome e Nome Completo.');
      return;
    }
    const loginIdentifier = loginAcesso.trim() || email.trim();
    if (!loginIdentifier) {
      setErrorMsg('Informe o Login de acesso.');
      return;
    }
    if (!loginIdentifier.includes('@') && sanitizeUsername(loginIdentifier).length < 3) {
      setErrorMsg('O Login de acesso deve ter pelo menos 3 caracteres.');
      return;
    }
    if (senha.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    const tipos: string[] = [];
    if (acessoSistema) tipos.push('sistema');
    if (acessoMobile) tipos.push('mobile');
    if (acessoConferencia) tipos.push('conferencia');
    if (tipos.length === 0) tipos.push('sistema');

    const cleanExtras = draftExtras.filter(
      (c) => !ROLE_META[cargoBase].defaultScreens.includes(c),
    );
    const cleanBlocked = draftBlocked.filter((c) =>
      ROLE_META[cargoBase].defaultScreens.includes(c),
    );

    const controleHorario =
      horarioMode === 'grupo'
        ? 'grupo'
        : `personalizado:${horarioInicio || '08:00'}-${horarioFim || '18:00'}`;

    setSaving(true);
    try {
      const created = await createWorkspaceUserAccount({
        workspaceOwnerId,
        nome: fullName,
        loginIdentifier,
        password: senha,
        cargo: cargoBase,
        permissoesExtras: cleanExtras,
        permissoesBloqueadas: cleanBlocked,
        primeiroNome: primeiroNome.trim(),
        dataNascimento: dataNascimento.trim(),
        celular: celular.trim(),
        unidadePrincipal,
        grupoNome,
        tiposAcesso: tipos.join(','),
        ipsPermitidos: ipsPermitidos.trim(),
        sessaoExpiraMin: Number(sessaoExpiraMin) || 480,
        validadeSenhaDias: Number(validadeSenhaDias) || 90,
        vigencia: vigencia.trim(),
        controleHorario,
        trocarSenhaPrimeiroAcesso: true,
      });

      onCreated(created);
      onNotify(`Usuário "${created.username}" (${ROLE_META[created.cargo].label}) incluído com sucesso.`);
      resetForm();
    } catch (err) {
      const authMsg = formatAuthErrorPtBr(err);
      if (
        authMsg &&
        authMsg !== 'Não foi possível concluir a autenticação. Verifique os dados e tente novamente.'
      ) {
        setErrorMsg(authMsg);
      } else if (err instanceof Error && err.message && !err.message.startsWith('{')) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(authMsg || 'Erro ao incluir usuário.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#C8C8C8] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[#222]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b border-[#666]">
        <h2 className="text-[14px] font-bold text-[#111]">115 - Incluir novo usuário</h2>
        <button
          type="button"
          onClick={onOpenList}
          className="h-[26px] px-2.5 bg-[#F5F5F5] border border-[#BDBDBD] rounded-[2px] text-[11px] font-bold text-[#333] hover:bg-[#EAEAEA] cursor-pointer inline-flex items-center gap-1"
        >
          <Users className="w-3.5 h-3.5" />
          116 - Lista Usuários
        </button>
      </div>

      {/* Tipos de acessos + Usuário referência */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-3">
        <div>
          <div className="text-[11px] font-bold text-[#222] mb-1.5">Tipos de acessos</div>
          <div className="flex flex-wrap items-center gap-4 text-[12px]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acessoSistema}
                onChange={(e) => setAcessoSistema(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1565C0]"
              />
              <span>Sistema</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acessoMobile}
                onChange={(e) => setAcessoMobile(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1565C0]"
              />
              <span>APP {cleanBrand} Mobile</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acessoConferencia}
                onChange={(e) => setAcessoConferencia(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1565C0]"
              />
              <span>APP Conferência</span>
            </label>
          </div>
        </div>

        <div className="w-full lg:w-[270px]">
          <label className="block text-[11px] font-bold text-[#222] mb-1">
            Usuário referência
          </label>
          <select
            value={refUserId}
            onChange={(e) => applyReferenceUser(e.target.value)}
            className={selInputCls}
          >
            <option value="">Nenhum</option>
            {existingUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome} ({u.username})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Dados pessoais */}
      <div className="space-y-2.5 mb-5">
        <div className="max-w-[320px]">
          <label className="block text-[11px] font-bold text-[#222] mb-1">Primeiro Nome</label>
          <input
            type="text"
            value={primeiroNome}
            onChange={(e) => {
              setPrimeiroNome(e.target.value);
              if (!nomeCompleto.trim()) setLoginAcesso(sanitizeUsername(e.target.value));
            }}
            className={reqInputCls}
            required
          />
        </div>

        <div className="max-w-[590px]">
          <label className="block text-[11px] font-bold text-[#222] mb-1">Nome Completo</label>
          <input
            type="text"
            value={nomeCompleto}
            onChange={(e) => setNomeCompleto(e.target.value)}
            className={reqInputCls}
            required
          />
        </div>

        <div className="max-w-[590px]">
          <label className="block text-[11px] font-bold text-[#222] mb-1">E-mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@empresa.com.br (opcional se usar login curto)"
            className={optInputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[760px]">
          <div className="max-w-[215px]">
            <label className="block text-[11px] font-bold text-[#222] mb-1">
              Data de Nascimento
            </label>
            <input
              type="date"
              value={dataNascimento}
              onChange={(e) => setDataNascimento(e.target.value)}
              className={reqInputCls}
            />
          </div>
          <div className="max-w-[215px]">
            <label className="block text-[11px] font-bold text-[#222] mb-1">Celular</label>
            <input
              type="tel"
              value={celular}
              onChange={(e) => setCelular(e.target.value)}
              placeholder="(00) 00000-0000"
              className={reqInputCls}
            />
          </div>
        </div>
      </div>

      {/* Duas colunas: Dados para acesso / Controle de Horário */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-5">
        <div>
          <div className="text-[13px] font-bold text-[#111] pb-1 mb-2.5 border-b border-dotted border-[#888]">
            Dados para acesso ao sistema
          </div>
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#222] mb-1">
                  Unidade principal
                </label>
                <select
                  value={unidadePrincipal}
                  onChange={(e) => setUnidadePrincipal(e.target.value)}
                  className={selInputCls}
                >
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#222] mb-1">
                  Cargo base (permissões)
                </label>
                <select
                  value={cargoBase}
                  onChange={(e) => handleCargoChange(e.target.value as AppUserRole)}
                  className={selInputCls}
                >
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="max-w-[270px]">
              <label className="block text-[11px] font-bold text-[#222] mb-1">
                Grupo de usuários
              </label>
              <select
                value={grupoNome}
                onChange={(e) => handleGroupChange(e.target.value)}
                className={selInputCls}
              >
                <option value={defaultGroupName}>{defaultGroupName}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.nome}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-w-[400px]">
              <label className="block text-[11px] font-bold text-[#222] mb-1">
                Login de acesso
              </label>
              <input
                type="text"
                value={loginAcesso}
                onChange={(e) => setLoginAcesso(e.target.value)}
                placeholder="ex.: joao.silva"
                className={`${reqInputCls} font-mono`}
                required
              />
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <div className="w-[215px]">
                <label className="block text-[11px] font-bold text-[#222] mb-1">
                  Acessar somente a partir do(s) IP(s)
                </label>
                <input
                  type="text"
                  value={ipsPermitidos}
                  onChange={(e) => setIpsPermitidos(e.target.value)}
                  placeholder="Livre se vazio"
                  className={optInputCls}
                />
              </div>
              <div className="w-[155px]">
                <label className="block text-[11px] font-bold text-[#222] mb-1">
                  Sessão expira em
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={10080}
                    value={sessaoExpiraMin}
                    onChange={(e) => setSessaoExpiraMin(e.target.value)}
                    className={optInputCls}
                  />
                  <span
                    className="text-[14px] font-extrabold text-[#222] cursor-help"
                    title="Tempo em minutos até expirar a sessão por inatividade"
                  >
                    ?
                  </span>
                </div>
              </div>
            </div>

            <div className="w-[155px]">
              <label className="block text-[11px] font-bold text-[#222] mb-1">
                Validade de Senha
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={validadeSenhaDias}
                  onChange={(e) => setValidadeSenhaDias(e.target.value)}
                  className={optInputCls}
                />
                <span
                  className="text-[14px] font-extrabold text-[#222] cursor-help"
                  title="Quantidade de dias até exigir nova senha (0 = sem expiração)"
                >
                  ?
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#222] mb-1">Senha</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="h-[26px] w-[100px] bg-white border border-[#D4D4D4] rounded-[1px] px-2 text-[13px] font-extrabold text-[#991B1B] font-mono outline-none focus:border-[#B91C1C]"
                  required
                />
                <span className="text-[11px] font-bold text-[#222]">
                  (Será solicitado que o usuário altere a senha no primeiro acesso!)
                </span>
              </div>
            </div>

            <div className="w-[155px]">
              <label className="block text-[11px] font-bold text-[#222] mb-1">Vigência</label>
              <input
                type="date"
                value={vigencia}
                onChange={(e) => setVigencia(e.target.value)}
                className={optInputCls}
              />
            </div>
          </div>
        </div>

        {/* Controle de Horário */}
        <div>
          <div className="text-[13px] font-bold text-[#111] pb-1 mb-2.5 border-b border-dotted border-[#888]">
            Controle de Horário para acesso ao sistema
          </div>
          <div className="space-y-2 text-[12px]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="horarioMode"
                checked={horarioMode === 'grupo'}
                onChange={() => setHorarioMode('grupo')}
                className="accent-[#1565C0]"
              />
              <span className="font-semibold">
                Usar o controle de horário do grupo do usuário.
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="horarioMode"
                checked={horarioMode === 'personalizado'}
                onChange={() => setHorarioMode('personalizado')}
                className="accent-[#1565C0]"
              />
              <span className="font-semibold">Usar um controle de horário personalizado.</span>
            </label>

            {horarioMode === 'personalizado' && (
              <div className="mt-2 ml-6 flex flex-wrap items-center gap-3 p-2.5 bg-[#F8FAFC] border border-[#CBD5E1]">
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">De</label>
                  <input
                    type="time"
                    value={horarioInicio}
                    onChange={(e) => setHorarioInicio(e.target.value)}
                    className={`${optInputCls} w-[110px]`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Até</label>
                  <input
                    type="time"
                    value={horarioFim}
                    onChange={(e) => setHorarioFim(e.target.value)}
                    className={`${optInputCls} w-[110px]`}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Permissões especiais */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1 mb-2.5 border-b border-dotted border-[#888]">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-bold text-[#111]">Permissões especiais</span>
            <span className="text-[11px] text-[#555] font-mono">
              ({effectiveCount}/{ALL_SCREEN_CODES.length} telas liberadas)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={grantAllScreens}
              className="h-[24px] px-2 bg-[#F5F5F5] border border-[#BDBDBD] rounded-[2px] text-[10px] font-bold text-[#333] hover:bg-[#EAEAEA] cursor-pointer"
            >
              Liberar todas
            </button>
            <button
              type="button"
              onClick={resetRoleDefaults}
              className="h-[24px] px-2 bg-[#F5F5F5] border border-[#BDBDBD] rounded-[2px] text-[10px] font-bold text-[#333] hover:bg-[#EAEAEA] cursor-pointer inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Restaurar padrão do cargo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {SCREEN_MODULES.map((mod) => {
            const modScreens = SCREENS.filter((s) => s.module === mod);
            if (modScreens.length === 0) return null;
            return (
              <div key={mod} className="border border-[#D0D7DE] bg-[#FAFAFA]">
                <div className="px-2 py-1 bg-[#EAEAEA] border-b border-[#D0D7DE] text-[11px] font-bold text-[#222]">
                  {mod}
                </div>
                <div className="p-2 flex flex-wrap gap-1">
                  {modScreens.map((screen) => {
                    const st = getScreenPermissionState(
                      cargoBase,
                      draftExtras,
                      draftBlocked,
                      screen.code,
                    );
                    const clsMap = {
                      role: 'bg-[#E8F1FC] border-[#7EA5D1] text-[#0F2438]',
                      extra: 'bg-emerald-50 border-emerald-500 text-emerald-900',
                      blocked: 'bg-red-50 border-red-300 text-red-900 line-through',
                      none: 'bg-white border-[#CCC] text-[#666]',
                    };
                    return (
                      <button
                        key={screen.code}
                        type="button"
                        onClick={() => toggleScreenPermission(screen.code)}
                        title={screen.label}
                        className={`px-1.5 py-0.5 border rounded-[2px] text-[10px] font-semibold cursor-pointer ${clsMap[st]}`}
                      >
                        #{screen.code} {screen.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="mb-3 bg-red-50 border border-red-300 px-3 py-2 text-[11px] font-bold text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#D4D4D4]">
        <button
          type="button"
          onClick={resetForm}
          disabled={saving}
          className="h-[30px] px-4 bg-[#F5F5F5] border border-[#BDBDBD] rounded-[2px] text-[12px] font-bold text-[#333] hover:bg-[#EAEAEA] cursor-pointer disabled:opacity-50"
        >
          Limpar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="h-[30px] px-4 bg-[#0F2C4C] hover:bg-[#163A63] border border-[#0B2038] rounded-[2px] text-[12px] font-bold text-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Salvando...' : 'Incluir usuário'}
        </button>
      </div>
    </form>
  );
}

export function GruposUsuariosView({
  workspaceOwnerId,
  brandName,
  mode,
  onModeChange,
  onNotify,
}: {
  workspaceOwnerId: string;
  brandName: string;
  mode: 'create' | 'list';
  onModeChange: (next: 'create' | 'list') => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [cargoBase, setCargoBase] = useState<AppUserRole>('operacional');
  const [horarioInicio, setHorarioInicio] = useState('08:00');
  const [horarioFim, setHorarioFim] = useState('18:00');
  const [ativo, setAtivo] = useState(true);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listUserGroups(workspaceOwnerId);
      setGroups(list);
    } catch {
      onNotify('Erro ao carregar grupos de usuários.', 'err');
    } finally {
      setLoading(false);
    }
  }, [workspaceOwnerId, onNotify]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      onNotify('Informe o nome do grupo.', 'err');
      return;
    }
    setSaving(true);
    try {
      const created = await createUserGroup(workspaceOwnerId, {
        nome: nome.trim().toUpperCase(),
        descricao: descricao.trim(),
        cargoBase,
        horarioInicio: horarioInicio || '08:00',
        horarioFim: horarioFim || '18:00',
        ativo,
      });
      setGroups((prev) =>
        [...prev, created].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      );
      setNome('');
      setDescricao('');
      onNotify(`Grupo "${created.nome}" criado com sucesso.`);
      onModeChange('list');
    } catch {
      onNotify('Erro ao criar grupo de usuários.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (group: UserGroup) => {
    try {
      await deleteUserGroup(group.id);
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
      onNotify(`Grupo "${group.nome}" removido.`);
    } catch {
      onNotify('Erro ao remover grupo.', 'err');
    }
  };

  const cleanBrand = brandName.trim() || 'EMPRESA';

  return (
    <div className="bg-white border border-[#C8C8C8] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[#222]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b border-[#666]">
        <h2 className="text-[14px] font-bold text-[#111]">
          {mode === 'create' ? '253 - Incluir Grupo' : '254 - Lista Grupos'}
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onModeChange('list')}
            className={`h-[26px] px-2.5 border rounded-[2px] text-[11px] font-bold cursor-pointer ${
              mode === 'list'
                ? 'bg-[#0F2C4C] text-white border-[#0B2038]'
                : 'bg-[#F5F5F5] text-[#333] border-[#BDBDBD] hover:bg-[#EAEAEA]'
            }`}
          >
            254 - Lista Grupos ({groups.length})
          </button>
          <button
            type="button"
            onClick={() => onModeChange('create')}
            className={`h-[26px] px-2.5 border rounded-[2px] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 ${
              mode === 'create'
                ? 'bg-[#0F2C4C] text-white border-[#0B2038]'
                : 'bg-[#F5F5F5] text-[#333] border-[#BDBDBD] hover:bg-[#EAEAEA]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            253 - Incluir Grupo
          </button>
        </div>
      </div>

      {mode === 'create' ? (
        <form onSubmit={handleCreate} className="space-y-3 max-w-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold mb-1">Nome do Grupo</label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder={`Ex.: ${cleanBrand.toUpperCase().replace(/[^A-Z0-9]+/g, '')}.OPERACIONAL`}
                className={reqInputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Cargo Base</label>
              <select
                value={cargoBase}
                onChange={(e) => setCargoBase(e.target.value as AppUserRole)}
                className={selInputCls}
              >
                {ROLE_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_META[r].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold mb-1">Descrição</label>
            <input
              type="text"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Finalidade e escopo deste grupo de usuários"
              className={optInputCls}
            />
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div className="w-[130px]">
              <label className="block text-[11px] font-bold mb-1">Horário Início</label>
              <input
                type="time"
                value={horarioInicio}
                onChange={(e) => setHorarioInicio(e.target.value)}
                className={optInputCls}
              />
            </div>
            <div className="w-[130px]">
              <label className="block text-[11px] font-bold mb-1">Horário Fim</label>
              <input
                type="time"
                value={horarioFim}
                onChange={(e) => setHorarioFim(e.target.value)}
                className={optInputCls}
              />
            </div>
            <label className="inline-flex items-center gap-1.5 h-[28px] text-[12px] font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={ativo}
                onChange={(e) => setAtivo(e.target.checked)}
                className="accent-[#1565C0]"
              />
              <span>Grupo Ativo</span>
            </label>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="h-[30px] px-4 bg-[#0F2C4C] hover:bg-[#163A63] border border-[#0B2038] rounded-[2px] text-[12px] font-bold text-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Salvar Grupo'}
            </button>
          </div>
        </form>
      ) : loading ? (
        <div className="py-8 text-center text-[12px] text-[#555]">Carregando grupos...</div>
      ) : groups.length === 0 ? (
        <div className="py-8 text-center text-[12px] text-[#555]">
          Nenhum grupo cadastrado ainda. Clique em <strong>253 - Incluir Grupo</strong> para criar o
          primeiro grupo.
        </div>
      ) : (
        <div className="border border-[#B0B0B0] overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#F6F2E4] text-[#333] text-[11px] font-bold border-b border-[#B0B0B0]">
                <th className="px-3 py-2 text-left border-r border-[#D6D2C4]">GRUPO</th>
                <th className="px-3 py-2 text-left border-r border-[#D6D2C4]">DESCRIÇÃO</th>
                <th className="px-3 py-2 text-left border-r border-[#D6D2C4]">CARGO BASE</th>
                <th className="px-3 py-2 text-center border-r border-[#D6D2C4]">HORÁRIO</th>
                <th className="px-3 py-2 text-center border-r border-[#D6D2C4]">STATUS</th>
                <th className="px-3 py-2 text-center w-[70px]">AÇÃO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFDFDF]">
              {groups.map((g) => (
                <tr key={g.id} className="hover:bg-[#F5F9FC]">
                  <td className="px-3 py-2 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">
                    {g.nome}
                  </td>
                  <td className="px-3 py-2 text-[#444] border-r border-[#EAEAEA]">
                    {g.descricao || '—'}
                  </td>
                  <td className="px-3 py-2 border-r border-[#EAEAEA]">
                    {ROLE_META[g.cargoBase]?.label ?? g.cargoBase}
                  </td>
                  <td className="px-3 py-2 text-center font-mono border-r border-[#EAEAEA]">
                    {g.horarioInicio} - {g.horarioFim}
                  </td>
                  <td className="px-3 py-2 text-center border-r border-[#EAEAEA]">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold border ${
                        g.ativo
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-red-50 text-red-800 border-red-300'
                      }`}
                    >
                      {g.ativo ? 'ATIVO' : 'INATIVO'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => void handleDelete(g)}
                      title={`Excluir grupo ${g.nome}`}
                      className="p-1 text-slate-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

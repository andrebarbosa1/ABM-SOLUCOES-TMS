import React, { useState } from 'react';
import { Coleta, MinutaPrefill, ScreenCode, TmsDataState } from '../../lib/types';
import { EmitirMinutaScreen } from '../screens/EmitirMinutaScreen';
import { RastreamentoScreen } from '../screens/RastreamentoScreen';
import {
  AgendamentoColetasView,
  EmitirColetaView,
  ListaColetasView,
} from './OperacionalColetasViews';
import {
  ArquivoComprovantesView,
  GerarCteView,
  GerarEtiquetasView,
  RelatoriosOperacionalView,
} from './OperacionalFiscalFerramentasViews';
import {
  IncluirDespachoView,
  ManifestosAgentesView,
  RastreamentoRemessasView,
} from './OperacionalLogisticaViews';
import {
  ExpedicaoDocasView,
  FilaFiscalView,
  PainelOperacionalView,
  RoteirizacaoGpsView,
} from './OperacionalAvancadoViews';
import {
  CarregamentoDescargaView,
  PesquisarEtiquetasView,
  ProcessosVolumesView,
} from './GestaoVolumesViews';
import { AppConferenteScreen } from '../screens/AppConferenteScreen';
import { usePermissions } from '../PermissionsContext';
import { OPERACIONAL_MENUS, OperacionalGroupKey, OperacionalTopNav } from './OperacionalTopNav';

interface ActiveSubView {
  group: OperacionalGroupKey;
  code: string;
  label: string;
}

export function OperacionalHub({
  initialGroup = 'coletas',
  initialCode = '138',
  initialLabel = '138 - Lista de Coletas',
  uid,
  data,
  prefill,
  onClearPrefill,
  onRefresh,
  onNotify,
  onNavigate,
  canEditDelivered = false,
  operatorName,
}: {
  initialGroup?: OperacionalGroupKey;
  initialCode?: string;
  initialLabel?: string;
  uid: string;
  data: TmsDataState;
  prefill?: MinutaPrefill | null;
  onClearPrefill?: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onNavigate: (code: ScreenCode) => void;
  canEditDelivered?: boolean;
  operatorName?: string;
}) {
  const { canAccessSubArea } = usePermissions();
  const [active, setActive] = useState<ActiveSubView>({
    group: initialGroup,
    code: initialCode,
    label: initialLabel,
  });
  const [copyColeta, setCopyColeta] = useState<Coleta | null>(null);

  const allowedGroups = React.useMemo(
    () =>
      OPERACIONAL_MENUS.map((m) => m.key).filter((k) =>
        canAccessSubArea('382', k),
      ),
    [canAccessSubArea],
  );

  const effectiveActive = React.useMemo<ActiveSubView>(() => {
    if (allowedGroups.includes(active.group)) return active;
    const firstKey = allowedGroups[0];
    if (!firstKey) return active;
    const menu = OPERACIONAL_MENUS.find((m) => m.key === firstKey);
    const firstItem = menu?.items?.[0];
    return {
      group: firstKey,
      code: firstItem?.code || firstKey,
      label: firstItem?.label || menu?.label || firstKey,
    };
  }, [allowedGroups, active]);

  const handleSelect = (group: OperacionalGroupKey, code: string, label: string) => {
    if (group === 'dashboard') {
      onNavigate('000');
      return;
    }
    if (!canAccessSubArea('382', group)) {
      return;
    }
    if (group === 'emissao' && code === '128') {
      onNavigate('510');
      return;
    }
    if (group === 'rastreamento' && code === '127') {
      onNavigate('127');
      return;
    }
    if (group === 'ferramentas' && code === '700') {
      onNavigate('700');
      return;
    }
    if (!(group === 'coletas' && code === '137')) {
      setCopyColeta(null);
    }
    setActive({ group, code, label });
  };

  const renderContent = () => {
    if (allowedGroups.length === 0) {
      return (
        <div className="bg-white border border-[#C8C8C8] p-6 text-center text-xs text-slate-600">
          Nenhuma área do módulo <strong>Operacional</strong> está liberada para o seu usuário.
        </div>
      );
    }
    const { group, code, label } = effectiveActive;

    if (group === 'painel') {
      return (
        <PainelOperacionalView
          data={data}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      );
    }

    if (group === 'emissao' && code === '001') {
      return (
        <EmitirMinutaScreen
          uid={uid}
          data={data}
          prefill={prefill ?? null}
          onClearPrefill={onClearPrefill ?? (() => {})}
          onRefresh={onRefresh}
          onNotify={onNotify}
          onNavigate={onNavigate}
        />
      );
    }

    if (group === 'relatorios') {
      return <RelatoriosOperacionalView data={data} onNotify={onNotify} />;
    }

    if (
      group === 'coletas' ||
      (group === 'emissao' && (code === '137' || code === '449' || code === '472'))
    ) {
      if (code === '283') {
        return (
          <AgendamentoColetasView
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
            onOpenEmitir={() =>
              setActive({ group: 'coletas', code: '137', label: '137 - Emitir Coleta' })
            }
          />
        );
      }
      if (code === '138' || code === '663' || code === '473') {
        return (
          <ListaColetasView
            data={data}
            title={label}
            auditMode={code === '663'}
            copyMode={code === '473'}
            onRefresh={onRefresh}
            onNotify={onNotify}
            onOpenEmitir={() =>
              setActive({ group: 'coletas', code: '137', label: '137 - Emitir Coleta' })
            }
            onCopyColeta={(c) => {
              setCopyColeta(c);
              setActive({ group: 'coletas', code: '137', label: '137 - Emitir Coleta' });
            }}
          />
        );
      }
      return (
        <EmitirColetaView
          uid={uid}
          data={data}
          initialColeta={copyColeta}
          onClearCopy={() => setCopyColeta(null)}
          onRefresh={onRefresh}
          onNotify={onNotify}
          onOpenList={() =>
            setActive({ group: 'coletas', code: '138', label: '138 - Lista de Coletas' })
          }
        />
      );
    }

    if (
      group === 'despachos' ||
      (group === 'emissao' && (code === '130' || code === '625' || code === '225'))
    ) {
      if (code === '641') {
        return (
          <ExpedicaoDocasView
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
            operatorName={operatorName}
          />
        );
      }
      if (code === '129' || code === '776' || code === '069') {
        return (
          <ManifestosAgentesView
            data={data}
            title={label}
            onRefresh={onRefresh}
            onNotify={onNotify}
            onOpenFullManifestos={() =>
              setActive({ group: 'despachos', code: '130', label: '130 - Incluir despachos' })
            }
          />
        );
      }
      return (
        <IncluirDespachoView
          uid={uid}
          data={data}
          onRefresh={onRefresh}
          onNotify={onNotify}
          onOpenList={() =>
            setActive({ group: 'despachos', code: '129', label: '129 - Despachos' })
          }
        />
      );
    }

    if (group === 'manifestos') {
      if (code === '502') {
        return (
          <RoteirizacaoGpsView
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
            onNavigate={onNavigate}
          />
        );
      }
      return (
        <ManifestosAgentesView
          data={data}
          title={code === '186' ? '186 - Lista de Manifestos' : label}
          auditMode={code === '455'}
          onRefresh={onRefresh}
          onNotify={onNotify}
          onOpenFullManifestos={() =>
            setActive({ group: 'despachos', code: '130', label: '130 - Incluir despachos' })
          }
        />
      );
    }

    if (
      group === 'cte' ||
      (group === 'emissao' &&
        (code === '650' || code === '223' || code === '785' || code === '786' || code === '784'))
    ) {
      if (code === '095') {
        return (
          <FilaFiscalView
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
            onNavigate={onNavigate}
          />
        );
      }
      return (
        <GerarCteView
          data={data}
          title={label}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      );
    }

    if (group === 'rastreamento') {
      if (code === '154' || code === '353' || code === '399') {
        const preset =
          code === '154'
            ? 'atrasados'
            : code === '353'
              ? 'awb'
              : 'agendadas';
        return (
          <RastreamentoRemessasView
            data={data}
            title={label}
            presetMode={preset}
            onRefresh={onRefresh}
            onNotify={onNotify}
            onNavigate={onNavigate}
            onOpenDespacho={() =>
              setActive({ group: 'despachos', code: '130', label: '130 - Incluir despachos' })
            }
            onOpenManifestos={() =>
              setActive({ group: 'manifestos', code: '186', label: '186 - Agente' })
            }
          />
        );
      }

      return (
        <RastreamentoScreen
          uid={uid}
          data={data}
          canEditDelivered={canEditDelivered}
          operatorName={operatorName}
          onRefresh={onRefresh}
          onNotify={(msg, tone) => onNotify(msg, tone)}
          onNavigate={(targetCode) => {
            if (targetCode === '001') {
              setActive({ group: 'emissao', code: '001', label: '001 - Emitir Minuta' });
              return;
            }
            if (targetCode === '129') {
              onNavigate('130');
              return;
            }
            onNavigate(targetCode);
          }}
        />
      );
    }

    if (group === 'volumes') {
      if (code === '310' || code === '311') {
        return (
          <CarregamentoDescargaView
            key={code}
            uid={uid}
            mode={code === '310' ? 'carregamento' : 'descarga'}
            data={data}
            operatorName={operatorName}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        );
      }
      if (code === '104') {
        return <GerarEtiquetasView data={data} onNotify={onNotify} />;
      }
      if (code === '312') {
        return (
          <PesquisarEtiquetasView
            uid={uid}
            data={data}
            onNotify={onNotify}
          />
        );
      }
      if (code === '314') {
        return (
          <AppConferenteScreen
            uid={uid}
            data={data}
            operatorName={operatorName}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        );
      }
      return (
        <ProcessosVolumesView
          uid={uid}
          data={data}
          onOpenCarregamento={() =>
            setActive({ group: 'volumes', code: '310', label: '310 - Carregamento' })
          }
          onOpenDescarga={() =>
            setActive({ group: 'volumes', code: '311', label: '311 - Descarga' })
          }
          onOpenAppConferente={() =>
            setActive({ group: 'volumes', code: '314', label: '314 - App do Conferente (Mobile)' })
          }
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      );
    }

    if (group === 'ferramentas') {
      if (code === '104') {
        return <GerarEtiquetasView data={data} onNotify={onNotify} />;
      }
      return (
        <ArquivoComprovantesView
          data={data}
          title={code === '232' ? '232 - Arquivo de comprovantes' : label}
          onNotify={onNotify}
        />
      );
    }

    return (
      <ListaColetasView
        data={data}
        title="138 - Lista de Coletas"
        onRefresh={onRefresh}
        onNotify={onNotify}
        onOpenEmitir={() =>
          setActive({ group: 'coletas', code: '137', label: '137 - Emitir Coleta' })
        }
      />
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-[#E2E2E2]">
      <OperacionalTopNav
        activeGroup={effectiveActive.group}
        activeCode={effectiveActive.code}
        allowedGroups={allowedGroups}
        onSelect={handleSelect}
      />
      <div className="p-2 flex-1">{renderContent()}</div>
    </div>
  );
}

import React, { useState } from 'react';
import { MinutaPrefill, ScreenCode, TmsDataState } from '../../lib/types';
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
  RelatoriosOperacionalView,
} from './OperacionalFiscalFerramentasViews';
import {
  IncluirDespachoView,
  ManifestosAgentesView,
  RastreamentoRemessasView,
} from './OperacionalLogisticaViews';
import { OperacionalGroupKey, OperacionalTopNav } from './OperacionalTopNav';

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
  const [active, setActive] = useState<ActiveSubView>({
    group: initialGroup,
    code: initialCode,
    label: initialLabel,
  });

  const handleSelect = (group: OperacionalGroupKey, code: string, label: string) => {
    if (group === 'dashboard') {
      onNavigate('000');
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
    setActive({ group, code, label });
  };

  const renderContent = () => {
    const { group, code, label } = active;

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
            onRefresh={onRefresh}
            onNotify={onNotify}
            onOpenEmitir={() =>
              setActive({ group: 'coletas', code: '137', label: '137 - Emitir Coleta' })
            }
          />
        );
      }
      return (
        <EmitirColetaView
          uid={uid}
          data={data}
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
      return (
        <ManifestosAgentesView
          data={data}
          title={code === '186' ? '186 - Manifestos > Agentes representantes' : label}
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
      return (
        <GerarCteView
          data={data}
          title={label}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      );
    }

    if (
      group === 'rastreamento' ||
      (group === 'ferramentas' && ['95', '104', '403', '580', '610', '731'].includes(code))
    ) {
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

    if (group === 'ferramentas') {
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
        activeGroup={active.group}
        activeCode={active.code}
        onSelect={handleSelect}
      />
      <div className="p-2 flex-1">{renderContent()}</div>
    </div>
  );
}

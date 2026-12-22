import React, { useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { Client } from '../../lib/types';
import { lookupPartyByDocument } from '../../lib/tmsUtils';
import {
  xpInputCls,
  xpLabelCls,
  xpMiniBtnCls,
} from './coletaDesktopHelpers';

export interface PickedParty {
  nome: string;
  documento: string;
  endereco: string;
  cidadeUf: string;
  cep: string;
  telefone: string;
  email: string;
}

export function ColetaClientLookupModal({
  open,
  title,
  clients,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  clients: Client[];
  onSelect: (party: PickedParty) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docErr, setDocErr] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    if (!q) return clients;
    return clients.filter((c) => {
      const hay = `${c.razaoSocial} ${c.nomeFantasia ?? ''} ${c.documento} ${c.cidade} ${c.uf} ${c.endereco ?? ''}`.toLowerCase();
      if (hay.includes(q)) return true;
      if (qDigits.length >= 3 && c.documento.replace(/\D/g, '').includes(qDigits)) return true;
      return false;
    });
  }, [clients, query]);

  if (!open) return null;

  const handleSearchExternal = async () => {
    const digits = query.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) {
      setDocErr('Digite um CPF (11 dígitos) ou CNPJ (14 dígitos) para consultar.');
      return;
    }
    setLoadingDoc(true);
    setDocErr(null);
    try {
      const res = await lookupPartyByDocument(digits, clients);
      onSelect({
        nome: res.nome,
        documento: res.documento,
        endereco: res.endereco || '',
        cidadeUf: res.cidadeUf || '',
        cep: res.cep || '',
        telefone: res.telefone || '',
        email: '',
      });
      setQuery('');
      onClose();
    } catch (err) {
      setDocErr(err instanceof Error ? err.message : 'Documento não encontrado.');
    } finally {
      setLoadingDoc(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-900/45 flex items-center justify-center p-3">
      <div className="w-full max-w-2xl bg-[#DCE8F5] border-2 border-[#4B75A3] shadow-2xl rounded-[3px] overflow-hidden">
        <div className="h-7 px-2.5 bg-gradient-to-b from-[#98C0E6] to-[#6B9CD0] border-b border-[#4B75A3] flex items-center justify-between text-[#0F2440] text-xs font-bold">
          <span>{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="w-5 h-4 bg-gradient-to-b from-[#E89186] to-[#C84B3D] text-white rounded-[2px] flex items-center justify-center cursor-pointer"
            aria-label="Fechar pesquisa"
          >
            <X className="w-3 h-3" />
          </button>
        </div>

        <div className="p-2.5 space-y-2">
          <div className="flex items-end gap-1.5">
            <div className="flex-1">
              <label className={xpLabelCls}>Pesquisar por Razão Social, Fantasia, Cidade ou CPF/CNPJ:</label>
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDocErr(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filtered.length === 1) {
                    e.preventDefault();
                    const c = filtered[0];
                    onSelect({
                      nome: c.razaoSocial,
                      documento: c.documento,
                      endereco: c.endereco || '',
                      cidadeUf: `${c.cidade} / ${c.uf}`,
                      cep: c.cep || '',
                      telefone: c.telefone || '',
                      email: c.email || '',
                    });
                    onClose();
                  }
                }}
                placeholder="Digite nome ou CPF/CNPJ..."
                className={xpInputCls}
              />
            </div>
            <button
              type="button"
              disabled={loadingDoc}
              onClick={() => void handleSearchExternal()}
              className="h-[22px] px-2.5 rounded-[1px] border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] hover:to-[#B8D2EC] text-[11px] font-semibold text-[#142840] inline-flex items-center gap-1 cursor-pointer shrink-0"
              title="Consultar CPF/CNPJ na Receita Federal"
            >
              {loadingDoc ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
              Buscar CNPJ/CPF
            </button>
          </div>

          {docErr && (
            <div className="text-[11px] bg-amber-50 border border-amber-400 text-amber-900 px-2 py-1">
              {docErr}
            </div>
          )}

          <div className="border border-[#7F9DB9] bg-white max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="sticky top-0 bg-gradient-to-b from-[#EDF3FA] to-[#D4E2F1] border-b border-[#9BB6D3] text-[#142840]">
                <tr>
                  <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">CPF / CNPJ</th>
                  <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Razão Social</th>
                  <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Cidade / UF</th>
                  <th className="py-1 px-2 font-semibold text-center">Sel.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2ECF5]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-600">
                      Nenhum cliente localizado no cadastro (#410). Use &quot;Buscar CNPJ/CPF&quot; acima.
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr
                      key={c.id}
                      onDoubleClick={() => {
                        onSelect({
                          nome: c.razaoSocial,
                          documento: c.documento,
                          endereco: c.endereco || '',
                          cidadeUf: `${c.cidade} / ${c.uf}`,
                          cep: c.cep || '',
                          telefone: c.telefone || '',
                          email: c.email || '',
                        });
                        onClose();
                      }}
                      className="hover:bg-[#0A74DA] hover:text-white cursor-pointer group"
                    >
                      <td className="py-1 px-2 font-mono border-r border-[#E2ECF5] whitespace-nowrap">
                        {c.documento}
                      </td>
                      <td className="py-1 px-2 border-r border-[#E2ECF5] font-medium">
                        {c.razaoSocial}
                      </td>
                      <td className="py-1 px-2 border-r border-[#E2ECF5] whitespace-nowrap">
                        {c.cidade} / {c.uf}
                      </td>
                      <td className="py-1 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            onSelect({
                              nome: c.razaoSocial,
                              documento: c.documento,
                              endereco: c.endereco || '',
                              cidadeUf: `${c.cidade} / ${c.uf}`,
                              cep: c.cep || '',
                              telefone: c.telefone || '',
                              email: c.email || '',
                            });
                            onClose();
                          }}
                          className={`${xpMiniBtnCls} w-auto px-2 text-[10px] font-bold`}
                        >
                          OK
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-[24px] px-4 rounded-[2px] border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[11px] font-semibold text-[#142840] cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

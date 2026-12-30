import React, { createContext, useContext } from 'react';

export const TODAS_FILIAIS_ID = '__TODAS__';
export const MATRIZ_FILIAL_ID = '__MATRIZ__';

export interface FilialOption {
  id: string;
  nome: string;
  sigla?: string;
  cnpj?: string;
  ie?: string;
  rntrc?: string;
  serieCte?: string;
  serieMdfe?: string;
  perfilOperacional?: string;
  horarioOperacao?: string;
  responsavel?: string;
  telefone?: string;
  email?: string;
  endereco?: string;
  cidadeUf?: string;
  emiteCteProprio?: boolean;
  operacao24h?: boolean;
  observacoes?: string;
  isTodas?: boolean;
  isMatriz?: boolean;
}

export interface FilialContextValue {
  filiais: FilialOption[];
  activeFilialId: string;
  activeFilial: FilialOption | null;
  activeFilialLabel: string;
  canSwitch: boolean;
  setActiveFilialId: (id: string) => void;
}

const defaultCtx: FilialContextValue = {
  filiais: [],
  activeFilialId: TODAS_FILIAIS_ID,
  activeFilial: null,
  activeFilialLabel: 'Todas as Filiais',
  canSwitch: false,
  setActiveFilialId: () => {},
};

export const FilialContext = createContext<FilialContextValue>(defaultCtx);

export function useFilial(): FilialContextValue {
  return useContext(FilialContext);
}

/**
 * Returns only real selectable units/branches (excludes the "Todas as Filiais" aggregate option).
 */
export function getSelectableFiliais(filiais: FilialOption[]): FilialOption[] {
  return filiais.filter((f) => !f.isTodas);
}

/**
 * Matches a stored user `unidadePrincipal` string against registered Filial options.
 */
export function matchFilialByValue(
  filiais: FilialOption[],
  raw?: string | null,
): FilialOption | undefined {
  const value = (raw || '').trim().toLowerCase();
  if (!value) return undefined;
  const selectable = getSelectableFiliais(filiais);
  return selectable.find((f) => {
    const id = f.id.trim().toLowerCase();
    const nome = f.nome.trim().toLowerCase();
    const sigla = (f.sigla || '').trim().toLowerCase();
    const cidadeUf = (f.cidadeUf || '').trim().toLowerCase();
    const full = sigla ? `${nome} (${sigla})` : nome;
    return (
      id === value ||
      nome === value ||
      (Boolean(sigla) && sigla === value) ||
      full === value ||
      (Boolean(cidadeUf) && cidadeUf === value)
    );
  });
}

/**
 * Checks whether a record belongs to the currently selected Filial.
 * - `Todas as Filiais`: matches everything.
 * - `Matriz`: matches explicit MATRIZ_FILIAL_ID OR legacy records without branch tags.
 * - Specific branch: matches `filialId === activeFilial.id`, OR matching branch name/sigla
 *   on `filialNome` / `filialInclusao` / `filialColeta`.
 */
export function matchesActiveFilial(
  record: {
    filialId?: string;
    filialNome?: string;
    filialInclusao?: string;
    filialColeta?: string;
  },
  activeFilial: FilialOption | null,
): boolean {
  if (!activeFilial || activeFilial.isTodas) return true;

  const recId = (record.filialId || '').trim();
  if (recId) {
    return recId === activeFilial.id;
  }

  const labels = [record.filialNome, record.filialInclusao, record.filialColeta]
    .map((v) => (v || '').trim().toLowerCase())
    .filter(Boolean);

  if (labels.length === 0) {
    // Legacy records created before multi-branch tagging belong to Matriz
    return Boolean(activeFilial.isMatriz);
  }

  const targetName = activeFilial.nome.trim().toLowerCase();
  const targetSigla = (activeFilial.sigla || '').trim().toLowerCase();

  const matchesThis = labels.some((l) => {
    if (l === targetName) return true;
    if (targetSigla && (l === targetSigla || l.endsWith(`- ${targetSigla}`) || l.includes(`(${targetSigla})`))) {
      return true;
    }
    return false;
  });

  if (matchesThis) return true;

  // If this is Matriz and the label explicitly says "matriz", count as match
  if (activeFilial.isMatriz && labels.some((l) => l.includes('matriz'))) {
    return true;
  }

  return false;
}

/**
 * Resolves the `{ filialId, filialNome }` pair to persist when creating a new record.
 * Falls back to Matriz when "Todas as Filiais" is active.
 */
export function resolveFilialFields(
  activeFilial: FilialOption | null,
  allFiliais: FilialOption[],
  explicitName?: string,
): { filialId: string; filialNome: string } {
  const cleaned = (explicitName || '').trim();
  if (cleaned) {
    const lower = cleaned.toLowerCase();
    const matched = allFiliais.find(
      (f) =>
        !f.isTodas &&
        (f.nome.toLowerCase() === lower ||
          (f.sigla && `${f.nome} - ${f.sigla}`.toLowerCase() === lower) ||
          (f.sigla && f.sigla.toLowerCase() === lower)),
    );
    if (matched) {
      return { filialId: matched.id, filialNome: matched.nome };
    }
    return {
      filialId:
        activeFilial && !activeFilial.isTodas
          ? activeFilial.id
          : MATRIZ_FILIAL_ID,
      filialNome: cleaned,
    };
  }

  if (activeFilial && !activeFilial.isTodas) {
    return { filialId: activeFilial.id, filialNome: activeFilial.nome };
  }

  const matriz = allFiliais.find((f) => f.isMatriz);
  return {
    filialId: MATRIZ_FILIAL_ID,
    filialNome: matriz?.nome || 'Matriz',
  };
}

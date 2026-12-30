import { formatCpfOrCnpj } from './tmsUtils';

export interface ParsedNfeXml {
  fileName: string;
  chaveOuNumero: string;
  numeroCurto: string;
  remetente: string;
  remetenteDoc: string;
  remetenteEndereco: string;
  origem: string;
  origemUf: string;
  destinatario: string;
  destinatarioDoc: string;
  destinatarioEndereco: string;
  destino: string;
  destinoUf: string;
  valorNota: number;
  volumes: number;
  pesoKg: number;
  error?: string;
}

export function parseNfeXmlText(text: string, fileName: string): ParsedNfeXml {
  if (
    text.length > 2_000_000 ||
    /<!\s*(DOCTYPE|ENTITY)\b/i.test(text)
  ) {
    return {
      fileName,
      chaveOuNumero: '',
      numeroCurto: '',
      remetente: '',
      remetenteDoc: '',
      remetenteEndereco: '',
      origem: '',
      origemUf: '',
      destinatario: '',
      destinatarioDoc: '',
      destinatarioEndereco: '',
      destino: '',
      destinoUf: '',
      valorNota: 0,
      volumes: 1,
      pesoKg: 0,
      error: 'XML excedeu o limite seguro ou contém declarações não permitidas.',
    };
  }
  const xml = new DOMParser().parseFromString(text, 'text/xml');
  const parseErr = xml.getElementsByTagName('parsererror')[0];
  if (parseErr) {
    return {
      fileName,
      chaveOuNumero: '',
      numeroCurto: '',
      remetente: '',
      remetenteDoc: '',
      remetenteEndereco: '',
      origem: '',
      origemUf: '',
      destinatario: '',
      destinatarioDoc: '',
      destinatarioEndereco: '',
      destino: '',
      destinoUf: '',
      valorNota: 0,
      volumes: 1,
      pesoKg: 0,
      error: 'XML inválido ou corrompido.',
    };
  }

  const getText = (parent: Element | Document, tag: string): string =>
    parent.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';

  const chNFe = getText(xml, 'chNFe');
  const nNF = getText(xml, 'nNF');
  const emit = xml.getElementsByTagName('emit')[0];
  const dest = xml.getElementsByTagName('dest')[0];
  const icmsTot = xml.getElementsByTagName('ICMSTot')[0];
  const vol = xml.getElementsByTagName('vol')[0];

  let remetente = '';
  let remetenteDoc = '';
  let remetenteEndereco = '';
  let origem = '';
  let origemUf = '';
  if (emit) {
    remetente = getText(emit, 'xNome').slice(0, 140);
    const cnpjEmit = getText(emit, 'CNPJ') || getText(emit, 'CPF');
    if (cnpjEmit) remetenteDoc = formatCpfOrCnpj(cnpjEmit);
    const xLgr = getText(emit, 'xLgr');
    const nro = getText(emit, 'nro');
    const xBairro = getText(emit, 'xBairro');
    remetenteEndereco = [[xLgr, nro].filter(Boolean).join(', '), xBairro]
      .filter(Boolean)
      .join(' - ')
      .slice(0, 200);
    const munEmit = getText(emit, 'xMun');
    origemUf = getText(emit, 'UF').toUpperCase().slice(0, 2);
    if (munEmit && origemUf) origem = `${munEmit} / ${origemUf}`.slice(0, 90);
  }

  let destinatario = '';
  let destinatarioDoc = '';
  let destinatarioEndereco = '';
  let destino = '';
  let destinoUf = '';
  if (dest) {
    destinatario = getText(dest, 'xNome').slice(0, 140);
    const cnpjDest = getText(dest, 'CNPJ') || getText(dest, 'CPF');
    if (cnpjDest) destinatarioDoc = formatCpfOrCnpj(cnpjDest);
    const xLgr = getText(dest, 'xLgr');
    const nro = getText(dest, 'nro');
    const xBairro = getText(dest, 'xBairro');
    destinatarioEndereco = [[xLgr, nro].filter(Boolean).join(', '), xBairro]
      .filter(Boolean)
      .join(' - ')
      .slice(0, 200);
    const munDest = getText(dest, 'xMun');
    destinoUf = getText(dest, 'UF').toUpperCase().slice(0, 2);
    if (munDest && destinoUf) destino = `${munDest} / ${destinoUf}`.slice(0, 90);
  }

  const valorNota = icmsTot ? Math.max(0, Number(getText(icmsTot, 'vNF').replace(',', '.')) || 0) : 0;
  const volumes = vol ? Math.max(1, Math.round(Number(getText(vol, 'qVol').replace(',', '.')) || 1)) : 1;
  const pesoKg = vol ? Math.max(0, Number(getText(vol, 'pesoB').replace(',', '.')) || 0) : 0;

  const chaveOuNumero = (chNFe || nNF || '').slice(0, 44);
  const numeroCurto = nNF || (chNFe.length === 44 ? String(Number(chNFe.slice(25, 34))) : chaveOuNumero);

  return {
    fileName,
    chaveOuNumero,
    numeroCurto,
    remetente,
    remetenteDoc,
    remetenteEndereco,
    origem,
    origemUf,
    destinatario,
    destinatarioDoc,
    destinatarioEndereco,
    destino,
    destinoUf,
    valorNota,
    volumes,
    pesoKg,
    error: !chaveOuNumero && !remetente && !destinatario ? 'Não parece ser uma NF-e válida.' : undefined,
  };
}

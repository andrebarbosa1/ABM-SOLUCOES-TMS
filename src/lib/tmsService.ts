import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  addDaysISO,
  clampNum,
  clampStr,
  generateDocId,
  generateSeqCode,
  mapJanelaColetaToHorario,
  todayISO,
} from './tmsUtils';
import {
  Abastecimento,
  CadastroGeral,
  Client,
  Coleta,
  ConferenciaVolume,
  Cotacao,
  CotacaoApprovalChannel,
  CrmTratativaCanal,
  CrmUsuario,
  Driver,
  FinanceiroEntry,
  IntegracaoConector,
  IntegracaoLog,
  IntegracaoLogStatus,
  IntegracaoLogTipo,
  IntegracaoWebhook,
  Manifesto,
  Manutencao,
  Minuta,
  MinutaEvento,
  Ocorrencia,
  OcorrenciaEtapaCrm,
  OcorrenciaTratativa,
  TabelaFrete,
  TmsDataState,
  Vehicle,
  Workspace,
} from './types';

function mapDocs<T>(snapshot: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }): T[] {
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

async function listOwned<T>(colName: string, uid: string, maxItems = 100): Promise<T[]> {
  try {
    const q = query(
      collection(db, colName),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return mapDocs<T>(snap);
  } catch {
    try {
      const qFallback = query(
        collection(db, colName),
        where('ownerId', '==', uid),
        limit(maxItems),
      );
      const snap = await getDocs(qFallback);
      return mapDocs<T>(snap);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, colName);
    }
  }
}

export async function ensureWorkspace(uid: string, displayName?: string | null): Promise<Workspace> {
  const path = `workspaces/${uid}`;
  try {
    const ref = doc(db, 'workspaces', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as Workspace;
    }
    const baseName = clampStr(
      displayName ? `Transportadora ${displayName.split(' ')[0]}` : 'Minha Transportadora',
      120,
    );
    const payload = {
      ownerId: uid,
      companyName: baseName,
      cnpj: '',
      rntrc: '',
      city: 'São Paulo',
      state: 'SP',
      ie: '',
      telefone: '',
      seguradoraPadrao: '',
      apolicePadrao: '',
      proximoMinuta: 1001,
      proximoColeta: 1001,
      proximoManifesto: 1001,
      proximoFatura: 1001,
      seeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      id: uid,
      ownerId: uid,
      companyName: baseName,
      cnpj: '',
      rntrc: '',
      city: 'São Paulo',
      state: 'SP',
      ie: '',
      telefone: '',
      seguradoraPadrao: '',
      apolicePadrao: '',
      proximoMinuta: 1001,
      proximoColeta: 1001,
      proximoManifesto: 1001,
      proximoFatura: 1001,
      seeded: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function loadAllTmsData(uid: string, displayName?: string | null): Promise<TmsDataState> {
  const [
    workspace,
    clients,
    vehicles,
    drivers,
    abastecimentos,
    manutencoes,
    tabelas,
    cotacoes,
    coletas,
    minutas,
    manifestos,
    ocorrencias,
    financeiro,
    crmUsuarios,
    cadastrosGerais,
    integracoesConectores,
    integracoesWebhooks,
    integracoesLogs,
    conferenciasVolumes,
  ] = await Promise.all([
    ensureWorkspace(uid, displayName),
    listOwned<Client>('clients', uid),
    listOwned<Vehicle>('vehicles', uid),
    listOwned<Driver>('drivers', uid),
    listOwned<Abastecimento>('abastecimentos', uid),
    listOwned<Manutencao>('manutencoes', uid),
    listOwned<TabelaFrete>('tabelas', uid),
    listOwned<Cotacao>('cotacoes', uid),
    listOwned<Coleta>('coletas', uid),
    listOwned<Minuta>('minutas', uid),
    listOwned<Manifesto>('manifestos', uid),
    listOwned<Ocorrencia>('ocorrencias', uid),
    listOwned<FinanceiroEntry>('financeiro', uid),
    listOwned<CrmUsuario>('crm_usuarios', uid),
    listOwned<CadastroGeral>('cadastros_gerais', uid, 250).catch(() => [] as CadastroGeral[]),
    listOwned<IntegracaoConector>('integracoes_conectores', uid, 50).catch(() => [] as IntegracaoConector[]),
    listOwned<IntegracaoWebhook>('integracoes_webhooks', uid, 100).catch(() => [] as IntegracaoWebhook[]),
    listOwned<IntegracaoLog>('integracoes_logs', uid, 120).catch(() => [] as IntegracaoLog[]),
    listOwned<ConferenciaVolume>('conferencias_volumes', uid, 250).catch(() => [] as ConferenciaVolume[]),
  ]);

  return {
    workspace,
    clients,
    vehicles,
    drivers,
    abastecimentos,
    manutencoes,
    tabelas,
    cotacoes,
    coletas,
    minutas,
    manifestos,
    ocorrencias,
    financeiro,
    crmUsuarios,
    cadastrosGerais,
    integracoesConectores,
    integracoesWebhooks,
    integracoesLogs,
    conferenciasVolumes,
  };
}

export async function createRecord<T extends Record<string, unknown>>(
  colName: string,
  docId: string,
  uid: string,
  data: T,
): Promise<void> {
  const path = `${colName}/${docId}`;
  try {
    await setDoc(doc(db, colName, docId), {
      ...data,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecord(
  colName: string,
  docId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const path = `${colName}/${docId}`;
  try {
    await updateDoc(doc(db, colName, docId), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecord(colName: string, docId: string): Promise<void> {
  const path = `${colName}/${docId}`;
  try {
    await deleteDoc(doc(db, colName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function bumpWorkspaceCounter(
  uid: string,
  field: 'proximoMinuta' | 'proximoColeta' | 'proximoManifesto' | 'proximoFatura',
  nextValue: number,
): Promise<void> {
  await updateRecord('workspaces', uid, { [field]: Math.max(1, Math.round(nextValue)) });
}

export async function createMinutaWithEvent(
  uid: string,
  minutaData: Omit<Minuta, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  initialEvent: { codigo: string; titulo: string; local: string; detalhe: string },
): Promise<string> {
  const minutaId = generateDocId('MIN');
  const eventId = generateDocId('EV');
  const path = `minutas/${minutaId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'minutas', minutaId), {
      ownerId: uid,
      numero: clampStr(minutaData.numero, 24),
      modal: minutaData.modal,
      tipoFrete: minutaData.tipoFrete,
      companhiaAerea: clampStr(minutaData.companhiaAerea, 40),
      awb: clampStr(minutaData.awb, 30),
      numeroNfe: clampStr(minutaData.numeroNfe, 44),
      coletaId: clampStr(minutaData.coletaId, 128),
      coletaNumero: clampStr(minutaData.coletaNumero, 24),
      remetente: clampStr(minutaData.remetente, 140),
      remetenteDoc: clampStr(minutaData.remetenteDoc, 20),
      remetenteEndereco: clampStr(minutaData.remetenteEndereco, 200),
      destinatario: clampStr(minutaData.destinatario, 140),
      destinatarioDoc: clampStr(minutaData.destinatarioDoc, 20),
      destinatarioEndereco: clampStr(minutaData.destinatarioEndereco, 200),
      origem: clampStr(minutaData.origem, 90),
      destino: clampStr(minutaData.destino, 90),
      volumes: clampNum(minutaData.volumes, 100000),
      pesoKg: clampNum(minutaData.pesoKg, 500000),
      cubagemM3: clampNum(minutaData.cubagemM3, 1000),
      pesoTaxado: clampNum(minutaData.pesoTaxado, 500000),
      valorNota: clampNum(minutaData.valorNota, 100000000),
      fretePeso: clampNum(minutaData.fretePeso ?? 0, 10000000),
      adValorem: clampNum(minutaData.adValorem ?? 0, 10000000),
      gris: clampNum(minutaData.gris ?? 0, 10000000),
      pedagio: clampNum(minutaData.pedagio ?? 0, 1000000),
      valorFrete: clampNum(minutaData.valorFrete, 10000000),
      previsaoEntrega: clampStr(minutaData.previsaoEntrega, 20),
      status: minutaData.status,
      observacoes: clampStr(minutaData.observacoes, 500),
      filialId: clampStr(minutaData.filialId, 128),
      filialNome: clampStr(minutaData.filialNome, 140),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'minutas', minutaId, 'eventos', eventId), {
      ownerId: uid,
      codigo: clampStr(initialEvent.codigo, 16),
      titulo: clampStr(initialEvent.titulo, 120),
      local: clampStr(initialEvent.local, 90),
      detalhe: clampStr(initialEvent.detalhe, 300),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return minutaId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listMinutaEventos(uid: string, minutaId: string): Promise<MinutaEvento[]> {
  const path = `minutas/${minutaId}/eventos`;
  try {
    const q = query(
      collection(db, 'minutas', minutaId, 'eventos'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return mapDocs<MinutaEvento>(snap);
  } catch {
    try {
      const qFallback = query(
        collection(db, 'minutas', minutaId, 'eventos'),
        where('ownerId', '==', uid),
        limit(50),
      );
      const snap = await getDocs(qFallback);
      return mapDocs<MinutaEvento>(snap);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function listOcorrenciaTratativas(
  uid: string,
  ocorrenciaId: string,
): Promise<OcorrenciaTratativa[]> {
  const path = `ocorrencias/${ocorrenciaId}/tratativas`;
  try {
    const q = query(
      collection(db, 'ocorrencias', ocorrenciaId, 'tratativas'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return mapDocs<OcorrenciaTratativa>(snap);
  } catch {
    try {
      const qFallback = query(
        collection(db, 'ocorrencias', ocorrenciaId, 'tratativas'),
        where('ownerId', '==', uid),
        limit(60),
      );
      const snap = await getDocs(qFallback);
      return mapDocs<OcorrenciaTratativa>(snap);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function addOcorrenciaTratativa(
  uid: string,
  ocorrenciaId: string,
  payload: {
    autorNome: string;
    canal: CrmTratativaCanal;
    mensagem: string;
    etapaDestino?: OcorrenciaEtapaCrm;
  },
  ocorrenciaPatch?: Record<string, unknown>,
): Promise<void> {
  const tratativaId = generateDocId('TR');
  const path = `ocorrencias/${ocorrenciaId}/tratativas/${tratativaId}`;
  try {
    const batch = writeBatch(db);
    if (ocorrenciaPatch && Object.keys(ocorrenciaPatch).length > 0) {
      batch.update(doc(db, 'ocorrencias', ocorrenciaId), {
        ...ocorrenciaPatch,
        updatedAt: serverTimestamp(),
      });
    }
    const tratativaData: Record<string, unknown> = {
      ownerId: uid,
      autorNome: clampStr(payload.autorNome, 120) || 'Operador CRM',
      canal: payload.canal,
      mensagem: clampStr(payload.mensagem, 600),
      createdAt: serverTimestamp(),
    };
    if (payload.etapaDestino) {
      tratativaData.etapaDestino = payload.etapaDestino;
    }
    batch.set(doc(db, 'ocorrencias', ocorrenciaId, 'tratativas', tratativaId), tratativaData);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function estornarOcorrencia(params: {
  uid: string;
  ocorrencia: Ocorrencia;
  minuta?: Minuta | null;
  motivoEstorno: string;
  autorNome: string;
  novoStatusMinuta: Minuta['status'] | null;
  hasOtherActiveOcorrencias: boolean;
  reabrirComCorrecao?: {
    codigo: string;
    motivo: string;
    descricao: string;
  } | null;
}): Promise<{ newOccId?: string }> {
  const {
    uid,
    ocorrencia,
    minuta,
    motivoEstorno,
    autorNome,
    novoStatusMinuta,
    hasOtherActiveOcorrencias,
    reabrirComCorrecao,
  } = params;

  const safeAutor = clampStr(autorNome || 'Equipe Autorizada', 100) || 'Equipe Autorizada';
  const safeMotivo = clampStr(motivoEstorno || 'Ocorrência lançada incorretamente.', 300) || 'Ocorrência lançada incorretamente.';
  const nowIso = new Date().toISOString();
  const resolucaoMsg = clampStr(`ESTORNO: ${safeMotivo} (por ${safeAutor})`, 500);

  await updateRecord('ocorrencias', ocorrencia.id, {
    status: 'estornada',
    etapaCrm: 'resolvida',
    resolucao: resolucaoMsg,
    estornadaMotivo: safeMotivo,
    estornadaPor: safeAutor,
    estornadaEm: nowIso,
  });

  // Registro best-effort na timeline do CRM
  try {
    const trId = generateDocId('TR');
    await setDoc(doc(db, 'ocorrencias', ocorrencia.id, 'tratativas', trId), {
      ownerId: uid,
      autorNome: safeAutor,
      canal: 'sistema',
      mensagem: clampStr(
        `Ocorrência ${ocorrencia.codigo} (${ocorrencia.motivo}) ESTORNADA por ${safeAutor}. Motivo: ${safeMotivo}`,
        600,
      ),
      etapaDestino: 'resolvida',
      createdAt: serverTimestamp(),
    });
  } catch (trErr) {
    console.warn('Não foi possível gravar tratativa de estorno:', trErr);
  }

  let newOccId: string | undefined;

  if (reabrirComCorrecao && minuta) {
    newOccId = generateDocId('OC');
    const safeDesc = clampStr(reabrirComCorrecao.descricao || reabrirComCorrecao.motivo, 500);
    await createRecord('ocorrencias', newOccId, uid, {
      minutaId: minuta.id,
      minutaNumero: minuta.numero,
      codigo: clampStr(reabrirComCorrecao.codigo, 10),
      motivo: clampStr(reabrirComCorrecao.motivo, 120),
      descricao: safeDesc.length >= 2 ? safeDesc : reabrirComCorrecao.motivo,
      responsavel: safeAutor,
      resolucao: '',
      status: 'aberta',
      etapaCrm: 'nova',
      prioridade: ocorrencia.prioridade || 'media',
      clienteNome: clampStr(minuta.destinatario || ocorrencia.clienteNome || '', 140),
      origem: 'interno',
    });

    const targetStatus: Minuta['status'] | null =
      minuta.status === 'cancelada'
        ? null
        : reabrirComCorrecao.codigo === '01'
          ? 'entregue'
          : 'ocorrencia';

    await addMinutaEventAndStatus(uid, minuta.id, targetStatus, {
      codigo: 'EST',
      titulo: `Estorno (${ocorrencia.codigo}) e nova ocorrência (${reabrirComCorrecao.codigo})`,
      local: minuta.destino || '',
      detalhe: clampStr(`Estorno por ${safeAutor}: ${safeMotivo} | Nova: ${reabrirComCorrecao.motivo}`, 300),
    });
    return { newOccId };
  }

  if (minuta && minuta.status !== 'cancelada') {
    const nextStatus = hasOtherActiveOcorrencias ? null : novoStatusMinuta;
    await addMinutaEventAndStatus(uid, minuta.id, nextStatus, {
      codigo: 'EST',
      titulo: `Estorno de ocorrência (${ocorrencia.codigo})`,
      local: minuta.destino || '',
      detalhe: clampStr(
        `Por ${safeAutor}: ${safeMotivo}${nextStatus ? ` · Status do documento retornado para ${nextStatus}` : ''}`,
        300,
      ),
    });
  }

  return {};
}

export async function corrigirOcorrencia(params: {
  uid: string;
  ocorrencia: Ocorrencia;
  minuta?: Minuta | null;
  codigo: string;
  motivo: string;
  descricao: string;
  responsavel?: string;
  autorNome: string;
}): Promise<void> {
  const { uid, ocorrencia, minuta, codigo, motivo, descricao, responsavel, autorNome } = params;
  const safeAutor = clampStr(autorNome || 'Equipe Autorizada', 100) || 'Equipe Autorizada';
  const safeDesc = clampStr(descricao || motivo, 500);
  const patch: Record<string, unknown> = {
    codigo: clampStr(codigo, 10),
    motivo: clampStr(motivo, 120),
    descricao: safeDesc.length >= 2 ? safeDesc : clampStr(motivo, 120),
  };
  if (responsavel !== undefined) {
    patch.responsavel = clampStr(responsavel, 100);
  }
  await updateRecord('ocorrencias', ocorrencia.id, patch);

  try {
    const trId = generateDocId('TR');
    await setDoc(doc(db, 'ocorrencias', ocorrencia.id, 'tratativas', trId), {
      ownerId: uid,
      autorNome: safeAutor,
      canal: 'sistema',
      mensagem: clampStr(
        `Ocorrência corrigida por ${safeAutor}: de ${ocorrencia.codigo} (${ocorrencia.motivo}) para ${codigo} (${motivo}).`,
        600,
      ),
      createdAt: serverTimestamp(),
    });
  } catch (trErr) {
    console.warn('Não foi possível gravar tratativa de correção:', trErr);
  }

  if (minuta && minuta.status !== 'cancelada') {
    const nextStatus: Minuta['status'] | null =
      codigo === '01' && minuta.status === 'ocorrencia' ? 'entregue' : null;
    await addMinutaEventAndStatus(uid, minuta.id, nextStatus, {
      codigo: 'COR',
      titulo: `Correção de ocorrência (${ocorrencia.codigo} → ${codigo})`,
      local: minuta.destino || '',
      detalhe: clampStr(`Por ${safeAutor}: ${motivo} — ${safeDesc}`, 300),
    });
  }
}

export async function addMinutaEventAndStatus(
  uid: string,
  minutaId: string,
  nextStatus: Minuta['status'] | null,
  event: { codigo: string; titulo: string; local: string; detalhe: string },
  pod?: {
    recebedorNome?: string;
    recebedorDoc?: string;
    dataEntrega?: string;
    comprovanteNome?: string;
  },
): Promise<void> {
  const eventId = generateDocId('EV');
  const minutaPath = `minutas/${minutaId}`;
  const eventPath = `minutas/${minutaId}/eventos/${eventId}`;

  if (nextStatus) {
    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (pod && nextStatus === 'entregue') {
      const nome = clampStr(pod.recebedorNome, 120);
      const docNum = clampStr(pod.recebedorDoc, 30);
      const dataEnt = clampStr(pod.dataEntrega, 30);
      const comp = clampStr(pod.comprovanteNome, 120);
      if (nome) updatePayload.recebedorNome = nome;
      if (docNum) updatePayload.recebedorDoc = docNum;
      if (dataEnt) updatePayload.dataEntrega = dataEnt;
      if (comp) updatePayload.comprovanteNome = comp;
    }
    try {
      await updateDoc(doc(db, 'minutas', minutaId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, minutaPath);
    }
  }

  const safeCodigo = clampStr(event.codigo, 16) || '01';
  const safeTitulo = clampStr(event.titulo, 120);
  try {
    await setDoc(doc(db, 'minutas', minutaId, 'eventos', eventId), {
      ownerId: uid,
      codigo: safeCodigo,
      titulo: safeTitulo.length >= 2 ? safeTitulo : 'Atualização de status',
      local: clampStr(event.local, 90),
      detalhe: clampStr(event.detalhe, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, eventPath);
  }
}

export async function createColetaFromCotacao(params: {
  uid: string;
  cotacao: Cotacao;
  nextColetaSeq: number;
  canal: CotacaoApprovalChannel;
  dataColeta?: string;
  janelaColeta?: string;
  enderecoColeta?: string;
  solicitanteDoc?: string;
  volumes?: number;
  chaveNfe?: string;
}): Promise<{ coletaId: string; coletaNumero: string }> {
  const { uid, cotacao, canal } = params;
  const safeSeq = Math.max(1, Math.min(9999998, Math.round(Number(params.nextColetaSeq) || 1001)));
  const coletaId = generateDocId('COL');
  const coletaNumero = generateSeqCode('COL', safeSeq);
  const rawSolicitante = clampStr(cotacao.clienteNome, 140);
  const solicitanteFinal = rawSolicitante.length >= 2 ? rawSolicitante : 'Cliente da Cotação';
  const rawCidadeUf = clampStr(cotacao.origem, 90);
  const cidadeUfFinal = rawCidadeUf.length >= 2 ? rawCidadeUf : 'São Paulo / SP';
  const rawEndereco = clampStr(
    params.enderecoColeta || cotacao.enderecoColeta || `Coleta conforme cotação ${cotacao.numero}`,
    200,
  );
  const enderecoFinal = rawEndereco.length >= 4 ? rawEndereco : 'Endereço a confirmar';
  const rawData = clampStr(params.dataColeta || cotacao.dataColetaPreferida || todayISO(), 20);
  const dataFinal = rawData.length >= 4 ? rawData : todayISO();
  const janelaFinal = clampStr(
    mapJanelaColetaToHorario(params.janelaColeta || cotacao.janelaColeta),
    40,
  );
  const modalFinal: 'rodoviario' | 'aereo' = cotacao.modal === 'aereo' ? 'aereo' : 'rodoviario';
  const canalFinal: CotacaoApprovalChannel =
    canal === 'whatsapp' || canal === 'email' ? canal : 'manual';
  const obsVolMatch = cotacao.observacoes?.match(/Vols?:\s*(\d+)/i);
  const parsedVols = obsVolMatch ? Number(obsVolMatch[1]) : 1;
  const volumesFinal = clampNum(
    params.volumes != null && params.volumes > 0 ? params.volumes : parsedVols || 1,
    100000,
  );
  const obsNfMatch = cotacao.observacoes?.match(/NF:\s*([0-9A-Za-z-]{1,44})/i);
  const chaveNfeFinal = clampStr(params.chaveNfe || (obsNfMatch ? obsNfMatch[1] : ''), 44);
  const canalLabel = canalFinal === 'whatsapp' ? 'WhatsApp' : canalFinal === 'email' ? 'E-mail' : 'Manual';
  const obsBase = [
    `Gerada pela Cotação ${cotacao.numero} (${canalLabel}).`,
    `Destino: ${cotacao.destino}.`,
    cotacao.observacoes ? cotacao.observacoes : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!uid || !cotacao?.id) {
    throw new Error('Sessão ou cotação inválida para gerar pedido de coleta.');
  }

  const coletaPath = `coletas/${coletaId}`;
  const cotacaoPath = `cotacoes/${cotacao.id}`;
  const coletaPayload = {
    ownerId: uid,
    numero: clampStr(coletaNumero, 24),
    solicitante: solicitanteFinal,
    solicitanteDoc: clampStr(params.solicitanteDoc || '', 20),
    contatoCliente: clampStr(cotacao.clienteTelefone || cotacao.clienteEmail || '', 30),
    endereco: enderecoFinal,
    cidadeUf: cidadeUfFinal,
    destino: clampStr(cotacao.destino, 90),
    dataColeta: dataFinal,
    janela: janelaFinal,
    volumes: volumesFinal,
    pesoKg: clampNum(cotacao.pesoKg, 500000),
    cubagemM3: clampNum(cotacao.cubagemM3, 1000),
    valorFrete: clampNum(cotacao.valorFrete, 10000000),
    modal: modalFinal,
    motoristaNome: '',
    veiculoPlaca: '',
    chaveNfe: chaveNfeFinal,
    origemCotacaoId: clampStr(cotacao.id, 128),
    origemCotacaoNumero: clampStr(cotacao.numero || 'COT', 24),
    aprovadoPorCanal: canalFinal,
    status: 'pendente' as const,
    observacoes: clampStr(obsBase, 400),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'coletas', coletaId), coletaPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, coletaPath);
  }

  try {
    await updateDoc(doc(db, 'cotacoes', cotacao.id), {
      status: 'coleta_gerada',
      coletaId,
      coletaNumero,
      aprovadoPorCanal: canalFinal,
      enderecoColeta: enderecoFinal,
      dataColetaPreferida: dataFinal,
      janelaColeta: clampStr(params.janelaColeta || cotacao.janelaColeta || 'Manhã', 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    await deleteDoc(doc(db, 'coletas', coletaId)).catch(() => {});
    handleFirestoreError(err, OperationType.UPDATE, cotacaoPath);
  }

  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      proximoColeta: safeSeq + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (seqErr) {
    console.warn('Não foi possível atualizar contador proximoColeta:', seqErr);
  }

  return { coletaId, coletaNumero };
}

export async function seedDemoWorkspace(uid: string): Promise<void> {
  const path = `workspaces/${uid}`;
  try {
    const batch = writeBatch(db);

    const cli1 = generateDocId('CLI');
    const cli2 = generateDocId('CLI');
    batch.set(doc(db, 'clients', cli1), {
      ownerId: uid,
      razaoSocial: 'Metalúrgica Paulista Ind. e Com. Ltda',
      nomeFantasia: 'MetalPaulista',
      documento: '14.289.510/0001-42',
      tipo: 'remetente',
      cidade: 'Guarulhos',
      uf: 'SP',
      cep: '07220-000',
      endereco: 'Av. Industrial, 1420 - Cumbica',
      telefone: '(11) 3482-9100',
      email: 'logistica@metalpaulista.example',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'clients', cli2), {
      ownerId: uid,
      razaoSocial: 'Distribuidora Sul Automotiva S.A.',
      nomeFantasia: 'SulAuto',
      documento: '08.932.774/0001-19',
      tipo: 'destinatario',
      cidade: 'Curitiba',
      uf: 'PR',
      cep: '81450-100',
      endereco: 'Rod. BR-116, km 108 - CIC',
      telefone: '(41) 3214-4400',
      email: 'recebimento@sulauto.example',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'vehicles', generateDocId('VEI')), {
      ownerId: uid,
      placa: 'BRA2E19',
      modelo: 'Volvo FH 540 6x4',
      tipoVeiculo: 'Carreta',
      vinculo: 'Próprio',
      capacidadeKg: 32000,
      capacidadeM3: 90,
      kmAtual: 148250,
      status: 'em_viagem',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'drivers', generateDocId('MOT')), {
      ownerId: uid,
      nome: 'Carlos Eduardo Mendes',
      cpf: '312.488.902-14',
      cnhCategoria: 'E',
      telefone: '(11) 99214-7710',
      vinculo: 'Próprio',
      status: 'em_viagem',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'tabelas', generateDocId('TAB')), {
      ownerId: uid,
      nome: 'Rodoviário Sudeste - Sul Padrão',
      modal: 'rodoviario',
      ufOrigem: 'SP',
      ufDestino: 'PR',
      valorPorKg: 1.48,
      freteMinimo: 95,
      adValoremPct: 0.3,
      grisPct: 0.2,
      pedagio: 18.5,
      prazoDias: 2,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const min1 = generateDocId('MIN');
    const min2 = generateDocId('MIN');
    batch.set(doc(db, 'minutas', min1), {
      ownerId: uid,
      numero: 'MIN-04821',
      modal: 'rodoviario',
      tipoFrete: 'CIF',
      companhiaAerea: '',
      awb: '',
      numeroNfe: '3526121428951000014255001000048211',
      remetente: 'Metalúrgica Paulista Ind. e Com. Ltda',
      destinatario: 'Distribuidora Sul Automotiva S.A.',
      origem: 'Guarulhos / SP',
      destino: 'Curitiba / PR',
      volumes: 14,
      pesoKg: 420,
      cubagemM3: 1.8,
      pesoTaxado: 540,
      valorNota: 28400,
      fretePeso: 799.2,
      adValorem: 85.2,
      gris: 56.8,
      pedagio: 18.5,
      valorFrete: 959.7,
      previsaoEntrega: addDaysISO(2),
      status: 'em_transito',
      observacoes: 'Carga paletizada com prioridade de descarga matinal.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'minutas', min2), {
      ownerId: uid,
      numero: 'MIN-04822',
      modal: 'aereo',
      tipoFrete: 'FOB',
      companhiaAerea: 'LATAM Cargo',
      awb: '957-48102934',
      numeroNfe: '3526121428951000014255001000048228',
      remetente: 'Metalúrgica Paulista Ind. e Com. Ltda',
      destinatario: 'Norte Eletrônicos Ltda',
      origem: 'Guarulhos / SP',
      destino: 'Manaus / AM',
      volumes: 4,
      pesoKg: 38,
      cubagemM3: 0.28,
      pesoTaxado: 46.68,
      valorNota: 19500,
      fretePeso: 317.42,
      adValorem: 87.75,
      gris: 48.75,
      pedagio: 0,
      valorFrete: 453.92,
      previsaoEntrega: addDaysISO(1),
      status: 'emitida',
      observacoes: 'Despacho expresso aeroporto GRU -> MAO.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'manifestos', generateDocId('MDF')), {
      ownerId: uid,
      numero: 'MDF-02041',
      origem: 'Guarulhos / SP',
      destino: 'Curitiba / PR',
      veiculoPlaca: 'BRA2E19',
      motoristaNome: 'Carlos Eduardo Mendes',
      ciot: '8829401122',
      dataSaida: todayISO(),
      freteTerceiro: 0,
      minutaIds: [min1],
      pesoTotalKg: 420,
      volumesTotal: 14,
      valorCargaTotal: 28400,
      status: 'em_viagem',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'coletas', generateDocId('COL')), {
      ownerId: uid,
      numero: 'COL-01092',
      solicitante: 'Metalúrgica Paulista Ind. e Com. Ltda',
      endereco: 'Av. Industrial, 1420 - Cumbica',
      cidadeUf: 'Guarulhos / SP',
      dataColeta: todayISO(),
      janela: '13:00 às 17:00',
      volumes: 8,
      pesoKg: 215,
      motoristaNome: 'Carlos Eduardo Mendes',
      veiculoPlaca: 'BRA2E19',
      status: 'agendada',
      observacoes: 'Solicitar nota fiscal na portaria 2.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'financeiro', generateDocId('FIN')), {
      ownerId: uid,
      numero: 'FAT-03011',
      kind: 'receber',
      categoria: 'Frete Rodoviário',
      parceiro: 'Metalúrgica Paulista Ind. e Com. Ltda',
      descricao: 'Faturamento referente à minuta MIN-04821',
      referencia: 'MIN-04821',
      vencimento: addDaysISO(15),
      valor: 959.7,
      status: 'aberto',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'workspaces', uid), {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function estornarViagem(params: {
  manifesto: Manifesto;
  destinoStatus: 'aberto' | 'em_viagem';
  vehicles: Vehicle[];
}): Promise<void> {
  const { manifesto, destinoStatus, vehicles } = params;
  if (manifesto.status !== 'encerrado') {
    throw new Error('Somente viagens finalizadas podem ser estornadas para ajustes.');
  }
  const payload =
    destinoStatus === 'aberto'
      ? { status: 'aberto' as const, kmChegada: 0 }
      : { status: 'em_viagem' as const };
  await updateRecord('manifestos', manifesto.id, payload);

  const normPlate = manifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const vehicle = vehicles.find(
    (v) => v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate,
  );
  if (vehicle) {
    await updateRecord('vehicles', vehicle.id, {
      status: destinoStatus === 'em_viagem' ? 'em_viagem' : 'disponivel',
    }).catch(() => {});
  }
}

export async function registerIntegracaoLog(params: {
  uid: string;
  tipo: IntegracaoLogTipo;
  origem: string;
  evento: string;
  referencia?: string;
  status: IntegracaoLogStatus;
  httpStatus?: number;
  tentativas?: number;
  mensagem: string;
  executadoPor?: string;
}): Promise<string> {
  const logId = generateDocId('ILOG');
  const path = `integracoes_logs/${logId}`;
  try {
    const safeMsg = clampStr(params.mensagem, 400) || 'Evento registrado.';
    const payload: Record<string, unknown> = {
      ownerId: params.uid,
      tipo: params.tipo,
      origem: clampStr(params.origem, 80) || 'sistema',
      evento: clampStr(params.evento, 100) || 'evento',
      referencia: clampStr(params.referencia, 120),
      status: params.status,
      tentativas: Math.max(0, Math.min(100, Math.round(params.tentativas ?? 1))),
      mensagem: safeMsg,
      executadoPor: clampStr(params.executadoPor, 120),
      createdAt: serverTimestamp(),
    };
    if (typeof params.httpStatus === 'number' && params.httpStatus >= 0 && params.httpStatus <= 599) {
      payload.httpStatus = Math.round(params.httpStatus);
    }
    await setDoc(doc(db, 'integracoes_logs', logId), payload);
    return logId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}


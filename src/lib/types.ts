import { Timestamp } from 'firebase/firestore';

export type ScreenCode =
  | '000'
  | '001'
  | '126'
  | '127'
  | '129'
  | '130'
  | '131'
  | '140'
  | '210'
  | '220'
  | '230'
  | '350'
  | '382'
  | '400'
  | '410'
  | '437'
  | '438'
  | '439'
  | '450'
  | '510'
  | '610'
  | '620'
  | '630'
  | '700'
  | '710'
  | '800'
  | '900'
  | '910'
  | '920';

export type ModalType = 'rodoviario' | 'aereo';
export type FreteType = 'CIF' | 'FOB';

export type MinutaStatus =
  | 'emitida'
  | 'em_transito'
  | 'saiu_entrega'
  | 'entregue'
  | 'ocorrencia'
  | 'cancelada';

export type ColetaStatus =
  | 'pendente'
  | 'agendada'
  | 'em_rota'
  | 'coletada'
  | 'cancelada';

export type ManifestoStatus = 'aberto' | 'em_viagem' | 'encerrado' | 'cancelado';
export type CotacaoStatus =
  | 'rascunho'
  | 'em_analise'
  | 'enviada'
  | 'aprovada'
  | 'recusada'
  | 'coleta_gerada'
  | 'perdida'
  | 'convertida';
export type CotacaoApprovalChannel = 'whatsapp' | 'email' | 'manual';
export type OcorrenciaStatus = 'aberta' | 'em_tratativa' | 'resolvida' | 'estornada';
export type OcorrenciaEtapaCrm =
  | 'nova'
  | 'em_analise'
  | 'aguardando_cliente'
  | 'aguardando_operacao'
  | 'resolvida';
export type OcorrenciaPrioridade = 'baixa' | 'media' | 'alta' | 'urgente';
export type CrmCanalContato = 'whatsapp' | 'email' | 'telefone' | 'interno' | '';
export type CrmTratativaCanal = 'whatsapp' | 'email' | 'telefone' | 'nota_interna' | 'sistema';
export type CrmUsuarioPerfil = 'comercial' | 'sac' | 'gerente' | 'operacional';
export type FinanceiroStatus = 'aberto' | 'pago' | 'vencido' | 'cancelado';
export type FinanceiroKind = 'receber' | 'pagar';
export type AppUserRole =
  | 'admin'
  | 'ti'
  | 'gerente'
  | 'operacional'
  | 'comercial'
  | 'sac'
  | 'financeiro'
  | 'frota'
  | 'motorista';

export interface AppUser {
  id: string;
  ownerId: string;
  workspaceOwnerId: string;
  authUid: string;
  nome: string;
  username: string;
  email: string;
  cargo: AppUserRole;
  permissoesExtras: ScreenCode[];
  permissoesBloqueadas: ScreenCode[];
  ativo: boolean;
  primeiroNome?: string;
  dataNascimento?: string;
  celular?: string;
  unidadePrincipal?: string;
  grupoNome?: string;
  tiposAcesso?: string;
  ipsPermitidos?: string;
  sessaoExpiraMin?: number;
  validadeSenhaDias?: number;
  vigencia?: string;
  controleHorario?: string;
  trocarSenhaPrimeiroAcesso?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserGroup {
  id: string;
  ownerId: string;
  nome: string;
  descricao?: string;
  cargoBase: AppUserRole;
  horarioInicio?: string;
  horarioFim?: string;
  ativo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClientPortalUser {
  id: string;
  ownerId: string;
  nomeCompleto: string;
  email: string;
  clienteId?: string;
  clienteNome: string;
  login: string;
  validade?: string;
  ativo: boolean;
  visRemetente: boolean;
  visDestinatario: boolean;
  visTomador: boolean;
  visControlador: boolean;
  permAnaliseFaturamento: boolean;
  permGraficoNegocio: boolean;
  permPerformanceEntrega: boolean;
  permVisualizaTabela: boolean;
  permEstoque: boolean;
  permEmitirCotacao: boolean;
  permVisualizaCotacoes: boolean;
  permEmiteColeta: boolean;
  permVisualizaColetasEmitidas: boolean;
  permVisualizaObsMinuta: boolean;
  permVisualizaAnexos: boolean;
  permDownloadXmlCte: boolean;
  permImprimirDacte: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Workspace {
  id: string;
  ownerId: string;
  companyName: string;
  nomeSistema?: string;
  logoUrl?: string;
  corPrimaria?: string;
  cnpj?: string;
  rntrc?: string;
  city?: string;
  state?: string;
  ie?: string;
  telefone?: string;
  seguradoraPadrao?: string;
  apolicePadrao?: string;
  proximoMinuta?: number;
  proximoColeta?: number;
  proximoManifesto?: number;
  proximoFatura?: number;
  seeded: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Client {
  id: string;
  ownerId: string;
  razaoSocial: string;
  nomeFantasia?: string;
  documento: string;
  tipo: 'remetente' | 'destinatario' | 'pagador' | 'agente';
  cidade: string;
  uf: string;
  cep?: string;
  endereco?: string;
  bairro?: string;
  ie?: string;
  contatoNome?: string;
  telefone?: string;
  whatsapp?: string;
  email?: string;
  condicaoPagamento?: string;
  limiteCredito?: number;
  vendedor?: string;
  status?: 'ativo' | 'inativo';
  observacoes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  placa: string;
  modelo: string;
  tipoVeiculo: 'VUC' | 'Toco' | 'Truck' | 'Carreta' | 'Utilitário';
  vinculo: 'Próprio' | 'Agregado' | 'Terceiro';
  capacidadeKg: number;
  capacidadeM3: number;
  kmAtual: number;
  status: 'disponivel' | 'em_viagem' | 'manutencao' | 'inativo';
  codigo?: string;
  marca?: string;
  cor?: string;
  unidade?: string;
  tipoCarroceria?: string;
  tipoRodado?: string;
  uf?: string;
  rastreador?: boolean;
  itensAdicionais?: string;
  proprietario?: string;
  proprietarioDoc?: string;
  rntrc?: string;
  renavam?: string;
  anoFabricacao?: string;
  anoModelo?: string;
  chassi?: string;
  eixos?: number;
  taraKg?: number;
  rastreadorOperadora?: string;
  rastreadorId?: string;
  vencimentoLicenciamento?: string;
  vencimentoSeguro?: string;
  observacoes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Driver {
  id: string;
  ownerId: string;
  nome: string;
  cpf: string;
  cnhCategoria: 'B' | 'C' | 'D' | 'E';
  telefone?: string;
  vinculo: 'Próprio' | 'Agregado' | 'Terceiro';
  status: 'ativo' | 'em_viagem' | 'inativo';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Abastecimento {
  id: string;
  ownerId: string;
  veiculoPlaca: string;
  data: string;
  combustivel: 'Diesel S10' | 'Diesel S500' | 'Arla 32' | 'Gasolina' | 'Etanol';
  litros: number;
  valorTotal: number;
  kmOdometro: number;
  posto?: string;
  observacoes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Manutencao {
  id: string;
  ownerId: string;
  veiculoPlaca: string;
  data: string;
  tipo: 'Preventiva' | 'Corretiva' | 'Pneus' | 'Pedágio' | 'Seguro' | 'Licenciamento';
  fornecedor?: string;
  descricao: string;
  kmOdometro?: number;
  valorTotal: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TabelaFrete {
  id: string;
  ownerId: string;
  nome: string;
  modal: ModalType;
  ufOrigem: string;
  ufDestino: string;
  valorPorKg: number;
  freteMinimo: number;
  adValoremPct: number;
  grisPct: number;
  pedagio: number;
  prazoDias: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Cotacao {
  id: string;
  ownerId: string;
  numero: string;
  clienteId?: string;
  clienteNome: string;
  clienteTelefone?: string;
  clienteEmail?: string;
  enderecoColeta?: string;
  dataColetaPreferida?: string;
  janelaColeta?: string;
  modal: ModalType;
  origem: string;
  destino: string;
  pesoKg: number;
  cubagemM3: number;
  pesoTaxado: number;
  valorNota: number;
  valorFrete: number;
  prazoDias: number;
  status: CotacaoStatus;
  tokenAprovacao?: string;
  coletaId?: string;
  coletaNumero?: string;
  aprovadoPorCanal?: CotacaoApprovalChannel | '';
  observacoes?: string;
  filialId?: string;
  filialNome?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Coleta {
  id: string;
  ownerId: string;
  numero: string;
  solicitante: string;
  solicitanteDoc?: string;
  contatoCliente?: string;
  endereco: string;
  cidadeUf: string;
  destinatario?: string;
  destinatarioDoc?: string;
  destinatarioEndereco?: string;
  destino?: string;
  dataColeta: string;
  janela?: string;
  volumes: number;
  pesoKg: number;
  cubagemM3?: number;
  valorFrete?: number;
  modal?: ModalType | '';
  motoristaNome?: string;
  veiculoPlaca?: string;
  chaveNfe?: string;
  origemCotacaoId?: string;
  origemCotacaoNumero?: string;
  aprovadoPorCanal?: CotacaoApprovalChannel | '';
  status: ColetaStatus;
  observacoes?: string;
  filialInclusao?: string;
  filialColeta?: string;
  filialId?: string;
  filialNome?: string;
  numeroAct?: string;
  serieAct?: string;
  servico?: string;
  ddd?: string;
  contatoNome?: string;
  contatoComplemento?: string;
  contatoEmail?: string;
  contatoLocalColeta?: string;
  pedidoRef?: string;
  dataConclusao?: string;
  dataSolicitacao?: string;
  coletarAte?: string;
  previsaoEntrega?: string;
  tomadorServico?: string;
  negociacao?: string;
  operacao?: string;
  tipoVeiculo?: string;
  subtipoVeiculo?: string;
  redespachador?: boolean;
  redespachadorNome?: string;
  cartaCorrecao?: boolean;
  concluidoRadio?: boolean;
  cargaPaletizada?: boolean;
  fobDirigido?: boolean;
  utilizadoCalendario?: boolean;
  clienteEpp?: boolean;
  participanteTipo?: string;
  participanteNome?: string;
  participanteEndereco?: string;
  rota?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Minuta {
  id: string;
  ownerId: string;
  numero: string;
  modal: ModalType;
  tipoFrete: FreteType;
  companhiaAerea?: string;
  awb?: string;
  numeroNfe: string;
  coletaId?: string;
  coletaNumero?: string;
  remetente: string;
  remetenteDoc?: string;
  remetenteEndereco?: string;
  destinatario: string;
  destinatarioDoc?: string;
  destinatarioEndereco?: string;
  origem: string;
  destino: string;
  volumes: number;
  pesoKg: number;
  cubagemM3: number;
  pesoTaxado: number;
  valorNota: number;
  fretePeso?: number;
  adValorem?: number;
  gris?: number;
  pedagio?: number;
  valorFrete: number;
  previsaoEntrega: string;
  status: MinutaStatus;
  observacoes?: string;
  recebedorNome?: string;
  recebedorDoc?: string;
  dataEntrega?: string;
  comprovanteNome?: string;
  filialId?: string;
  filialNome?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MinutaEvento {
  id: string;
  ownerId: string;
  codigo: string;
  titulo: string;
  local?: string;
  detalhe?: string;
  createdAt?: Timestamp;
}

export interface Manifesto {
  id: string;
  ownerId: string;
  numero: string;
  origem: string;
  destino: string;
  veiculoPlaca: string;
  motoristaNome: string;
  ciot?: string;
  dataSaida: string;
  previsaoChegada?: string;
  ufDescarga?: string;
  kmSaida?: number;
  kmChegada?: number;
  freteTerceiro?: number;
  minutaIds: string[];
  pesoTotalKg: number;
  volumesTotal: number;
  valorCargaTotal: number;
  status: ManifestoStatus;
  motoristaCiente?: boolean;
  motoristaCienteEm?: string;
  filialId?: string;
  filialNome?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Ocorrencia {
  id: string;
  ownerId: string;
  minutaId: string;
  minutaNumero: string;
  codigo: string;
  motivo: string;
  descricao: string;
  responsavel?: string;
  resolucao?: string;
  status: OcorrenciaStatus;
  etapaCrm?: OcorrenciaEtapaCrm;
  prioridade?: OcorrenciaPrioridade;
  slaLimite?: string;
  canalContato?: CrmCanalContato;
  clienteNome?: string;
  origem?: 'motorista' | 'interno' | '';
  estornadaMotivo?: string;
  estornadaPor?: string;
  estornadaEm?: string;
  filialId?: string;
  filialNome?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OcorrenciaTratativa {
  id: string;
  ownerId: string;
  autorNome: string;
  canal: CrmTratativaCanal;
  mensagem: string;
  etapaDestino?: OcorrenciaEtapaCrm;
  createdAt?: Timestamp;
}

export interface CrmUsuario {
  id: string;
  ownerId: string;
  nome: string;
  email?: string;
  cargo?: string;
  perfil: CrmUsuarioPerfil;
  podeTratarOcorrencias: boolean;
  ativo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FinanceiroEntry {
  id: string;
  ownerId: string;
  numero: string;
  kind: FinanceiroKind;
  categoria: string;
  parceiro: string;
  descricao?: string;
  referencia?: string;
  vencimento: string;
  valor: number;
  status: FinanceiroStatus;
  filialId?: string;
  filialNome?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MinutaPrefill {
  sourceType: 'coleta' | 'cotacao';
  sourceId: string;
  sourceNumero?: string;
  numeroNfe?: string;
  remetente?: string;
  remetenteDoc?: string;
  remetenteEndereco?: string;
  destinatario?: string;
  destinatarioDoc?: string;
  destinatarioEndereco?: string;
  origem?: string;
  destino?: string;
  modal?: ModalType;
  volumes?: number;
  pesoKg?: number;
  cubagemM3?: number;
  valorNota?: number;
  observacoes?: string;
}

export type CadastroGeralCategoria =
  | 'fornecedor'
  | 'funcionario'
  | 'carreta'
  | 'filial'
  | 'unidade'
  | 'tipo_mercadoria';

export interface CadastroGeral {
  id: string;
  ownerId: string;
  categoria: CadastroGeralCategoria;
  codigo?: string;
  nome: string;
  nomeFantasia?: string;
  documento?: string;
  ie?: string;
  subtipo?: string;
  setor?: string;
  contato?: string;
  telefone?: string;
  email?: string;
  cep?: string;
  endereco?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  referencia?: string;
  dataRef?: string;
  statusLabel?: string;
  valorNum?: number;
  capacidadeKg?: number;
  capacidadeM3?: number;
  eixos?: number;
  flag1?: boolean;
  flag2?: boolean;
  ativo: boolean;
  observacoes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type IntegracaoAmbiente = 'SANDBOX' | 'HOMOLOGATION' | 'PRODUCTION';
export type IntegracaoConectorStatus =
  | 'nao_configurada'
  | 'configurada'
  | 'ativa'
  | 'pausada'
  | 'erro';
export type IntegracaoLogTipo = 'conector' | 'webhook' | 'edi';
export type IntegracaoLogStatus = 'sucesso' | 'erro' | 'pendente';

export interface IntegracaoConector {
  id: string;
  ownerId: string;
  chave: string;
  titulo: string;
  categoria: string;
  provedor: string;
  ambiente: IntegracaoAmbiente;
  endpoint?: string;
  secretRef?: string;
  status: IntegracaoConectorStatus;
  errosCount: number;
  timeoutMs?: number;
  maxRetries?: number;
  ultimoTesteEm?: string;
  observacoes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IntegracaoWebhook {
  id: string;
  ownerId: string;
  nome: string;
  url: string;
  eventos: string[];
  secretHeaderRef?: string;
  ativo: boolean;
  errosCount: number;
  ultimoStatusHttp?: number;
  ultimoDisparoEm?: string;
  observacoes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IntegracaoLog {
  id: string;
  ownerId: string;
  tipo: IntegracaoLogTipo;
  origem: string;
  evento: string;
  referencia?: string;
  status: IntegracaoLogStatus;
  httpStatus?: number;
  tentativas: number;
  mensagem: string;
  executadoPor?: string;
  createdAt?: Timestamp;
}

export type ConferenciaVolumeTipo =
  | 'recebimento'
  | 'despacho'
  | 'carregamento'
  | 'descarga'
  | 'ocorrencia';

export type ConferenciaVolumeOrigem = 'app_conferente' | 'painel_web';

export interface ConferenciaVolume {
  id: string;
  ownerId: string;
  tipo: ConferenciaVolumeTipo;
  origem: ConferenciaVolumeOrigem;
  conferenteNome: string;
  doca: string;
  minutaId?: string;
  minutaNumero: string;
  numeroNfe?: string;
  destinatario?: string;
  destino?: string;
  volumes: number;
  pesoKg?: number;
  codigoLido: string;
  manifestoNumero?: string;
  ocorrenciaCodigo?: string;
  ocorrenciaMotivo?: string;
  observacao?: string;
  dataHora: string;
  createdAt?: Timestamp;
}

export interface TmsDataState {
  workspace: Workspace | null;
  clients: Client[];
  vehicles: Vehicle[];
  drivers: Driver[];
  abastecimentos: Abastecimento[];
  manutencoes: Manutencao[];
  tabelas: TabelaFrete[];
  cotacoes: Cotacao[];
  coletas: Coleta[];
  minutas: Minuta[];
  manifestos: Manifesto[];
  ocorrencias: Ocorrencia[];
  financeiro: FinanceiroEntry[];
  crmUsuarios: CrmUsuario[];
  cadastrosGerais: CadastroGeral[];
  integracoesConectores: IntegracaoConector[];
  integracoesWebhooks: IntegracaoWebhook[];
  integracoesLogs: IntegracaoLog[];
  conferenciasVolumes: ConferenciaVolume[];
}

/**
 * Camada de serviços (arquitetura, A2; plano dos serviços).
 *
 * As regras de negócio de cada área, com a conferência de permissão (A8) e as
 * gravações com autor (A4). As páginas (componentes de servidor) e as ações de
 * servidor chamam estas funções; as telas não importam o banco. Só roda no
 * servidor.
 */
import "server-only"

export { type Contexto, criarContexto } from "./context"
export {
  Conflito,
  EntradaInvalida,
  ErroDoServico,
  type ErroParaATela,
  type ErrosDosCampos,
  NaoEncontrado,
  RegraRecusada,
  SemPermissao,
  type TipoDeErro,
  traduzirErro,
} from "./errors"
export { alteracao, consulta, daSessao, type Definicao, exigir, type Operacao } from "./operation"

// Sessão
export { quemEntrou } from "./session/signed-in-user"

// Administração
export { historico, historicoDoRegistro } from "./administration/history"
export { alterarPapel, definirPermissao, excluirPapel, incluirPapel, listarPapeis } from "./administration/roles"
export {
  alterarUsuario,
  desativarUsuario,
  incluirUsuario,
  listarUsuarios,
  reativarUsuario,
  redefinirSenha,
} from "./administration/users"

// Cadastros
export { excluirBloco, incluirBloco, listarBlocos, renomearBloco } from "./registry/blocks"
export { alterarCurso, desativarCurso, incluirCurso, listarCursos, reativarCurso } from "./registry/courses"
export {
  incluirDisciplinaForaDaSala,
  listarDisciplinasForaDaSala,
  removerDisciplinaForaDaSala,
} from "./registry/out-of-class"
export {
  alterarSala,
  desativarSala,
  detalharSala,
  encerrarIndisponibilidade,
  incluirSala,
  listarSalas,
  marcarIndisponibilidade,
  previaDaIndisponibilidade,
  reativarSala,
} from "./registry/rooms"
export { listarFaixasPadrao, listarTurnos, salvarFaixasPadrao } from "./registry/time-slots"

// Vistoria
export {
  devolverItemAoFormulario,
  incluirItemVistoria,
  listarItensVistoria,
  renomearItemVistoria,
  tirarItemDoFormulario,
} from "./inspection/catalog"
export {
  andamentoDaVistoria,
  concluirVistoria,
  descartarRascunho,
  detalharVistoria,
  formularioDaVistoria,
  salasDaVistoria,
  salvarRascunho,
  vistoriasDaSala,
} from "./inspection/inspections"

// Semestres
export { herdarDoSemestreAnterior, previaDaHeranca } from "./semesters/inheritance"
export { desmarcarDiaSemAula, listarDiasSemAula, marcarDiaSemAula } from "./semesters/school-days"
export {
  alterarSemestre,
  desfazerAnoLetivo,
  excluirSemestre,
  formarAnoLetivo,
  incluirSemestre,
  listarSemestres,
  reabrirSemestre,
  tornarSemestreDeTrabalho,
} from "./semesters/semesters"

// Alocação
export {
  alterarTurma,
  detalharTurma,
  excluirTurma,
  incluirTurma,
  listarTurmas,
  registrarEstimativa,
  turmasDeOrigemPossiveis,
} from "./allocation/classes"
export {
  destinarSala,
  listarDestinacoes,
  listarUsosFixos,
  registrarUsoFixo,
  removerDestinacao,
  removerUsoFixo,
} from "./allocation/fixed-uses"
export { alterarAula, excluirAula, incluirAula, trocarDisciplinaDaAula } from "./allocation/lessons"
export { alterarDisciplina, excluirDisciplina, excluirDisciplinaVazia, incluirDisciplina } from "./allocation/subjects"
export { ajustarSalaDaDisciplina, previaDoAjuste, salasParaAjuste } from "./allocation/adjustments"
export { aulasSemSala, encaixarAula, pendenciasDoSemestre, salasParaEncaixe, soltarAula } from "./allocation/fits"
export {
  alocarSalaDeReferencia,
  previaDaAlocacao,
  previaDaTroca,
  sugestoesDeSala,
  trocarSalaAPartirDe,
} from "./allocation/reference-room"
export { alterarLimiteDaSobra, limiteDaSobra } from "./allocation/settings"

// Horário oficial
export { importarHorarioOficial, previaDaNovaVersao } from "./schedule/official-import"
export { lerHorarioOficial, listarVersoesDoHorario } from "./schedule/official-read"
export { lerPlanilhaDoHorario, planilhaModeloDoHorario } from "./schedule/spreadsheet-import"

// Disponibilidade e reservas
export { agendaDoDia } from "./availability/agenda"
export {
  alterarReserva,
  cancelarReserva,
  cancelarSerie,
  detalharReserva,
  listarReservas,
  previaDaAlteracao,
  previaDaReserva,
  registrarReserva,
} from "./availability/bookings"
export { ondeEstaATurma } from "./availability/class-whereabouts"
export {
  alterarMotivoDaEventualidade,
  desfazerEventualidade,
  eventualidadesDoPeriodo,
  previaDoDesfazer,
  registrarEventualidade,
} from "./availability/eventualities"
export { salasLivres } from "./availability/free-rooms"
export { gradeDaSala, usoDasSalas } from "./availability/grid"

// Mapa de salas
export { divulgarMapa, mapaDoSemestre, versoesDoMapa } from "./map/map"

// Importação por planilha modelo (na área de cada cadastro)
export { importar, planilhaModelo, previaDaImportacao } from "./imports/imports"


// Arquivos e documentos (fase I)
export { type Armazenamento, armazenamentoEmDisco } from "./files/storage"
export { FalhaNoPdf } from "@aloca/documents"
export { anexarArquivo, lerAnexo, removerAnexo } from "./availability/attachments"
export { exportarMapa, gerarPlacas } from "./map/documents"
export { gerarFormularioDeVistoria } from "./inspection/printed-form"

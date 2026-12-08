/**
 * Relações para as consultas relacionais do Drizzle 1.0 (`db.query`).
 * Não mudam o banco: as chaves estrangeiras estão no schema.
 *
 * Regras:
 * - toda chave estrangeira tem uma relação `one` na tabela que a tem, com o
 *   nome do papel (`salaReferencia`, `turmaOrigem`), e `optional: false`
 *   quando a coluna é obrigatória;
 * - a relação não pode ter o nome de uma coluna. Por isso, as chaves de autor
 *   sem `_id` (`confirmada_por`, `cancelada_por`...) viram `confirmadaPorUsuario`,
 *   `canceladaPorUsuario` e assim por diante;
 * - o lado `many` existe quando a tabela filha é parte da mãe (as faixas do
 *   semestre, as aulas da disciplina da turma) ou quando a navegação é comum;
 * - as tabelas de ligação sem dados próprios (`aula_faixa`,
 *   `disciplina_turma_docente`, `aula_docente`, `usuario_papel`, `eventualidade_faixa_destino`)
 *   também viram relação muitos-para-muitos com `through`.
 */
import { defineRelations } from "drizzle-orm"

import * as schema from "./schema"

export const relacoes = defineRelations(schema, (r) => ({
  // -------------------------------------------------------------------------
  // 1. Tempo
  // -------------------------------------------------------------------------
  semestre: {
    diasSemAula: r.many.diaSemAula(),
    faixas: r.many.faixaHorario(),
    turmas: r.many.turma(),
    versoesHorario: r.many.versaoHorario(),
    vistorias: r.many.vistoria(),
    usosFixos: r.many.usoFixo(),
    destinacoes: r.many.destinacao(),
    reservas: r.many.reserva(),
    eventualidades: r.many.eventualidade(),
    versoesMapa: r.many.versaoMapa(),
  },
  anoLetivoTecnico: {
    primeiroSemestre: r.one.semestre({
      from: r.anoLetivoTecnico.primeiroSemestreId,
      to: r.semestre.id,
      optional: false,
    }),
    segundoSemestre: r.one.semestre({
      from: r.anoLetivoTecnico.segundoSemestreId,
      to: r.semestre.id,
      optional: false,
    }),
  },
  diaSemAula: {
    semestre: r.one.semestre({ from: r.diaSemAula.semestreId, to: r.semestre.id, optional: false }),
  },
  faixaHorario: {
    semestre: r.one.semestre({ from: r.faixaHorario.semestreId, to: r.semestre.id, optional: false }),
    turno: r.one.turno({ from: r.faixaHorario.turnoId, to: r.turno.id, optional: false }),
  },

  // -------------------------------------------------------------------------
  // 2. Estrutura acadêmica e horário oficial
  // -------------------------------------------------------------------------
  curso: {
    blocoReferencia: r.one.bloco({ from: r.curso.blocoReferenciaId, to: r.bloco.id }),
    disciplinas: r.many.disciplina(),
    turmas: r.many.turma(),
    destinacoes: r.many.destinacao(),
  },
  disciplina: {
    curso: r.one.curso({ from: r.disciplina.cursoId, to: r.curso.id, optional: false }),
  },
  turma: {
    semestre: r.one.semestre({ from: r.turma.semestreId, to: r.semestre.id, optional: false }),
    curso: r.one.curso({ from: r.turma.cursoId, to: r.curso.id, optional: false }),
    turno: r.one.turno({ from: r.turma.turnoId, to: r.turno.id, optional: false }),
    turmaOrigem: r.one.turma({ from: r.turma.turmaOrigemId, to: r.turma.id }),
    salaReferencia: r.one.sala({ from: r.turma.salaReferenciaId, to: r.sala.id }),
    disciplinas: r.many.disciplinaTurma(),
  },
  disciplinaTurma: {
    turma: r.one.turma({ from: r.disciplinaTurma.turmaId, to: r.turma.id, optional: false }),
    disciplina: r.one.disciplina({ from: r.disciplinaTurma.disciplinaId, to: r.disciplina.id, optional: false }),
    docentes: r.many.docente({
      from: r.disciplinaTurma.id.through(r.disciplinaTurmaDocente.disciplinaTurmaId),
      to: r.docente.id.through(r.disciplinaTurmaDocente.docenteId),
    }),
    aulas: r.many.aula(),
    eventualidades: r.many.eventualidade(),
  },
  disciplinaTurmaDocente: {
    disciplinaTurma: r.one.disciplinaTurma({
      from: r.disciplinaTurmaDocente.disciplinaTurmaId,
      to: r.disciplinaTurma.id,
      optional: false,
    }),
    docente: r.one.docente({ from: r.disciplinaTurmaDocente.docenteId, to: r.docente.id, optional: false }),
  },
  versaoHorario: {
    semestre: r.one.semestre({ from: r.versaoHorario.semestreId, to: r.semestre.id, optional: false }),
    importadaPorUsuario: r.one.usuario({ from: r.versaoHorario.importadaPor, to: r.usuario.id, optional: false }),
    aulas: r.many.aula(),
  },
  aula: {
    disciplinaTurma: r.one.disciplinaTurma({
      from: r.aula.disciplinaTurmaId,
      to: r.disciplinaTurma.id,
      optional: false,
    }),
    versaoHorario: r.one.versaoHorario({ from: r.aula.versaoHorarioId, to: r.versaoHorario.id }),
    faixas: r.many.faixaHorario({
      from: r.aula.id.through(r.aulaFaixa.aulaId),
      to: r.faixaHorario.id.through(r.aulaFaixa.faixaHorarioId),
    }),
    alocacoes: r.many.alocacao(),
    docentes: r.many.docente({
      from: r.aula.id.through(r.aulaDocente.aulaId),
      to: r.docente.id.through(r.aulaDocente.docenteId),
    }),
  },
  aulaFaixa: {
    aula: r.one.aula({ from: r.aulaFaixa.aulaId, to: r.aula.id, optional: false }),
    faixa: r.one.faixaHorario({ from: r.aulaFaixa.faixaHorarioId, to: r.faixaHorario.id, optional: false }),
  },
  aulaDocente: {
    aula: r.one.aula({ from: r.aulaDocente.aulaId, to: r.aula.id, optional: false }),
    docente: r.one.docente({ from: r.aulaDocente.docenteId, to: r.docente.id, optional: false }),
  },

  // -------------------------------------------------------------------------
  // 3. Campus e vistoria
  // -------------------------------------------------------------------------
  bloco: {
    salas: r.many.sala(),
  },
  sala: {
    bloco: r.one.bloco({ from: r.sala.blocoId, to: r.bloco.id, optional: false }),
    indisponibilidades: r.many.indisponibilidadeSala(),
    vistorias: r.many.vistoria(),
    alocacoes: r.many.alocacao(),
    usosFixos: r.many.usoFixo(),
    destinacoes: r.many.destinacao(),
    reservas: r.many.reserva(),
  },
  indisponibilidadeSala: {
    sala: r.one.sala({ from: r.indisponibilidadeSala.salaId, to: r.sala.id, optional: false }),
  },
  vistoria: {
    sala: r.one.sala({ from: r.vistoria.salaId, to: r.sala.id, optional: false }),
    semestre: r.one.semestre({ from: r.vistoria.semestreId, to: r.semestre.id, optional: false }),
    itens: r.many.itemVistoriado(),
  },
  itemVistoriado: {
    vistoria: r.one.vistoria({ from: r.itemVistoriado.vistoriaId, to: r.vistoria.id, optional: false }),
    item: r.one.itemVistoria({ from: r.itemVistoriado.itemVistoriaId, to: r.itemVistoria.id, optional: false }),
  },

  // -------------------------------------------------------------------------
  // 4. Alocação e usos do semestre
  // -------------------------------------------------------------------------
  alocacao: {
    aula: r.one.aula({ from: r.alocacao.aulaId, to: r.aula.id, optional: false }),
    sala: r.one.sala({ from: r.alocacao.salaId, to: r.sala.id, optional: false }),
    confirmadaPorUsuario: r.one.usuario({ from: r.alocacao.confirmadaPor, to: r.usuario.id, optional: false }),
  },
  usoFixo: {
    semestre: r.one.semestre({ from: r.usoFixo.semestreId, to: r.semestre.id, optional: false }),
    sala: r.one.sala({ from: r.usoFixo.salaId, to: r.sala.id, optional: false }),
    turno: r.one.turno({ from: r.usoFixo.turnoId, to: r.turno.id, optional: false }),
  },
  destinacao: {
    semestre: r.one.semestre({ from: r.destinacao.semestreId, to: r.semestre.id, optional: false }),
    sala: r.one.sala({ from: r.destinacao.salaId, to: r.sala.id, optional: false }),
    turno: r.one.turno({ from: r.destinacao.turnoId, to: r.turno.id, optional: false }),
    curso: r.one.curso({ from: r.destinacao.cursoId, to: r.curso.id, optional: false }),
  },

  // -------------------------------------------------------------------------
  // 5. Reservas
  // -------------------------------------------------------------------------
  reservaRecorrente: {
    reservas: r.many.reserva(),
  },
  reserva: {
    semestre: r.one.semestre({ from: r.reserva.semestreId, to: r.semestre.id, optional: false }),
    sala: r.one.sala({ from: r.reserva.salaId, to: r.sala.id, optional: false }),
    reservaRecorrente: r.one.reservaRecorrente({ from: r.reserva.reservaRecorrenteId, to: r.reservaRecorrente.id }),
    canceladaPorUsuario: r.one.usuario({ from: r.reserva.canceladaPor, to: r.usuario.id }),
    faixas: r.many.faixaHorario({
      from: r.reserva.id.through(r.reservaFaixa.reservaId),
      to: r.faixaHorario.id.through(r.reservaFaixa.faixaHorarioId),
    }),
  },
  reservaFaixa: {
    reserva: r.one.reserva({ from: r.reservaFaixa.reservaId, to: r.reserva.id, optional: false }),
    faixa: r.one.faixaHorario({ from: r.reservaFaixa.faixaHorarioId, to: r.faixaHorario.id, optional: false }),
  },

  // -------------------------------------------------------------------------
  // 6. Eventualidades
  // -------------------------------------------------------------------------
  eventualidade: {
    semestre: r.one.semestre({ from: r.eventualidade.semestreId, to: r.semestre.id, optional: false }),
    disciplinaTurma: r.one.disciplinaTurma({ from: r.eventualidade.disciplinaTurmaId, to: r.disciplinaTurma.id }),
    turma: r.one.turma({ from: r.eventualidade.turmaId, to: r.turma.id }),
    turno: r.one.turno({ from: r.eventualidade.turnoId, to: r.turno.id }),
    salaDestino: r.one.sala({ from: r.eventualidade.salaDestinoId, to: r.sala.id }),
    registradaPorUsuario: r.one.usuario({ from: r.eventualidade.registradaPor, to: r.usuario.id, optional: false }),
    desfeitaPorUsuario: r.one.usuario({ from: r.eventualidade.desfeitaPor, to: r.usuario.id }),
    ocorrencias: r.many.eventualidadeOcorrencia(),
    faixasDestino: r.many.faixaHorario({
      from: r.eventualidade.id.through(r.eventualidadeFaixaDestino.eventualidadeId),
      to: r.faixaHorario.id.through(r.eventualidadeFaixaDestino.faixaHorarioId),
    }),
  },
  eventualidadeOcorrencia: {
    eventualidade: r.one.eventualidade({
      from: r.eventualidadeOcorrencia.eventualidadeId,
      to: r.eventualidade.id,
      optional: false,
    }),
    faixa: r.one.faixaHorario({
      from: r.eventualidadeOcorrencia.faixaHorarioId,
      to: r.faixaHorario.id,
      optional: false,
    }),
  },
  eventualidadeFaixaDestino: {
    eventualidade: r.one.eventualidade({
      from: r.eventualidadeFaixaDestino.eventualidadeId,
      to: r.eventualidade.id,
      optional: false,
    }),
    faixa: r.one.faixaHorario({
      from: r.eventualidadeFaixaDestino.faixaHorarioId,
      to: r.faixaHorario.id,
      optional: false,
    }),
  },

  // -------------------------------------------------------------------------
  // 7. Divulgação, acesso e histórico
  // -------------------------------------------------------------------------
  versaoMapa: {
    semestre: r.one.semestre({ from: r.versaoMapa.semestreId, to: r.semestre.id, optional: false }),
    divulgadaPorUsuario: r.one.usuario({ from: r.versaoMapa.divulgadaPor, to: r.usuario.id, optional: false }),
    itens: r.many.versaoMapaItem(),
  },
  versaoMapaItem: {
    versaoMapa: r.one.versaoMapa({ from: r.versaoMapaItem.versaoMapaId, to: r.versaoMapa.id, optional: false }),
    sala: r.one.sala({ from: r.versaoMapaItem.salaId, to: r.sala.id, optional: false }),
    turno: r.one.turno({ from: r.versaoMapaItem.turnoId, to: r.turno.id, optional: false }),
  },
  usuario: {
    papeis: r.many.papel({
      from: r.usuario.id.through(r.usuarioPapel.usuarioId),
      to: r.papel.id.through(r.usuarioPapel.papelId),
    }),
    sessoes: r.many.sessao(),
    contas: r.many.conta(),
  },
  papel: {
    permissoes: r.many.permissao(),
    usuarios: r.many.usuario({
      from: r.papel.id.through(r.usuarioPapel.papelId),
      to: r.usuario.id.through(r.usuarioPapel.usuarioId),
    }),
  },
  permissao: {
    papel: r.one.papel({ from: r.permissao.papelId, to: r.papel.id, optional: false }),
  },
  usuarioPapel: {
    usuario: r.one.usuario({ from: r.usuarioPapel.usuarioId, to: r.usuario.id, optional: false }),
    papel: r.one.papel({ from: r.usuarioPapel.papelId, to: r.papel.id, optional: false }),
  },
  registroHistorico: {
    usuario: r.one.usuario({ from: r.registroHistorico.usuarioId, to: r.usuario.id, optional: false }),
  },
  sessao: {
    usuario: r.one.usuario({ from: r.sessao.usuarioId, to: r.usuario.id, optional: false }),
  },
  conta: {
    usuario: r.one.usuario({ from: r.conta.usuarioId, to: r.usuario.id, optional: false }),
  },
}))

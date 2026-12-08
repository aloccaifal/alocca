/**
 * Ajuste da sala de uma disciplina da turma (UC14; RF041, RF042; RN15, RN20, RN23 a RN25).
 *
 * A sala ajustada prevalece sobre a sala de referência, inclusive quando a
 * turma troca de sala (RN20). Voltar às salas da turma tira o ajuste e dá de
 * novo a cada aula a sala que ela deve ter (referência, laboratório ou nenhuma).
 */
import { comAutor, type Executor, quantidadeConsideradaDasAulas, schema, type Transacao, travarSalas } from "@aloca/database"
import { alocacao as c } from "@aloca/contracts"
import { and, eq, gte, inArray, isNull, or } from "drizzle-orm"

import type { Contexto } from "../context"
import { RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import {
  type AulaNoPeriodo,
  avaliarSalas,
  avisosDoCurso,
  capacidadeDaPrevia,
  conflitosDaAula,
  mensagemDeCapacidade,
  quandoDaAula,
  usosParaAsAulas,
} from "./candidates"
import { lerAulas, lerTurmaDetalhada } from "./classes-read"
import { lerTurma, travarTurma } from "./classes"
import { inicioDasMudancas, lerSemestre, type Semestre } from "./periods"
import { encerrarAlocacoes, lerSala } from "./reference-room"
import { darSalaAAula, destinoDaAula, salasDeReferenciaNoPeriodo, salasDoDestino } from "./room-use"
import { lerDisciplinaDaTurma } from "./subjects"

type Turma = typeof schema.turma.$inferSelect

interface AulaDaDisciplina {
  resumo: c.AulaResumida
  periodo: AulaNoPeriodo
  laboratorioNoHorario: string | null
  /** O nome do turno das faixas da aula. */
  turno: string | null
}

/** As aulas da disciplina que valem a partir de `desde`. */
async function aulasDaDisciplina(db: Executor, disciplinaTurmaId: number, semestre: Semestre, desde: string): Promise<AulaDaDisciplina[]> {
  const [dt] = await db
    .select({ nome: schema.disciplina.nome })
    .from(schema.disciplinaTurma)
    .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
    .where(eq(schema.disciplinaTurma.id, disciplinaTurmaId))
  const aulas = await db
    .select()
    .from(schema.aula)
    .where(and(eq(schema.aula.disciplinaTurmaId, disciplinaTurmaId), or(isNull(schema.aula.vigenteAte), gte(schema.aula.vigenteAte, desde))))
  const lidas = await lerAulas(db, aulas, semestre.fim)
  return aulas.map((a) => ({
    resumo: { id: a.id, disciplina: dt.nome, quando: quandoDaAula(lidas.get(a.id)!) },
    periodo: {
      id: a.id,
      diaSemana: a.diaSemana,
      faixaIds: lidas.get(a.id)!.faixas.map((f) => f.id),
      de: a.vigenteDesde > desde ? a.vigenteDesde : desde,
      ate: a.vigenteAte ?? semestre.fim,
    },
    laboratorioNoHorario: a.laboratorioNoHorario,
    turno: lidas.get(a.id)!.faixas[0]?.turno ?? null,
  }))
}

async function prepararAjuste(db: Executor, entrada: { disciplinaTurmaId: number; salaId: number | null; aPartirDe?: string }) {
  const dt = await lerDisciplinaDaTurma(db, entrada.disciplinaTurmaId)
  const turma = await lerTurma(db, dt.turmaId)
  const semestre = await lerSemestre(db, turma.semestreId)
  const desde = inicioDasMudancas(semestre, entrada.aPartirDe)
  const aulas = await aulasDaDisciplina(db, dt.id, semestre, desde)
  if (aulas.length === 0) throw new RegraRecusada("A disciplina não tem aulas a partir dessa data.")

  if (entrada.salaId === null) {
    // Voltar às salas da turma só faz sentido com ajuste a partir da data.
    const { alocacao } = schema
    const [ajuste] = await db
      .select({ id: alocacao.id })
      .from(alocacao)
      .where(
        and(
          inArray(alocacao.aulaId, aulas.map((a) => a.periodo.id)),
          eq(alocacao.origem, "ajuste_disciplina"),
          or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, desde)),
        ),
      )
    if (!ajuste) throw new RegraRecusada("A disciplina não tem ajuste de sala a partir dessa data.")
  }

  // A sala de destino: a ajustada, ou a de referência que a turma tem na data, ao voltar.
  const [naData] = entrada.salaId === null ? await salasDeReferenciaNoPeriodo(db, turma.id, { de: desde, ate: desde }) : []
  const destinoId = entrada.salaId ?? naData?.salaId ?? null
  const sala = destinoId ? await lerSala(db, destinoId) : null
  if (entrada.salaId && sala && sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada.`)
  return { dt, turma, semestre, desde, aulas, sala }
}

const comConflitos = (resumo: c.AulaResumida, conflitos: { data: string; tipo: c.UsoQueImpede["tipo"] }[]) => ({
  ...resumo,
  conflitos: conflitos.map((u) => ({ data: u.data, tipo: u.tipo })),
})

/**
 * A prévia da volta às salas da turma: cada aula vai para onde `darSalaAAula`
 * a mandaria (a sala de referência de cada trecho, o laboratório, ou nenhuma).
 */
async function previaDaVolta(db: Executor, turma: Turma, aulas: AulaDaDisciplina[]) {
  const recebem: c.AulaResumida[] = []
  const semSala: c.PreviaDaSala["semSala"] = []
  const mantidas: c.PreviaDaSala["mantidas"] = []
  let semReferencia = false
  for (const aula of aulas) {
    const { periodo } = aula
    const destino = await destinoDaAula(
      db,
      { id: periodo.id, diaSemana: periodo.diaSemana, faixaIds: periodo.faixaIds, laboratorioNoHorario: aula.laboratorioNoHorario, turma },
      periodo,
    )
    if (destino.tipo === "contraturno") semSala.push(comConflitos(aula.resumo, []))
    else if (destino.tipo === "laboratorio" && destino.salaIds.length) {
      // Cada laboratório da turma dividida volta à sua sala, se ela estiver livre (RF021): com um
      // ocupado, a aula fica no outro e aparece também sem sala, com o conflito do ocupado.
      const laboratorios = await Promise.all(destino.salaIds.map((id) => lerSala(db, id)))
      const conflitos = []
      const livres: string[] = []
      for (const laboratorio of laboratorios) {
        const doLaboratorio = conflitosDaAula(await usosParaAsAulas(db, laboratorio.id, [periodo]), periodo)
        if (doLaboratorio.length) conflitos.push(...doLaboratorio)
        else livres.push(laboratorio.codigo)
      }
      if (livres.length) mantidas.push({ ...aula.resumo, sala: livres.join(" / "), origem: "horario_oficial" })
      if (conflitos.length) semSala.push(comConflitos(aula.resumo, conflitos))
    } else if (destino.tipo === "sala_referencia") {
      if (destino.trechos.length === 0) {
        semReferencia = true
        semSala.push(comConflitos(aula.resumo, []))
        continue
      }
      const conflitos = []
      for (const trecho of destino.trechos) {
        const noTrecho = { ...periodo, de: trecho.de, ate: trecho.ate !== null && trecho.ate < periodo.ate ? trecho.ate : periodo.ate }
        conflitos.push(...conflitosDaAula(await usosParaAsAulas(db, trecho.salaId, [noTrecho]), noTrecho))
      }
      // Antes da primeira vigência, a turma não tinha sala: a aula fica sem sala nessas datas, como na gravação.
      const descoberta = destino.trechos[0].de > periodo.de
      if (descoberta) semReferencia = true
      if (conflitos.length || descoberta) semSala.push(comConflitos(aula.resumo, conflitos))
      else recebem.push(aula.resumo)
    }
    // Disciplina fora da sala e laboratório sem sala cadastrada ficam sem sala, e não são pendência (RN32).
  }
  return { recebem, semSala, mantidas, semReferencia }
}

async function previa(db: Executor, entrada: { disciplinaTurmaId: number; salaId: number | null; aPartirDe?: string }): Promise<c.PreviaDaSala> {
  const { dt, turma, desde, aulas, sala } = await prepararAjuste(db, entrada)
  const avisos: string[] = []
  let recebem: c.AulaResumida[] = []
  let semSala: c.PreviaDaSala["semSala"] = []
  let mantidas: c.PreviaDaSala["mantidas"] = []

  if (entrada.salaId === null) {
    const volta = await previaDaVolta(db, turma, aulas)
    ;({ recebem, semSala, mantidas } = volta)
    avisos.push("A disciplina volta às salas da turma: a de referência, ou o laboratório das aulas que têm laboratório.")
    if (volta.semReferencia) avisos.push("A turma não tem sala de referência nessas datas: as aulas ficam sem sala.")
  } else {
    const usos = await usosParaAsAulas(db, sala!.id, aulas.map((a) => a.periodo))
    for (const aula of aulas) {
      const conflitos = conflitosDaAula(usos, aula.periodo)
      if (conflitos.length) semSala.push(comConflitos(aula.resumo, conflitos))
      else recebem.push(aula.resumo)
    }
  }

  const [quantidade] = await quantidadeConsideradaDasAulas(db, [aulas[0].periodo.id])
  const { capacidade, precisaConfirmar } = capacidadeDaPrevia(quantidade?.quantidadeConsiderada ?? null, sala?.capacidade ?? null)
  return {
    sala: sala && { id: sala.id, codigo: sala.codigo, capacidade: sala.capacidade },
    salaAnterior: null,
    desde,
    recebem,
    semSala,
    mantidas,
    capacidade,
    // Voltar às salas da turma não pede confirmação: a capacidade é a da turma.
    precisaConfirmar: entrada.salaId !== null && precisaConfirmar,
    avisos: [...avisos, ...(dt.quantidadeAlunos ? [`A disciplina tem ${dt.quantidadeAlunos} alunos (RN15).`] : [])],
    tambemEm: null,
  }
}

export const previaDoAjuste = consulta({
  area: "alocacao",
  entrada: c.ajustarSalaDaDisciplina.omit({ confirmarCapacidade: true }),
  executar: (ctx, entrada) => previa(ctx.db, entrada),
})

/**
 * As salas convencionais para o ajuste da disciplina, avaliadas como as
 * sugestões da sala de referência (RF043): primeiro as livres em todas as aulas
 * da disciplina, depois as do bloco do curso, depois as que comportam a
 * quantidade da disciplina (RN15, RN29). As que não podem ser sugeridas vêm à
 * parte, com o impedimento (RN30). Não grava nada (RN18).
 */
export const salasParaAjuste = consulta({
  area: "alocacao",
  entrada: c.salasParaAjuste,
  async executar(ctx, { disciplinaTurmaId, aPartirDe }): Promise<c.Sugestoes> {
    const dt = await lerDisciplinaDaTurma(ctx.db, disciplinaTurmaId)
    const turma = await lerTurma(ctx.db, dt.turmaId)
    const semestre = await lerSemestre(ctx.db, turma.semestreId)
    const desde = inicioDasMudancas(semestre, aPartirDe)
    const aulas = await aulasDaDisciplina(ctx.db, dt.id, semestre, desde)
    const [curso] = await ctx.db.select().from(schema.curso).where(eq(schema.curso.id, turma.cursoId))
    const [quantidade] = aulas.length ? await quantidadeConsideradaDasAulas(ctx.db, [aulas[0].periodo.id]) : []
    // O uso fixo e a destinação valem no turno das aulas: a disciplina no contraturno olha o outro turno.
    const turnos = await ctx.db.select().from(schema.turno)
    const turnoId = turnos.find((t) => t.nome === aulas[0]?.turno)?.id ?? turma.turnoId

    const candidatas = await avaliarSalas(ctx.db, {
      semestreId: semestre.id,
      turnoId,
      cursoId: turma.cursoId,
      blocoReferenciaId: curso.blocoReferenciaId,
      quantidade: quantidade?.quantidadeConsiderada ?? null,
      aulas: aulas.map((a) => a.periodo),
      periodo: { de: desde, ate: semestre.fim },
      filtros: { itens: [] },
      soConvencionais: true,
      contarPor: "aula",
    })
    return {
      quantidadeConsiderada: quantidade?.quantidadeConsiderada ?? null,
      picoDefinidoPor: null,
      aulasNaSala: aulas.length,
      sugestoes: candidatas.filter((s) => s.impedimentos.length === 0),
      foraDasSugestoes: candidatas.filter((s) => s.impedimentos.length > 0),
      avisos: avisosDoCurso(curso),
    }
  },
})

async function gravarAjuste(
  ctx: Contexto,
  tx: Transacao,
  { confirmarCapacidade, ...entrada }: { disciplinaTurmaId: number; salaId: number | null; aPartirDe?: string; confirmarCapacidade: boolean },
) {
  // Com a turma travada, as aulas e a quantidade são lidas como estão na gravação.
  await travarTurma(tx, (await lerDisciplinaDaTurma(tx, entrada.disciplinaTurmaId)).turmaId)
  const { turma, desde, aulas } = await prepararAjuste(tx, entrada)
  const aulaIds = aulas.map((a) => a.periodo.id)
  const semSala: c.AulaResumida[] = []

  if (entrada.salaId === null) {
    const paraAlocar = aulas.map((aula) => ({
      aula,
      dados: { id: aula.periodo.id, diaSemana: aula.periodo.diaSemana, faixaIds: aula.periodo.faixaIds, laboratorioNoHorario: aula.laboratorioNoHorario, turma },
    }))
    // As salas de todas as aulas são travadas juntas, em ordem de id, antes de gravar qualquer uma.
    const destinos = await Promise.all(paraAlocar.map(({ aula, dados }) => destinoDaAula(tx, dados, aula.periodo)))
    await travarSalas(tx, destinos.flatMap(salasDoDestino))
    // Sai o ajuste, e também a sala de referência e o laboratório a partir da data, que
    // `darSalaAAula` dá de novo: sem isso, a sala que a aula já tem cruzaria com a nova.
    await encerrarAlocacoes(tx, aulaIds, desde, ["ajuste_disciplina", "sala_referencia", "horario_oficial"])
    for (const { aula, dados } of paraAlocar) {
      const motivo = await darSalaAAula(tx, dados, { de: aula.periodo.de, ate: aula.periodo.ate }, ctx.usuario.id)
      if (motivo) semSala.push(aula.resumo)
    }
    return { turmaId: turma.id, semSala }
  }

  await travarSalas(tx, [entrada.salaId])
  // A sala e a capacidade são conferidas de novo com a sala travada (RN25).
  const sala = await lerSala(tx, entrada.salaId)
  if (sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada.`)
  const [quantidade] = await quantidadeConsideradaDasAulas(tx, [aulaIds[0]])
  const { capacidade, precisaConfirmar } = capacidadeDaPrevia(quantidade?.quantidadeConsiderada ?? null, sala.capacidade)
  if (precisaConfirmar && !confirmarCapacidade) throw new RegraRecusada(mensagemDeCapacidade(capacidade, sala.codigo), { regra: "RN25" })

  const usos = await usosParaAsAulas(tx, entrada.salaId, aulas.map((a) => a.periodo))
  await encerrarAlocacoes(tx, aulaIds, desde, ["sala_referencia", "ajuste_disciplina", "encaixe", "horario_oficial"])
  for (const aula of aulas) {
    if (conflitosDaAula(usos, aula.periodo).length) {
      semSala.push(aula.resumo)
      continue
    }
    await tx.insert(schema.alocacao).values({
      aulaId: aula.periodo.id,
      salaId: entrada.salaId,
      origem: "ajuste_disciplina",
      vigenteDesde: aula.periodo.de,
      confirmadaPor: ctx.usuario.id,
    })
  }
  return { turmaId: turma.id, semSala }
}

/**
 * Ajusta a sala de uma disciplina, sem mexer nas outras (RF041). Aula com
 * conflito fica sem sala (RN24); quantidade acima da capacidade pede
 * confirmação (RN25). `salaId` nulo volta às salas da turma.
 */
export const ajustarSalaDaDisciplina = alteracao({
  area: "alocacao",
  entrada: c.ajustarSalaDaDisciplina,
  async executar(ctx, entrada): Promise<c.SalaGravada> {
    const vista = await previa(ctx.db, entrada)
    if (vista.precisaConfirmar && !entrada.confirmarCapacidade) {
      throw new RegraRecusada(mensagemDeCapacidade(vista.capacidade, vista.sala!.codigo), { regra: "RN25" })
    }
    const { turmaId, semSala } = await comAutor(ctx.db, ctx.usuario.id, (tx) => gravarAjuste(ctx, tx, entrada), {
      detalhe: entrada.salaId === null ? "Ajuste de disciplina desfeito" : `Ajuste de disciplina para a ${vista.sala!.codigo}`,
    })
    return { turma: await lerTurmaDetalhada(ctx.db, turmaId), semSala, tambemEm: null }
  },
})

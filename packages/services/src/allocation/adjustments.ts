/**
 * Ajuste da sala de uma disciplina da turma (UC14; RF041, RF042; RN15, RN20, RN23 a RN25).
 *
 * A sala ajustada prevalece sobre a sala de referência, inclusive quando a
 * turma troca de sala (RN20). Voltar às salas da turma tira o ajuste e dá de
 * novo a cada aula a sala que ela deve ter (referência, laboratório ou nenhuma).
 */
import { comAutor, type Executor, quantidadeConsideradaDasAulas, schema, type Transacao, travarSalas } from "@aloca/database"
import { alocacao as c } from "@aloca/contracts"
import { and, eq, gte, isNull, or } from "drizzle-orm"

import type { Contexto } from "../context"
import { RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { type AulaNoPeriodo, capacidadeDaPrevia, conflitosDaAula, mensagemDeCapacidade, quandoDaAula, usosParaAsAulas } from "./candidates"
import { lerAulas, lerTurmaDetalhada } from "./classes-read"
import { lerTurma } from "./classes"
import { inicioDasMudancas, lerSemestre, type Semestre } from "./periods"
import { encerrarAlocacoes, lerSala } from "./reference-room"
import { darSalaAAula } from "./room-use"
import { lerDisciplinaDaTurma } from "./subjects"

interface AulaDaDisciplina {
  resumo: c.AulaResumida
  periodo: AulaNoPeriodo
  laboratorioNoHorario: string | null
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
  }))
}

async function prepararAjuste(db: Executor, entrada: { disciplinaTurmaId: number; salaId: number | null; aPartirDe?: string }) {
  const dt = await lerDisciplinaDaTurma(db, entrada.disciplinaTurmaId)
  const turma = await lerTurma(db, dt.turmaId)
  const semestre = await lerSemestre(db, turma.semestreId)
  const desde = inicioDasMudancas(semestre, entrada.aPartirDe)
  const aulas = await aulasDaDisciplina(db, dt.id, semestre, desde)
  if (aulas.length === 0) throw new RegraRecusada("A disciplina não tem aulas a partir dessa data.")
  // A sala de destino: a ajustada, ou a de referência da turma ao voltar.
  const destinoId = entrada.salaId ?? turma.salaReferenciaId
  const sala = destinoId ? await lerSala(db, destinoId) : null
  if (entrada.salaId && sala && sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada.`)
  return { dt, turma, semestre, desde, aulas, sala }
}

async function previa(db: Executor, entrada: { disciplinaTurmaId: number; salaId: number | null; aPartirDe?: string }): Promise<c.PreviaDaSala> {
  const { dt, desde, aulas, sala } = await prepararAjuste(db, entrada)
  const usos = sala ? await usosParaAsAulas(db, sala.id, aulas.map((a) => a.periodo)) : []
  const recebem: c.AulaResumida[] = []
  const semSala: c.PreviaDaSala["semSala"] = []
  for (const aula of aulas) {
    const conflitos = sala ? conflitosDaAula(usos, aula.periodo) : []
    if (!sala || conflitos.length) semSala.push({ ...aula.resumo, conflitos: conflitos.map((u) => ({ data: u.data, tipo: u.tipo })) })
    else recebem.push(aula.resumo)
  }
  const [quantidade] = await quantidadeConsideradaDasAulas(db, [aulas[0].periodo.id])
  const { capacidade, precisaConfirmar } = capacidadeDaPrevia(quantidade?.quantidadeConsiderada ?? null, sala?.capacidade ?? null)
  const avisos: string[] = []
  if (entrada.salaId === null) avisos.push("A disciplina volta às salas da turma: a de referência, ou o laboratório das aulas que têm laboratório.")
  if (!sala) avisos.push("A turma não tem sala de referência: as aulas ficam sem sala.")
  return {
    sala: sala && { id: sala.id, codigo: sala.codigo, capacidade: sala.capacidade },
    salaAnterior: null,
    desde,
    recebem,
    semSala,
    mantidas: [],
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

async function gravarAjuste(ctx: Contexto, tx: Transacao, entrada: { disciplinaTurmaId: number; salaId: number | null; aPartirDe?: string }) {
  const { turma, desde, aulas } = await prepararAjuste(tx, entrada)
  const aulaIds = aulas.map((a) => a.periodo.id)
  const semSala: c.AulaResumida[] = []

  if (entrada.salaId === null) {
    await encerrarAlocacoes(tx, aulaIds, desde, ["ajuste_disciplina"])
    for (const aula of aulas) {
      const motivo = await darSalaAAula(
        tx,
        { id: aula.periodo.id, diaSemana: aula.periodo.diaSemana, faixaIds: aula.periodo.faixaIds, laboratorioNoHorario: aula.laboratorioNoHorario, turma },
        { de: aula.periodo.de, ate: aula.periodo.ate },
        ctx.usuario.id,
      )
      if (motivo) semSala.push(aula.resumo)
    }
    return { turmaId: turma.id, semSala }
  }

  await travarSalas(tx, [entrada.salaId])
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
  async executar(ctx, { confirmarCapacidade, ...entrada }): Promise<c.SalaGravada> {
    const vista = await previa(ctx.db, entrada)
    if (vista.precisaConfirmar && !confirmarCapacidade) {
      throw new RegraRecusada(mensagemDeCapacidade(vista.capacidade, vista.sala!.codigo), { regra: "RN25" })
    }
    const { turmaId, semSala } = await comAutor(ctx.db, ctx.usuario.id, (tx) => gravarAjuste(ctx, tx, entrada), {
      detalhe: entrada.salaId === null ? "Ajuste de disciplina desfeito" : `Ajuste de disciplina para a ${vista.sala!.codigo}`,
    })
    return { turma: await lerTurmaDetalhada(ctx.db, turmaId), semSala, tambemEm: null }
  },
})

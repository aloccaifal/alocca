/**
 * Leitura das salas, comum às operações de Cadastros e às de outras áreas que
 * mostram a sala (vistoria, alocação, agenda).
 */
import { capacidadeDasSalas, defeitosDasSalas, type Executor, schema } from "@aloca/database"
import type { cadastros as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, isNull, or } from "drizzle-orm"

import { hoje } from "../common"

/** Salas com bloco, capacidade, defeitos e indisponibilidade, em ordem de código. */
export async function lerSalas(
  db: Executor,
  filtros: { ids?: readonly number[]; blocoId?: number; tipo?: c.TipoDeSala } = {},
): Promise<c.SalaDaLista[]> {
  const { sala, bloco } = schema
  const linhas = await db
    .select({
      id: sala.id,
      codigo: sala.codigo,
      andar: sala.andar,
      tipo: sala.tipo,
      nomeNoHorario: sala.nomeNoHorario,
      situacao: sala.situacao,
      blocoId: bloco.id,
      blocoSigla: bloco.sigla,
      blocoNome: bloco.nome,
    })
    .from(sala)
    .innerJoin(bloco, eq(bloco.id, sala.blocoId))
    .where(
      and(
        filtros.ids ? inArray(sala.id, [...filtros.ids]) : undefined,
        filtros.blocoId ? eq(sala.blocoId, filtros.blocoId) : undefined,
        filtros.tipo ? eq(sala.tipo, filtros.tipo) : undefined,
      ),
    )
    .orderBy(asc(sala.codigo))
  if (linhas.length === 0) return []

  const ids = linhas.map((l) => l.id)
  const dia = hoje()
  const [capacidades, defeitos, indisponibilidades] = await Promise.all([
    capacidadeDasSalas(db, ids),
    defeitosDasSalas(db, ids),
    db
      .select()
      .from(schema.indisponibilidadeSala)
      .where(and(inArray(schema.indisponibilidadeSala.salaId, ids), gte(schema.indisponibilidadeSala.ate, dia)))
      .orderBy(asc(schema.indisponibilidadeSala.de)),
  ])
  const vistoriaIds = capacidades.flatMap((cap) => (cap.vistoriaId ? [cap.vistoriaId] : []))
  const datas = vistoriaIds.length
    ? await db
        .select({ id: schema.vistoria.id, data: schema.vistoria.data })
        .from(schema.vistoria)
        .where(inArray(schema.vistoria.id, vistoriaIds))
    : []

  return linhas.map((l) => {
    const capacidade = capacidades.find((cap) => cap.salaId === l.id)
    const proxima = indisponibilidades.find((i) => i.salaId === l.id) ?? null
    const indisponivelHoje = proxima !== null && proxima.de <= dia
    return {
      id: l.id,
      codigo: l.codigo,
      bloco: { id: l.blocoId, sigla: l.blocoSigla, nome: l.blocoNome },
      andar: l.andar,
      tipo: l.tipo,
      nomeNoHorario: l.nomeNoHorario,
      situacao: l.situacao === "desativada" ? "desativada" : indisponivelHoje ? "indisponivel" : "ativa",
      indisponibilidade: proxima && { id: proxima.id, de: proxima.de, ate: proxima.ate, motivo: proxima.motivo },
      capacidade: capacidade?.capacidade ?? null,
      defeitos: defeitos.filter((d) => d.salaId === l.id).map((d) => d.item),
      ultimaVistoria: datas.find((d) => d.id === capacidade?.vistoriaId)?.data ?? null,
    }
  })
}

/**
 * Turmas que têm a sala como sala de referência, nos semestres em preparação
 * ou de trabalho, com a alocação ainda valendo. Por sala, em ordem de nome.
 */
export async function turmasDeReferencia(db: Executor, salaIds: readonly number[]): Promise<Map<number, string[]>> {
  const { alocacao, aula, disciplinaTurma, turma, semestre } = schema
  const linhas = salaIds.length
    ? await db
        .selectDistinct({ salaId: alocacao.salaId, turma: turma.nome })
        .from(alocacao)
        .innerJoin(aula, eq(aula.id, alocacao.aulaId))
        .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
        .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
        .innerJoin(semestre, eq(semestre.id, turma.semestreId))
        .where(
          and(
            inArray(alocacao.salaId, [...salaIds]),
            eq(alocacao.origem, "sala_referencia"),
            inArray(semestre.situacao, ["em_preparacao", "de_trabalho"]),
            or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, hoje())),
          ),
        )
        .orderBy(asc(turma.nome))
    : []
  const porSala = new Map<number, string[]>()
  for (const { salaId, turma: nome } of linhas) porSala.set(salaId, [...(porSala.get(salaId) ?? []), nome])
  return porSala
}

/** Itens contados na vistoria que deu a capacidade da sala. */
export async function itensDaUltimaVistoria(db: Executor, vistoriaId: number): Promise<c.ItemDaSala[]> {
  const { itemVistoriado, itemVistoria } = schema
  const linhas = await db
    .select({
      item: itemVistoria.nome,
      totalPresente: itemVistoriado.totalPresente,
      comProblema: itemVistoriado.comProblema,
      emCondicoes: itemVistoriado.emCondicoes,
      problema: itemVistoriado.problema,
    })
    .from(itemVistoriado)
    .innerJoin(itemVistoria, eq(itemVistoria.id, itemVistoriado.itemVistoriaId))
    .where(eq(itemVistoriado.vistoriaId, vistoriaId))
    .orderBy(asc(itemVistoria.ordem))
  return linhas.map((l) => ({ ...l, emCondicoes: l.emCondicoes ?? l.totalPresente - l.comProblema }))
}


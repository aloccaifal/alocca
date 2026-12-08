/**
 * Os docentes de cada aula (RF021). Na turma dividida em laboratórios na mesma faixa, cada grupo é
 * uma aula com o seu docente (`aula_docente`); as outras aulas têm os docentes da disciplina da
 * turma (`disciplina_turma_docente`).
 */
import { type Executor, schema, type Transacao } from "@aloca/database"
import { and, asc, eq, inArray } from "drizzle-orm"

/** Os docentes de cada aula, em ordem de nome: os da própria aula, se ela tiver, ou os da disciplina. */
export async function docentesDasAulas(db: Executor, aulaIds: number[]): Promise<Map<number, string[]>> {
  const porAula = new Map<number, string[]>()
  if (!aulaIds.length) return porAula
  const { aula, aulaDocente, disciplinaTurmaDocente: dtd, docente } = schema
  const [proprios, daDisciplina] = await Promise.all([
    db
      .select({ aulaId: aulaDocente.aulaId, nome: docente.nome })
      .from(aulaDocente)
      .innerJoin(docente, eq(docente.id, aulaDocente.docenteId))
      .where(inArray(aulaDocente.aulaId, aulaIds))
      .orderBy(asc(docente.nome)),
    db
      .select({ aulaId: aula.id, nome: docente.nome })
      .from(aula)
      .innerJoin(dtd, eq(dtd.disciplinaTurmaId, aula.disciplinaTurmaId))
      .innerJoin(docente, eq(docente.id, dtd.docenteId))
      .where(inArray(aula.id, aulaIds))
      .orderBy(asc(docente.nome)),
  ])
  const comProprios = new Set(proprios.map((p) => p.aulaId))
  for (const l of [...proprios, ...daDisciplina.filter((d) => !comProprios.has(d.aulaId))]) {
    porAula.set(l.aulaId, [...(porAula.get(l.aulaId) ?? []), l.nome])
  }
  return porAula
}

/**
 * Os docentes próprios de cada aula passam a ser exatamente os dados; a aula com a lista vazia volta
 * aos da disciplina. Lê o que as aulas têm numa consulta só e grava só a diferença.
 */
export async function gravarDocentesDasAulas(tx: Transacao, querem: ReadonlyMap<number, readonly number[]>): Promise<void> {
  const aulaIds = [...querem.keys()]
  if (!aulaIds.length) return
  const { aulaDocente } = schema
  const atuais = await tx.select().from(aulaDocente).where(inArray(aulaDocente.aulaId, aulaIds))
  const tem = new Set(atuais.map((a) => `${a.aulaId}|${a.docenteId}`))
  for (const a of atuais.filter((x) => !querem.get(x.aulaId)!.includes(x.docenteId))) {
    await tx.delete(aulaDocente).where(and(eq(aulaDocente.aulaId, a.aulaId), eq(aulaDocente.docenteId, a.docenteId)))
  }
  const entram = [...querem].flatMap(([aulaId, ids]) =>
    [...new Set(ids)].filter((d) => !tem.has(`${aulaId}|${d}`)).map((docenteId) => ({ aulaId, docenteId })),
  )
  if (entram.length) await tx.insert(aulaDocente).values(entram)
}

/**
 * Os docentes próprios da aula, para a aula que a substitui (mudada à mão) continuar com eles. Lidos
 * antes de encerrar a antiga: a que ainda não começou é apagada, e os docentes dela também.
 */
export async function docentesPropriosDaAula(tx: Transacao, aulaId: number): Promise<number[]> {
  const { aulaDocente } = schema
  return (await tx.select({ id: aulaDocente.docenteId }).from(aulaDocente).where(eq(aulaDocente.aulaId, aulaId))).map((d) => d.id)
}

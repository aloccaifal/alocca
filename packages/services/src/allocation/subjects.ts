/**
 * Disciplinas da turma (UC09; RF028, RF035, RF041): a disciplina, os docentes
 * e a quantidade de alunos, que prevalece sobre a estimativa da turma nas
 * aulas dela (RN15).
 */
import { comAutor, schema, type Transacao } from "@aloca/database"
import { alocacao as c } from "@aloca/contracts"
import { and, eq, inArray, ne, sql } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao } from "../operation"
import { lerTurmaDetalhada } from "./classes-read"
import { lerTurma, travarTurma } from "./classes"
import { inicioDasMudancas, lerSemestre, vespera } from "./periods"

/**
 * Acha pelo nome ou cria. Se outro pedido cria o mesmo nome ao mesmo tempo, o
 * `on conflict` espera por ele e não grava; a releitura acha a linha dele.
 */
async function acharOuCriar(achar: () => Promise<{ id: number }[]>, criar: () => Promise<{ id: number }[]>) {
  const [existente] = await achar()
  if (existente) return existente.id
  const [nova] = await criar()
  return nova?.id ?? (await achar())[0].id
}

/** A disciplina do curso com esse nome, sem diferença de acento nem de caixa; criada se não existir. */
function disciplinaDoCurso(tx: Transacao, cursoId: number, nome: string) {
  return acharOuCriar(
    () =>
      tx
        .select({ id: schema.disciplina.id })
        .from(schema.disciplina)
        .where(and(eq(schema.disciplina.cursoId, cursoId), sql`chave_texto(${schema.disciplina.nome}) = chave_texto(${nome})`)),
    () => tx.insert(schema.disciplina).values({ cursoId, nome }).onConflictDoNothing().returning({ id: schema.disciplina.id }),
  )
}

/** Os docentes com esses nomes, criados se não existirem. */
async function docentes(tx: Transacao, nomes: string[]) {
  const ids: number[] = []
  for (const nome of nomes) {
    ids.push(
      await acharOuCriar(
        () => tx.select({ id: schema.docente.id }).from(schema.docente).where(sql`chave_texto(${schema.docente.nome}) = chave_texto(${nome})`),
        () => tx.insert(schema.docente).values({ nome }).onConflictDoNothing().returning({ id: schema.docente.id }),
      ),
    )
  }
  return ids
}

async function trocarDocentes(tx: Transacao, disciplinaTurmaId: number, nomes: string[]) {
  await tx.delete(schema.disciplinaTurmaDocente).where(eq(schema.disciplinaTurmaDocente.disciplinaTurmaId, disciplinaTurmaId))
  const ids = await docentes(tx, nomes)
  if (ids.length) {
    await tx.insert(schema.disciplinaTurmaDocente).values(ids.map((docenteId) => ({ disciplinaTurmaId, docenteId })))
  }
}

/** A turma não tem a mesma disciplina duas vezes. */
async function conferirRepetida(tx: Transacao, turmaId: number, disciplinaId: number, nome: string, exceto?: number) {
  const [repetida] = await tx
    .select({ id: schema.disciplinaTurma.id })
    .from(schema.disciplinaTurma)
    .where(
      and(
        eq(schema.disciplinaTurma.turmaId, turmaId),
        eq(schema.disciplinaTurma.disciplinaId, disciplinaId),
        exceto ? ne(schema.disciplinaTurma.id, exceto) : undefined,
      ),
    )
  if (repetida) throw new RegraRecusada(`A turma já tem a disciplina ${nome}.`)
}

export async function lerDisciplinaDaTurma(db: Parameters<typeof lerTurmaDetalhada>[0], id: number) {
  const [linha] = await db.select().from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, id))
  if (!linha) throw new NaoEncontrado("A disciplina não está mais na turma. Atualize a tela.")
  return linha
}

export const incluirDisciplina = alteracao({
  area: "alocacao",
  entrada: c.incluirDisciplina,
  async executar(ctx, { turmaId, nome, docentes: nomes, quantidadeAlunos }): Promise<c.TurmaDetalhada> {
    const turma = await lerTurma(ctx.db, turmaId)
    inicioDasMudancas(await lerSemestre(ctx.db, turma.semestreId))
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const disciplinaId = await disciplinaDoCurso(tx, turma.cursoId, nome)
      await conferirRepetida(tx, turmaId, disciplinaId, nome)
      const [nova] = await tx
        .insert(schema.disciplinaTurma)
        .values({ turmaId, disciplinaId, quantidadeAlunos })
        .returning({ id: schema.disciplinaTurma.id })
      await trocarDocentes(tx, nova.id, nomes)
    })
    return lerTurmaDetalhada(ctx.db, turmaId)
  },
})

/** Muda o nome, os docentes e a quantidade de alunos, sem mexer nas outras disciplinas (RF041). */
export const alterarDisciplina = alteracao({
  area: "alocacao",
  entrada: c.alterarDisciplina,
  async executar(ctx, { id, nome, docentes: nomes, quantidadeAlunos }): Promise<c.TurmaDetalhada> {
    const atual = await lerDisciplinaDaTurma(ctx.db, id)
    const turma = await lerTurma(ctx.db, atual.turmaId)
    inicioDasMudancas(await lerSemestre(ctx.db, turma.semestreId))
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const disciplinaId = await disciplinaDoCurso(tx, turma.cursoId, nome)
      await conferirRepetida(tx, turma.id, disciplinaId, nome, id)
      await tx.update(schema.disciplinaTurma).set({ disciplinaId, quantidadeAlunos }).where(eq(schema.disciplinaTurma.id, id))
      await trocarDocentes(tx, id, nomes)
    })
    return lerTurmaDetalhada(ctx.db, turma.id)
  },
})

/**
 * Tira a disciplina da turma. No semestre de trabalho, as aulas dela terminam
 * ontem e o que já passou fica na agenda (RN56); no semestre em preparação, a
 * disciplina sai com as aulas.
 */
export const excluirDisciplina = alteracao({
  area: "alocacao",
  entrada: c.daDisciplina,
  async executar(ctx, { id }): Promise<c.TurmaDetalhada> {
    const atual = await lerDisciplinaDaTurma(ctx.db, id)
    const turma = await lerTurma(ctx.db, atual.turmaId)
    const inicio = inicioDasMudancas(await lerSemestre(ctx.db, turma.semestreId))
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const aulas = await tx.select().from(schema.aula).where(eq(schema.aula.disciplinaTurmaId, id))
      const comecadas = aulas.filter((a) => a.vigenteDesde < inicio)
      if (comecadas.length === 0) {
        await tx.delete(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, id))
        return
      }
      await encerrarAulas(tx, aulas.map((a) => a.id), inicio)
    })
    return lerTurmaDetalhada(ctx.db, turma.id)
  },
})

/**
 * Tira a disciplina só se ela não tem aula nenhuma, conferido na mesma transação que apaga.
 * É o desfazer de uma disciplina recém-criada: se outra pessoa gravou aula nela entretanto,
 * `excluirDisciplina` levaria a aula junto (a exclusão da disciplina apaga as aulas), e esta recusa.
 */
export const excluirDisciplinaVazia = alteracao({
  area: "alocacao",
  entrada: c.daDisciplina,
  async executar(ctx, { id }): Promise<c.TurmaDetalhada> {
    const atual = await lerDisciplinaDaTurma(ctx.db, id)
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await travarTurma(tx, atual.turmaId)
      const [aula] = await tx.select({ id: schema.aula.id }).from(schema.aula).where(eq(schema.aula.disciplinaTurmaId, id)).limit(1)
      if (aula) throw new RegraRecusada("A disciplina já tem aula. Atualize a tela e tente de novo.")
      await tx.delete(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, id))
    })
    return lerTurmaDetalhada(ctx.db, atual.turmaId)
  },
})

/**
 * Encerra as aulas e as alocações delas na véspera de `inicio`. A que ainda não
 * começou sai.
 */
export async function encerrarAulas(tx: Transacao, aulaIds: number[], inicio: string) {
  if (aulaIds.length === 0) return
  const { aula, alocacao } = schema
  const ontem = vespera(inicio)
  await tx.delete(alocacao).where(and(inArray(alocacao.aulaId, aulaIds), sql`${alocacao.vigenteDesde} >= ${inicio}`))
  await tx
    .update(alocacao)
    .set({ vigenteAte: ontem })
    .where(and(inArray(alocacao.aulaId, aulaIds), sql`(${alocacao.vigenteAte} is null or ${alocacao.vigenteAte} >= ${inicio})`))
  await tx.delete(aula).where(and(inArray(aula.id, aulaIds), sql`${aula.vigenteDesde} >= ${inicio}`))
  await tx
    .update(aula)
    .set({ vigenteAte: ontem })
    .where(and(inArray(aula.id, aulaIds), sql`(${aula.vigenteAte} is null or ${aula.vigenteAte} >= ${inicio})`))
}

/**
 * Cursos (UC03).
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { cadastros as c, type Lista, nada } from "@aloca/contracts"
import { and, count, eq } from "drizzle-orm"

import { chaveDoNome, porNome } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

async function lerCursos(db: Executor, id?: number): Promise<c.CursoDaLista[]> {
  const { curso, bloco } = schema
  const linhas = await db
    .select({
      id: curso.id,
      sigla: curso.sigla,
      nome: curso.nome,
      nivel: curso.nivel,
      situacao: curso.situacao,
      blocoId: bloco.id,
      blocoSigla: bloco.sigla,
      blocoNome: bloco.nome,
    })
    .from(curso)
    .leftJoin(bloco, eq(bloco.id, curso.blocoReferenciaId))
    .where(id === undefined ? undefined : eq(curso.id, id))
  return linhas
    .map((l) => ({
      id: l.id,
      sigla: l.sigla,
      nome: l.nome,
      nivel: l.nivel,
      ativo: l.situacao === "ativo",
      blocoReferencia: l.blocoId ? { id: l.blocoId, sigla: l.blocoSigla!, nome: l.blocoNome! } : null,
    }))
    .sort(porNome((curso) => curso.nome))
}

async function lerCurso(db: Executor, id: number) {
  const [curso] = await lerCursos(db, id)
  if (!curso) throw new NaoEncontrado("Curso não encontrado. Atualize a tela e tente de novo.")
  return curso
}

async function conferir(db: Executor, dados: { nome: string; blocoReferenciaId: number | null }, exceto?: number) {
  const cursos = await db.select({ id: schema.curso.id, nome: schema.curso.nome }).from(schema.curso)
  if (cursos.some((curso) => curso.id !== exceto && chaveDoNome(curso.nome) === chaveDoNome(dados.nome))) {
    throw new RegraRecusada("Já existe um curso com esse nome.")
  }
  if (dados.blocoReferenciaId) {
    const [bloco] = await db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.id, dados.blocoReferenciaId))
    if (!bloco) throw new NaoEncontrado("O bloco não está cadastrado. Atualize a tela e tente de novo.")
  }
}

export const listarCursos = consulta({
  area: "cadastros",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.CursoDaLista>> {
    return { itens: await lerCursos(ctx.db) }
  },
})

export const incluirCurso = alteracao({
  area: "cadastros",
  entrada: c.incluirCurso,
  async executar(ctx, dados): Promise<c.CursoDaLista> {
    const [existente] = await ctx.db.select({ id: schema.curso.id }).from(schema.curso).where(eq(schema.curso.sigla, dados.sigla))
    if (existente) throw new RegraRecusada(`Já existe o curso com a sigla ${dados.sigla}.`)
    await conferir(ctx.db, dados)
    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [novo] = await tx.insert(schema.curso).values(dados).returning({ id: schema.curso.id })
      return novo.id
    })
    return lerCurso(ctx.db, id)
  },
})

export const alterarCurso = alteracao({
  area: "cadastros",
  entrada: c.alterarCurso,
  async executar(ctx, { id, ...dados }): Promise<c.CursoDaLista> {
    await lerCurso(ctx.db, id)
    await conferir(ctx.db, dados, id)
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.update(schema.curso).set(dados).where(eq(schema.curso.id, id)))
    return lerCurso(ctx.db, id)
  },
})

/**
 * Desativa o curso que deixou de ter turmas. Ele sai das importações e das
 * destinações, e continua no histórico.
 */
export const desativarCurso = alteracao({
  area: "cadastros",
  entrada: c.doCurso,
  async executar(ctx, { id }): Promise<c.CursoDaLista> {
    const curso = await lerCurso(ctx.db, id)
    const { turma, semestre } = schema
    const [{ turmas }] = await ctx.db
      .select({ turmas: count() })
      .from(turma)
      .innerJoin(semestre, eq(semestre.id, turma.semestreId))
      .where(and(eq(turma.cursoId, id), eq(semestre.situacao, "de_trabalho")))
    if (turmas > 0) {
      throw new RegraRecusada(
        `${curso.nome} tem ${turmas} ${turmas === 1 ? "turma" : "turmas"} no semestre de trabalho: desative depois que o curso deixar de ter turmas.`,
      )
    }
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.update(schema.curso).set({ situacao: "inativo" }).where(eq(schema.curso.id, id)),
    )
    return lerCurso(ctx.db, id)
  },
})

export const reativarCurso = alteracao({
  area: "cadastros",
  entrada: c.doCurso,
  async executar(ctx, { id }): Promise<c.CursoDaLista> {
    await lerCurso(ctx.db, id)
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.update(schema.curso).set({ situacao: "ativo" }).where(eq(schema.curso.id, id)),
    )
    return lerCurso(ctx.db, id)
  },
})

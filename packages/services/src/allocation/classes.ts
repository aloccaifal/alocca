/**
 * Turmas e estimativa de alunos (UC09, UC10; RF028, RF031 a RF034; RN07, RN14, RN16, RN17).
 */
import { comAutor, type Executor, schema, type Transacao } from "@aloca/database"
import { alocacao as c, type Lista, semestres } from "@aloca/contracts"
import { and, eq, ne, or, sql } from "drizzle-orm"

import { chaveDoNome, porNome } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { lerTurmaDetalhada, lerTurmas } from "./classes-read"
import { exigirSemestreAberto, lerSemestre } from "./periods"

type Turma = typeof schema.turma.$inferSelect

export async function lerTurma(db: Executor, id: number): Promise<Turma> {
  const [turma] = await db.select().from(schema.turma).where(eq(schema.turma.id, id))
  if (!turma) throw new NaoEncontrado("Turma não encontrada. Atualize a tela e tente de novo.")
  return turma
}

/**
 * Trava a turma até o fim da transação e devolve a linha como está: outra
 * gravação na mesma turma espera esta terminar e confere já vendo o resultado.
 */
export async function travarTurma(tx: Transacao, id: number): Promise<Turma> {
  const [turma] = await tx.select().from(schema.turma).where(eq(schema.turma.id, id)).for("update")
  if (!turma) throw new NaoEncontrado("Turma não encontrada. Atualize a tela e tente de novo.")
  return turma
}

/**
 * A turma de origem é do mesmo curso (RF033): a turma que tem origem, ou que é
 * origem de outra, não troca de curso. Roda com a turma travada.
 */
async function conferirOrigemNaTrocaDeCurso(tx: Transacao, turma: Turma) {
  if (turma.turmaOrigemId) {
    throw new RegraRecusada(
      `A ${turma.nome} tem turma de origem do curso atual. Registre a estimativa sem turma de origem antes de trocar o curso.`,
      { regra: "RF033" },
    )
  }
  const [destino] = await tx.select({ nome: schema.turma.nome }).from(schema.turma).where(eq(schema.turma.turmaOrigemId, turma.id))
  if (destino) {
    throw new RegraRecusada(`A ${turma.nome} é a turma de origem da ${destino.nome}. Troque a origem da ${destino.nome} antes de trocar o curso.`, {
      regra: "RF033",
    })
  }
}

/** O nome não se repete no semestre, sem diferença de caixa (RN07). */
async function conferirNome(db: Executor, semestreId: number, nome: string, exceto?: number) {
  const [repetida] = await db
    .select({ nome: schema.turma.nome, curso: schema.curso.nome, turno: schema.turno.nome })
    .from(schema.turma)
    .innerJoin(schema.curso, eq(schema.curso.id, schema.turma.cursoId))
    .innerJoin(schema.turno, eq(schema.turno.id, schema.turma.turnoId))
    .where(
      and(
        eq(schema.turma.semestreId, semestreId),
        sql`lower(${schema.turma.nome}) = lower(${nome})`,
        exceto ? ne(schema.turma.id, exceto) : undefined,
      ),
    )
  if (repetida) {
    throw new RegraRecusada(
      `Já existe a turma ${repetida.nome} (${repetida.curso}, ${repetida.turno}) neste semestre. O nome não pode se repetir.`,
      { regra: "RN07" },
    )
  }
}

async function conferirCurso(db: Executor, cursoId: number) {
  const [curso] = await db.select().from(schema.curso).where(eq(schema.curso.id, cursoId))
  if (!curso) throw new NaoEncontrado("O curso não está cadastrado. Atualize a tela e tente de novo.")
  if (curso.situacao !== "ativo") throw new RegraRecusada(`O curso ${curso.nome} está desativado.`)
  return curso
}

export const listarTurmas = consulta({
  area: "alocacao",
  entrada: c.listarTurmas,
  async executar(ctx, { semestreId, cursoId, turnoId, situacao, busca }): Promise<Lista<c.TurmaDaLista>> {
    await lerSemestre(ctx.db, semestreId)
    const termo = busca ? chaveDoNome(busca) : undefined
    const turmas = await lerTurmas(ctx.db, { semestreId })
    return {
      itens: turmas.filter(
        (t) =>
          (!cursoId || t.curso.id === cursoId) &&
          (!turnoId || t.turno.id === turnoId) &&
          (!situacao || t.situacao === situacao) &&
          (!termo || chaveDoNome(t.nome).includes(termo) || chaveDoNome(t.curso.nome).includes(termo)),
      ),
    }
  },
})

export const detalharTurma = consulta({
  area: "alocacao",
  entrada: c.daTurma,
  executar: (ctx, { id }) => lerTurmaDetalhada(ctx.db, id),
})

/** Inclui a turma à mão, como uma reoferta que chegou depois do horário (RF028). */
export const incluirTurma = alteracao({
  area: "alocacao",
  entrada: c.incluirTurma,
  async executar(ctx, dados): Promise<c.TurmaDetalhada> {
    exigirSemestreAberto(await lerSemestre(ctx.db, dados.semestreId))
    await conferirCurso(ctx.db, dados.cursoId)
    const [turno] = await ctx.db.select().from(schema.turno).where(eq(schema.turno.id, dados.turnoId))
    if (!turno) throw new NaoEncontrado("Turno não encontrado.")
    await conferirNome(ctx.db, dados.semestreId, dados.nome)
    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [nova] = await tx
        .insert(schema.turma)
        .values({
          ...dados,
          origemCadastro: "manual",
          // Na turma de ingresso, a estimativa é o número de vagas (RN14).
          estimativaAlunos: dados.deIngresso ? dados.vagasOfertadas : null,
        })
        .returning({ id: schema.turma.id })
      return nova.id
    })
    return lerTurmaDetalhada(ctx.db, id)
  },
})

export const alterarTurma = alteracao({
  area: "alocacao",
  entrada: c.alterarTurma,
  async executar(ctx, { id, nome, cursoId, reoferta }): Promise<c.TurmaDetalhada> {
    const turma = await lerTurma(ctx.db, id)
    exigirSemestreAberto(await lerSemestre(ctx.db, turma.semestreId))
    // A nova versão do horário acha a turma pelo nome (sem caixa): renomear criaria outra turma na próxima importação.
    if (turma.origemCadastro !== "manual" && nome.toLowerCase() !== turma.nome.toLowerCase()) {
      throw new RegraRecusada(
        `A ${turma.nome} veio do horário oficial, e é pelo nome que a próxima versão do horário a encontra. O nome não muda aqui.`,
      )
    }
    if (cursoId !== turma.cursoId) await conferirCurso(ctx.db, cursoId)
    await conferirNome(ctx.db, turma.semestreId, nome, id)
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const atual = await travarTurma(tx, id)
      if (cursoId !== atual.cursoId) await conferirOrigemNaTrocaDeCurso(tx, atual)
      await tx.update(schema.turma).set({ nome, cursoId, reoferta }).where(eq(schema.turma.id, id))
    })
    return lerTurmaDetalhada(ctx.db, id)
  },
})

/**
 * Exclui a turma incluída à mão, com as disciplinas e as aulas. A turma que veio
 * do horário oficial sai quando uma nova versão do horário não a trouxer.
 */
export const excluirTurma = alteracao({
  area: "alocacao",
  entrada: c.daTurma,
  async executar(ctx, { id }): Promise<void> {
    const turma = await lerTurma(ctx.db, id)
    exigirSemestreAberto(await lerSemestre(ctx.db, turma.semestreId))
    if (turma.origemCadastro !== "manual") {
      throw new RegraRecusada(`A ${turma.nome} veio do horário oficial: ela sai quando uma nova versão do horário não a trouxer.`)
    }
    const [destino] = await ctx.db
      .select({ nome: schema.turma.nome })
      .from(schema.turma)
      .where(eq(schema.turma.turmaOrigemId, id))
    if (destino) throw new RegraRecusada(`A ${turma.nome} é a turma de origem da ${destino.nome}. Troque a origem da ${destino.nome} antes.`)
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.delete(schema.turma).where(eq(schema.turma.id, id)))
  },
})

// ---------------------------------------------------------------------------
// Estimativa de alunos (UC10)
// ---------------------------------------------------------------------------

/**
 * O semestre de onde vêm os alunos da turma. No técnico, a alocação é anual
 * (RN22): o anterior ao primeiro semestre do ano letivo da turma. No superior,
 * o semestre anterior.
 */
async function semestreDeOrigem(db: Executor, turma: Turma, nivel: string) {
  let referencia = turma.semestreId
  if (nivel !== "superior") {
    const [ano] = await db
      .select()
      .from(schema.anoLetivoTecnico)
      .where(or(eq(schema.anoLetivoTecnico.primeiroSemestreId, turma.semestreId), eq(schema.anoLetivoTecnico.segundoSemestreId, turma.semestreId)))
    if (ano) referencia = ano.primeiroSemestreId
  }
  const todos = await db.select({ id: schema.semestre.id, codigo: schema.semestre.codigo }).from(schema.semestre)
  const atual = todos.find((s) => s.id === referencia)!
  return todos.find((s) => semestres.indiceDoSemestre(s.codigo) === semestres.indiceDoSemestre(atual.codigo) - 1) ?? null
}

/**
 * As turmas que podem ser a de origem: as do mesmo curso no período anterior,
 * em ordem de nome. O sistema não deduz a origem pelo nome da turma; quem
 * escolhe é o servidor (DIR01).
 */
async function origensPossiveis(db: Executor, turma: Turma): Promise<c.TurmaDeOrigemPossivel[]> {
  const [curso] = await db.select().from(schema.curso).where(eq(schema.curso.id, turma.cursoId))
  const origem = await semestreDeOrigem(db, turma, curso.nivel)
  if (!origem) return []
  const linhas = await db
    .select({ id: schema.turma.id, nome: schema.turma.nome, turno: schema.turno.nome, sala: schema.sala.codigo })
    .from(schema.turma)
    .innerJoin(schema.turno, eq(schema.turno.id, schema.turma.turnoId))
    .leftJoin(schema.sala, eq(schema.sala.id, schema.turma.salaReferenciaId))
    .where(and(eq(schema.turma.semestreId, origem.id), eq(schema.turma.cursoId, turma.cursoId)))
  return linhas
    .map((l) => ({ id: l.id, nome: l.nome, semestre: origem.codigo, turno: l.turno, salaReferencia: l.sala }))
    .sort(porNome((t) => t.nome))
}

export const turmasDeOrigemPossiveis = consulta({
  area: "alocacao",
  entrada: c.turmasDeOrigem,
  async executar(ctx, { turmaId }): Promise<Lista<c.TurmaDeOrigemPossivel>> {
    return { itens: await origensPossiveis(ctx.db, await lerTurma(ctx.db, turmaId)) }
  },
})

/**
 * Registra a estimativa de alunos da turma (RN14):
 * - técnico: aprovados da turma de origem mais os repetentes no ano;
 * - turma de ingresso: as vagas ofertadas;
 * - direta: o número informado, como no superior.
 */
export const registrarEstimativa = alteracao({
  area: "alocacao",
  entrada: c.registrarEstimativa,
  async executar(ctx, entrada): Promise<c.TurmaDetalhada> {
    const turma = await lerTurma(ctx.db, entrada.turmaId)
    exigirSemestreAberto(await lerSemestre(ctx.db, turma.semestreId))
    const semOrigem = { turmaOrigemId: null, aprovadosTurmaOrigem: null, repetentesNoAno: null }

    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // Com a turma e a origem travadas, nenhuma das duas troca de curso enquanto a origem é conferida.
      const atual = await travarTurma(tx, turma.id)
      let valores: Partial<Turma>
      if (entrada.modo === "origem") {
        if (entrada.turmaOrigemId !== null) {
          await tx.select({ id: schema.turma.id }).from(schema.turma).where(eq(schema.turma.id, entrada.turmaOrigemId)).for("share")
          const possiveis = await origensPossiveis(tx, atual)
          if (!possiveis.some((t) => t.id === entrada.turmaOrigemId)) {
            throw new RegraRecusada("A turma de origem precisa ser do mesmo curso, no período anterior.", { regra: "RF033" })
          }
        }
        valores = {
          turmaOrigemId: entrada.turmaOrigemId,
          aprovadosTurmaOrigem: entrada.aprovados,
          repetentesNoAno: entrada.repetentes,
          estimativaAlunos: entrada.aprovados + entrada.repetentes,
          deIngresso: false,
        }
      } else if (entrada.modo === "ingresso") {
        valores = { ...semOrigem, deIngresso: true, vagasOfertadas: entrada.vagas, estimativaAlunos: entrada.vagas }
      } else {
        // Como na origem, a estimativa informada não é a das vagas: a turma deixa de ser de ingresso (RN14).
        valores = { ...semOrigem, deIngresso: false, estimativaAlunos: entrada.alunos }
      }
      await tx.update(schema.turma).set(valores).where(eq(schema.turma.id, turma.id))
    })
    return lerTurmaDetalhada(ctx.db, turma.id)
  },
})


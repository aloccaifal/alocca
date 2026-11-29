/**
 * Salas e indisponibilidade (UC21, UC22, UC07; RN06, RN08, RN12).
 */
import { capacidadeDasSalas, comAutor, type Executor, schema, usosDaSala } from "@aloca/database"
import { cadastros as c, type Lista } from "@aloca/contracts"
import { and, asc, eq, gte, inArray } from "drizzle-orm"

import { chaveDoNome, hoje, somarDias } from "../common"
import { alocarAulasDoLaboratorio } from "../allocation/room-use"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { itensDaUltimaVistoria, lerSalas, turmasDeReferencia } from "./rooms-read"

async function lerSala(db: Executor, id: number) {
  const [sala] = await lerSalas(db, { ids: [id] })
  if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
  return sala
}

/** Código BLOCO-ANDAR-NÚMERO, com T no térreo e o número com dois algarismos ao menos (RN06). */
export function codigoDaSala(sigla: string, andar: number, numero: string) {
  return `${sigla}-${andar === 0 ? "T" : andar}-${numero.padStart(2, "0")}`
}

/** O nome no horário oficial só vale para laboratório (RF029). */
function nomeNoHorario(tipo: c.TipoDeSala, nome: string | null) {
  return tipo === "laboratorio" ? nome : null
}

async function conferirNomeNoHorario(db: Executor, nome: string | null, exceto?: number) {
  if (!nome) return
  const salas = await db.select({ id: schema.sala.id, codigo: schema.sala.codigo, nome: schema.sala.nomeNoHorario }).from(schema.sala)
  const outra = salas.find((s) => s.id !== exceto && s.nome && chaveDoNome(s.nome) === chaveDoNome(nome))
  if (outra) throw new RegraRecusada(`A ${outra.codigo} já usa o nome ${nome} no horário oficial.`, { regra: "RF029" })
}

export const listarSalas = consulta({
  area: "cadastros",
  entrada: c.listarSalas,
  async executar(ctx, { blocoId, tipo, situacao, busca }): Promise<Lista<c.SalaDaLista>> {
    const salas = await lerSalas(ctx.db, { blocoId, tipo })
    const termo = busca?.toUpperCase()
    return {
      itens: salas.filter(
        (s) => (!situacao || s.situacao === situacao) && (!termo || s.codigo.includes(termo) || s.nomeNoHorario?.toUpperCase().includes(termo)),
      ),
    }
  },
})

export const detalharSala = consulta({
  area: "cadastros",
  entrada: c.daSala,
  async executar(ctx, { id }): Promise<c.SalaDetalhada> {
    const sala = await lerSala(ctx.db, id)
    const [capacidade] = await capacidadeDasSalas(ctx.db, [id])
    const vistoria = capacidade?.vistoriaId
      ? (await ctx.db.select().from(schema.vistoria).where(eq(schema.vistoria.id, capacidade.vistoriaId)))[0]
      : undefined
    const indisponibilidades = await ctx.db
      .select({
        id: schema.indisponibilidadeSala.id,
        de: schema.indisponibilidadeSala.de,
        ate: schema.indisponibilidadeSala.ate,
        motivo: schema.indisponibilidadeSala.motivo,
      })
      .from(schema.indisponibilidadeSala)
      .where(and(eq(schema.indisponibilidadeSala.salaId, id), gte(schema.indisponibilidadeSala.ate, hoje())))
      .orderBy(asc(schema.indisponibilidadeSala.de))
    return {
      ...sala,
      itens: vistoria ? await itensDaUltimaVistoria(ctx.db, vistoria.id) : [],
      observacoes: vistoria?.observacoes ?? null,
      indisponibilidades,
      turmasDeReferencia: (await turmasDeReferencia(ctx.db, [id])).get(id) ?? [],
    }
  },
})

/** Cadastra a sala, ativa e sem capacidade até a primeira vistoria (RN10). */
export const incluirSala = alteracao({
  area: "cadastros",
  entrada: c.incluirSala,
  async executar(ctx, dados): Promise<c.SalaDaLista> {
    const [bloco] = await ctx.db.select().from(schema.bloco).where(eq(schema.bloco.id, dados.blocoId))
    if (!bloco) throw new NaoEncontrado("O bloco não está cadastrado. Atualize a tela e tente de novo.")
    const codigo = codigoDaSala(bloco.sigla, dados.andar, dados.numero)
    if (!c.CODIGO_DA_SALA.test(codigo)) throw new RegraRecusada(`${codigo} fora do padrão BLOCO-ANDAR-NÚMERO.`, { regra: "RN06" })
    const [existente] = await ctx.db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, codigo))
    if (existente) throw new RegraRecusada(`Já existe a sala ${codigo}.`, { regra: "RN06" })
    const nome = nomeNoHorario(dados.tipo, dados.nomeNoHorario)
    await conferirNomeNoHorario(ctx.db, nome)

    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [nova] = await tx
        .insert(schema.sala)
        .values({ blocoId: bloco.id, codigo, andar: dados.andar, tipo: dados.tipo, nomeNoHorario: nome })
        .returning({ id: schema.sala.id })
      // A aula pode citar a sala pelo código (planilha modelo, RF025), mesmo sem nome no horário.
      await alocarAulasDoLaboratorio(tx, { id: nova.id, codigo, nomeNoHorario: nome }, ctx.usuario.id)
      return nova.id
    })
    return lerSala(ctx.db, id)
  },
})

/**
 * Muda o tipo e o nome no horário oficial. O código não muda: ele identifica a
 * sala no mapa, nas grades e nas planilhas (RN06). A sala de referência de uma
 * turma não muda de tipo.
 */
export const alterarSala = alteracao({
  area: "cadastros",
  entrada: c.alterarSala,
  async executar(ctx, { id, tipo, nomeNoHorario: nomeInformado }): Promise<c.SalaDaLista> {
    const sala = await lerSala(ctx.db, id)
    if (tipo !== sala.tipo) {
      const turmas = (await turmasDeReferencia(ctx.db, [id])).get(id) ?? []
      if (turmas.length) {
        throw new RegraRecusada(
          `A ${sala.codigo} é sala de referência da ${turmas.join(", ")}: troque a sala dessas turmas antes de mudar o tipo.`,
        )
      }
    }
    const nome = nomeNoHorario(tipo, nomeInformado)
    await conferirNomeNoHorario(ctx.db, nome, id)
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await tx.update(schema.sala).set({ tipo, nomeNoHorario: nome }).where(eq(schema.sala.id, id))
      // O laboratório associado depois da importação: as aulas dele que estavam sem sala a recebem (UC07).
      // Compara como a associação compara (sem distinguir maiúsculas, mas com acento): corrigir "Física" para
      // "Fisica" pode casar com aulas novas e também dispara.
      const mudou = nome?.trim().toLowerCase() !== (sala.nomeNoHorario ?? "").trim().toLowerCase()
      if (nome && mudou) await alocarAulasDoLaboratorio(tx, { id, codigo: sala.codigo, nomeNoHorario: nome }, ctx.usuario.id)
    })
    return lerSala(ctx.db, id)
  },
})

/**
 * Desativa a sala que deixou de existir ou de ser usada. Ela continua no
 * histórico e nas vistorias. A sala de referência de uma turma não se desativa.
 */
export const desativarSala = alteracao({
  area: "cadastros",
  entrada: c.daSala,
  async executar(ctx, { id }): Promise<c.SalaDaLista> {
    const sala = await lerSala(ctx.db, id)
    if (sala.situacao === "desativada") return sala
    const turmas = (await turmasDeReferencia(ctx.db, [id])).get(id) ?? []
    if (turmas.length) {
      throw new RegraRecusada(
        `A ${sala.codigo} é sala de referência da ${turmas.join(", ")}: troque a sala dessas turmas antes de desativar.`,
      )
    }
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.update(schema.sala).set({ situacao: "desativada" }).where(eq(schema.sala.id, id)),
    )
    return lerSala(ctx.db, id)
  },
})

export const reativarSala = alteracao({
  area: "cadastros",
  entrada: c.daSala,
  async executar(ctx, { id }): Promise<c.SalaDaLista> {
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // O código e o nome vêm da própria reativação: um nome trocado antes dela já vale aqui.
      const [sala] = await tx
        .update(schema.sala)
        .set({ situacao: "ativa" })
        .where(eq(schema.sala.id, id))
        .returning({ codigo: schema.sala.codigo, nomeNoHorario: schema.sala.nomeNoHorario })
      if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
      // De volta ao uso, a sala vai para as aulas que a citam no horário e ficaram sem sala (UC07).
      await alocarAulasDoLaboratorio(tx, { id, ...sala }, ctx.usuario.id)
    })
    return lerSala(ctx.db, id)
  },
})

// ---------------------------------------------------------------------------
// Indisponibilidade (UC22, RN12)
// ---------------------------------------------------------------------------

const ROTULO_DO_USO: Record<"troca_na_data" | "remanejamento", string> = {
  troca_na_data: "Troca de sala numa data",
  remanejamento: "Remanejamento de aula",
}

/** Nome de cada uso, para a tela dizer o que a indisponibilidade atinge. */
async function rotulosDosUsos(db: Executor, usos: { tipo: string; referenciaId: number }[]) {
  const ids = (tipo: string) => [...new Set(usos.filter((u) => u.tipo === tipo).map((u) => u.referenciaId))]
  const rotulos = new Map<string, string>()

  const aulaIds = ids("aula")
  if (aulaIds.length) {
    const { aula, disciplinaTurma, turma, disciplina } = schema
    const aulas = await db
      .select({ id: aula.id, turma: turma.nome, disciplina: disciplina.nome })
      .from(aula)
      .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
      .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
      .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
      .where(inArray(aula.id, aulaIds))
    for (const a of aulas) rotulos.set(`aula:${a.id}`, `${a.turma} · ${a.disciplina}`)
  }
  const fixos = ids("uso_fixo")
  if (fixos.length) {
    const linhas = await db
      .select({ id: schema.usoFixo.id, atividade: schema.usoFixo.atividade })
      .from(schema.usoFixo)
      .where(inArray(schema.usoFixo.id, fixos))
    for (const u of linhas) rotulos.set(`uso_fixo:${u.id}`, `Uso fixo: ${u.atividade}`)
  }
  const reservas = ids("reserva")
  if (reservas.length) {
    const linhas = await db
      .select({ id: schema.reserva.id, data: schema.reserva.data, responsavel: schema.reserva.responsavelNome })
      .from(schema.reserva)
      .where(inArray(schema.reserva.id, reservas))
    for (const r of linhas) rotulos.set(`reserva:${r.id}`, `Reserva de ${r.responsavel} em ${r.data.split("-").reverse().join("/")}`)
  }
  return rotulos
}

/**
 * O que a indisponibilidade atingiria no período: aulas, usos fixos, reservas e
 * eventualidades, com quantas faixas de cada. Não grava nada (RNF007).
 */
export const previaDaIndisponibilidade = consulta({
  area: "cadastros",
  entrada: c.previaDaIndisponibilidade,
  async executar(ctx, { salaId, de, ate }): Promise<Lista<c.UsoAtingido>> {
    await lerSala(ctx.db, salaId)
    const usos = (await usosDaSala(ctx.db, salaId, de, ate)).filter((u) => u.tipo !== "indisponivel")
    const rotulos = await rotulosDosUsos(ctx.db, usos)
    const contagem = new Map<string, c.UsoAtingido>()
    for (const uso of usos) {
      const chave = `${uso.tipo}:${uso.referenciaId}`
      const atual = contagem.get(chave)
      if (atual) atual.faixas += 1
      else {
        const tipo = uso.tipo as c.UsoAtingido["tipo"]
        const rotulo = rotulos.get(chave) ?? ROTULO_DO_USO[tipo as keyof typeof ROTULO_DO_USO] ?? tipo
        contagem.set(chave, { tipo, referenciaId: uso.referenciaId, rotulo, faixas: 1 })
      }
    }
    return { itens: [...contagem.values()].sort((a, b) => b.faixas - a.faixas || a.rotulo.localeCompare(b.rotulo)) }
  },
})

/** Marca a sala indisponível no período. Duas indisponibilidades da sala não se sobrepõem (RN12). */
export const marcarIndisponibilidade = alteracao({
  area: "cadastros",
  entrada: c.marcarIndisponibilidade,
  async executar(ctx, { salaId, de, ate, motivo }): Promise<c.SalaDaLista> {
    await lerSala(ctx.db, salaId)
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.insert(schema.indisponibilidadeSala).values({ salaId, de, ate, motivo }),
    )
    return lerSala(ctx.db, salaId)
  },
})

/**
 * A sala volta a ficar disponível. A indisponibilidade que ainda não começou
 * sai; a que já começou termina ontem, e o que passou fica no histórico.
 */
export const encerrarIndisponibilidade = alteracao({
  area: "cadastros",
  entrada: c.daIndisponibilidade,
  async executar(ctx, { id }): Promise<c.SalaDaLista> {
    const [indisponibilidade] = await ctx.db
      .select()
      .from(schema.indisponibilidadeSala)
      .where(eq(schema.indisponibilidadeSala.id, id))
    if (!indisponibilidade) throw new NaoEncontrado("Indisponibilidade não encontrada. Atualize a tela e tente de novo.")
    const dia = hoje()
    if (indisponibilidade.ate < dia) throw new RegraRecusada("Essa indisponibilidade já terminou.")

    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      indisponibilidade.de >= dia
        ? tx.delete(schema.indisponibilidadeSala).where(eq(schema.indisponibilidadeSala.id, id))
        : tx
            .update(schema.indisponibilidadeSala)
            .set({ ate: somarDias(dia, -1) })
            .where(eq(schema.indisponibilidadeSala.id, id)),
    )
    return lerSala(ctx.db, indisponibilidade.salaId)
  },
})

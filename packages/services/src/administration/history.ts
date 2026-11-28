/**
 * Histórico de alterações (UC47, UC50; RF124, RNF013).
 *
 * - `historico`: todas as alterações, com filtros, para quem consulta a
 *   Administração (UC50).
 * - `historicoDoRegistro`: as alterações de um registro, para quem consulta a
 *   área dele, como a Sala para quem consulta Cadastros (UC47).
 *
 * Os campos vêm como o gatilho gravou, com os nomes das colunas do banco, e
 * também na língua da tela (`history-labels.ts`). Os campos técnicos
 * (`criado_em`, `atualizado_em`) ficam de fora.
 */
import { FUSO, schema } from "@aloca/database"
import { historico as c, type ListaPaginada } from "@aloca/contracts"
import { and, count, desc, eq, gte, lt, type SQL, sql } from "drizzle-orm"

import type { Contexto } from "../context"
import { consulta, daSessao, exigir } from "../operation"
import { identificacaoDoRegistro, lerNomes, rotuloDoCampo, textoDoValor } from "./history-labels"

const CAMPOS_TECNICOS = new Set(["criado_em", "atualizado_em"])

type Linha = Record<string, unknown> | null

function iguais(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Na alteração, os campos que mudaram; na inclusão e na exclusão, todos. */
export function camposDaAlteracao(acao: c.Acao, antes: Linha, depois: Linha): Pick<c.CampoAlterado, "campo" | "antes" | "depois">[] {
  const nomes = [...new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})])].filter(
    (campo) => !CAMPOS_TECNICOS.has(campo),
  )
  return nomes
    .filter((campo) => acao !== "alteracao" || !iguais(antes?.[campo], depois?.[campo]))
    .map((campo) => ({ campo, antes: antes?.[campo] ?? null, depois: depois?.[campo] ?? null }))
}

async function buscar(
  ctx: Contexto,
  condicoes: (SQL | undefined)[],
  { pagina, porPagina }: { pagina: number; porPagina: number },
): Promise<ListaPaginada<c.EntradaDoHistorico>> {
  const h = schema.registroHistorico
  const onde = and(...condicoes)
  const [{ total }] = await ctx.db.select({ total: count() }).from(h).where(onde)
  const linhas = await ctx.db
    .select({
      id: h.id,
      em: h.em,
      usuarioId: h.usuarioId,
      usuarioNome: schema.usuario.nome,
      acao: h.acao,
      entidade: h.entidade,
      registroId: h.registroId,
      antes: h.antes,
      depois: h.depois,
      detalhe: h.detalhe,
    })
    .from(h)
    .innerJoin(schema.usuario, eq(schema.usuario.id, h.usuarioId))
    .where(onde)
    .orderBy(desc(h.em), desc(h.id))
    .limit(porPagina)
    .offset((pagina - 1) * porPagina)
  const nomes = await lerNomes(ctx.db, linhas)

  return {
    total,
    pagina,
    porPagina,
    itens: linhas.map((l) => ({
      id: l.id,
      em: l.em.toISOString(),
      usuario: { id: l.usuarioId, nome: l.usuarioNome },
      acao: l.acao,
      entidade: l.entidade,
      rotulo: c.ENTIDADES[l.entidade as c.Entidade]?.rotulo ?? l.entidade,
      registroId: l.registroId,
      identificacao: identificacaoDoRegistro(l.entidade, l.registroId, nomes),
      campos: camposDaAlteracao(l.acao, l.antes, l.depois).map((campo) => ({
        ...campo,
        rotulo: rotuloDoCampo(campo.campo),
        antesTexto: textoDoValor(campo.campo, campo.antes, nomes),
        depoisTexto: textoDoValor(campo.campo, campo.depois, nomes),
      })),
      detalhe: l.detalhe,
    })),
  }
}

/** Todas as alterações, por usuário, período, tipo de registro, ação ou registro (UC50). */
export const historico = consulta({
  area: "administracao",
  entrada: c.historico,
  executar(ctx, filtros) {
    const h = schema.registroHistorico
    return buscar(
      ctx,
      [
        filtros.usuarioId ? eq(h.usuarioId, filtros.usuarioId) : undefined,
        filtros.entidade ? eq(h.entidade, filtros.entidade) : undefined,
        filtros.acao ? eq(h.acao, filtros.acao) : undefined,
        filtros.registroId ? eq(h.registroId, filtros.registroId) : undefined,
        // O período conta os dias inteiros no fuso do campus (A11).
        filtros.de ? gte(h.em, sql`(${filtros.de}::date)::timestamp at time zone ${FUSO}`) : undefined,
        filtros.ate ? lt(h.em, sql`(${filtros.ate}::date + 1)::timestamp at time zone ${FUSO}`) : undefined,
      ],
      filtros,
    )
  },
})

/** As alterações de um registro, para quem consulta a área do tipo de registro (UC47). */
export const historicoDoRegistro = daSessao({
  entrada: c.historicoDoRegistro,
  executar(ctx, { entidade, registroId, ...pagina }) {
    exigir(ctx, c.ENTIDADES[entidade].area, "consultar")
    const h = schema.registroHistorico
    return buscar(ctx, [eq(h.entidade, entidade), eq(h.registroId, registroId)], pagina)
  },
})

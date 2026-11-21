/**
 * Como uma operação é declarada (plano dos serviços, S3).
 *
 * ```ts
 * export const renomearBloco = alteracao({
 *   area: "cadastros",
 *   entrada: contratos.renomearBloco,
 *   executar: (ctx, { id, nome }) => comAutor(ctx.db, ctx.usuario.id, (tx) => ...),
 * })
 * ```
 *
 * A função devolvida faz, nesta ordem:
 * 1. confere se quem pediu tem o nível exigido na área (RN45), antes de ler a entrada;
 * 2. valida a entrada com o contrato: a ação de servidor é um POST público, e a
 *    entrada não é confiável só porque o formulário a validou;
 * 3. executa;
 * 4. traduz as recusas do banco para os erros do serviço.
 *
 * A área, o nível e o contrato ficam na função, para as rotas da API usarem depois.
 */
import { pode } from "@aloca/banco/autenticacao"
import type { Area, Nivel } from "@aloca/contratos"
import type { z } from "zod"

import type { Contexto } from "./contexto"
import { EntradaInvalida, SemPermissao, traduzirErro } from "./erros"

type NivelExigido = Exclude<Nivel, "sem_acesso">

export interface Definicao<E extends z.ZodType, S> {
  area: Area
  entrada: E
  executar: (ctx: Contexto, entrada: z.output<E>) => Promise<S>
}

export type Operacao<E extends z.ZodType, S> = ((ctx: Contexto, entrada: z.input<E>) => Promise<S>) & {
  readonly area: Area | null
  readonly nivel: NivelExigido | null
  readonly entrada: E
}

function montar<E extends z.ZodType, S>(
  area: Area | null,
  nivel: NivelExigido | null,
  entrada: E,
  executar: (ctx: Contexto, entrada: z.output<E>) => Promise<S>,
): Operacao<E, S> {
  const operacao = async (ctx: Contexto, bruta: z.input<E>) => {
    if (area && nivel && !pode(ctx.permissoes, area, nivel)) throw new SemPermissao(area, nivel)
    const lida = entrada.safeParse(bruta)
    if (!lida.success) throw EntradaInvalida.doZod(lida.error)
    try {
      return await executar(ctx, lida.data)
    } catch (erro) {
      throw traduzirErro(erro)
    }
  }
  return Object.assign(operacao, { area, nivel, entrada })
}

/**
 * Confere a permissão dentro de uma operação cuja área depende da entrada, como
 * o histórico de um registro (a área é a do tipo de registro).
 */
export function exigir(ctx: Contexto, area: Area, nivel: NivelExigido) {
  if (!pode(ctx.permissoes, area, nivel)) throw new SemPermissao(area, nivel)
}

/** Operação que só lê: exige consultar a área. */
export function consulta<E extends z.ZodType, S>(definicao: Definicao<E, S>): Operacao<E, S> {
  return montar(definicao.area, "consultar", definicao.entrada, definicao.executar)
}

/** Operação que grava: exige consultar e alterar a área. */
export function alteracao<E extends z.ZodType, S>(definicao: Definicao<E, S>): Operacao<E, S> {
  return montar(definicao.area, "consultar_e_alterar", definicao.entrada, definicao.executar)
}

/**
 * Operação de quem entrou, sem área: vale para todo usuário ativo, como ver as
 * próprias permissões (UC44).
 */
export function daSessao<E extends z.ZodType, S>(definicao: Omit<Definicao<E, S>, "area">): Operacao<E, S> {
  return montar(null, null, definicao.entrada, definicao.executar)
}

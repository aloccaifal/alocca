import "server-only"

import { type Contexto, ErroDoServico, EntradaInvalida } from "@aloca/services"
import { refresh } from "next/cache"
import { unstable_rethrow } from "next/navigation"

import { contextoDoUsuario } from "./contexto"

/**
 * O que uma Server Action devolve à tela: nunca lança, para a tela mostrar o motivo. A
 * `regra` é a que recusou, quando o serviço a diz: com "RN25", a tela pede confirmação. `interna` marca
 * a falha que não é recusa do serviço (banco fora, erro inesperado): a tela pode seguir sem o banco.
 */
export type Resultado<T> =
  | { ok: true; dados: T }
  | { ok: false; motivo: string; campos?: Record<string, string>; regra?: string; interna?: true }

export type Falha = Extract<Resultado<never>, { ok: false }>

/** Erro do serviço vira o motivo para a tela; o resto vai para o log e não vaza detalhe. */
export function paraResultado(erro: unknown): Falha {
  if (erro instanceof ErroDoServico) {
    if (erro instanceof EntradaInvalida) {
      const campos = Object.fromEntries(Object.entries(erro.campos).map(([campo, mensagens]) => [campo, mensagens[0] ?? ""]))
      return { ok: false, motivo: erro.message, campos }
    }
    return { ok: false, motivo: erro.message, ...(erro.regra ? { regra: erro.regra } : {}) }
  }
  console.error(erro)
  return { ok: false, motivo: "Falha ao gravar no banco.", interna: true }
}

/** Roda a alteração com o contexto de quem entrou; só com sucesso atualiza a tela (`refresh`, ou `revalidar`). */
export async function executarAcao<T>(fazer: (ctx: Contexto) => Promise<T>, revalidar: () => void = refresh): Promise<Resultado<T>> {
  let dados: T
  try {
    const ctx = await contextoDoUsuario()
    dados = await fazer(ctx)
  } catch (erro) {
    // Sem sessão, `usuarioAtual` redireciona ao login lançando: isso não é falha da ação e passa
    // adiante. O resto, inclusive o banco fora ao carregar as permissões, vira resultado.
    unstable_rethrow(erro)
    return paraResultado(erro)
  }
  revalidar()
  return { ok: true, dados }
}

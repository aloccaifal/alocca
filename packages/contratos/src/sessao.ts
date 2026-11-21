/**
 * Contratos da sessão: quem entrou (UC44).
 */
import type { Permissoes } from "./acesso"

/** O que as telas recebem de quem entrou. Nada além do que elas mostram. */
export interface QuemEntrou {
  id: number
  nome: string
  login: string
  /** Primeira letra do primeiro e do último nome, como no protótipo. */
  iniciais: string
  /** Nomes dos papéis, em ordem alfabética. */
  papeis: string[]
  /** Nível de cada área, para mostrar ou esconder menus e botões. */
  permissoes: Permissoes
}

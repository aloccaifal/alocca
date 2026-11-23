/**
 * Contratos da Administração: usuários, papéis e permissões (UC48, UC49;
 * RF098 a RF100).
 */
import { REGRAS_DO_LOGIN, TAMANHO_MAXIMO_DA_SENHA, TAMANHO_MINIMO_DA_SENHA } from "@aloca/database/validation"
import { z } from "zod"

import { type Area, area, type Nivel, nivel, type Permissoes } from "./access"
import { id, texto } from "./common"

/** O papel cuja permissão na Administração não muda: é ele que devolve o acesso a quem ficou de fora. */
export const PAPEL_ADMINISTRADOR = "Administrador"

// ---------------------------------------------------------------------------
// Usuários (UC48)
// ---------------------------------------------------------------------------

export const login = z
  .string()
  .trim()
  .min(REGRAS_DO_LOGIN.minimo, REGRAS_DO_LOGIN.descricao)
  .max(REGRAS_DO_LOGIN.maximo, REGRAS_DO_LOGIN.descricao)
  .regex(REGRAS_DO_LOGIN.formato, REGRAS_DO_LOGIN.descricao)

/** E-mail institucional (RNF015). O Better Auth exige um por conta. */
export const email = z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido."))

/** Ramal: opcional; vazio vira `null`. */
export const ramal = z
  .string()
  .trim()
  .max(20, "O ramal tem no máximo 20 caracteres.")
  .nullish()
  .transform((valor) => valor || null)

const papelIds = z
  .array(id)
  .min(1, "Marque ao menos um papel.")
  .transform((ids) => [...new Set(ids)])

export const incluirUsuario = z.object({
  nome: texto,
  login,
  email,
  ramal,
  papelIds,
})
export type IncluirUsuario = z.input<typeof incluirUsuario>

/** O login não muda: é ele que identifica a pessoa na entrada e no histórico. */
export const alterarUsuario = z.object({
  id,
  nome: texto,
  email,
  ramal,
  papelIds,
})
export type AlterarUsuario = z.input<typeof alterarUsuario>

export const doUsuario = z.object({ id })

export interface UsuarioDaLista {
  id: number
  nome: string
  login: string
  email: string
  ramal: string | null
  ativo: boolean
  /** Em ordem alfabética. */
  papeis: { id: number; nome: string }[]
}

/**
 * Usuário incluído, ou com a senha redefinida, e a senha que o sistema gerou.
 * A senha aparece uma vez só: quem cadastrou a entrega à pessoa, que a troca no Perfil.
 */
export interface UsuarioComSenha {
  usuario: UsuarioDaLista
  senha: string
}

// ---------------------------------------------------------------------------
// Papéis e permissões (UC49)
// ---------------------------------------------------------------------------

/** De onde vêm as permissões do papel novo, como no diálogo do protótipo. */
export const basePermissoes = z.discriminatedUnion("tipo", [
  /** Consultar todas as áreas, menos a Administração (o padrão do protótipo). */
  z.object({ tipo: z.literal("consultar") }),
  /** Sem acesso a nenhuma área. */
  z.object({ tipo: z.literal("nada") }),
  /** As mesmas permissões de outro papel. */
  z.object({ tipo: z.literal("copiar"), papelId: id }),
])

export const incluirPapel = z.object({
  nome: texto.max(60, "O nome tem no máximo 60 caracteres."),
  descricao: z
    .string()
    .trim()
    .nullish()
    .transform((valor) => valor || null),
  base: basePermissoes.default({ tipo: "consultar" }),
})
export type IncluirPapel = z.input<typeof incluirPapel>

export const alterarPapel = z.object({
  id,
  nome: texto.max(60, "O nome tem no máximo 60 caracteres."),
  descricao: z
    .string()
    .trim()
    .nullish()
    .transform((valor) => valor || null),
})
export type AlterarPapel = z.input<typeof alterarPapel>

export const doPapel = z.object({ id })

/** Uma célula da matriz: o nível de um papel numa área. */
export const definirPermissao = z.object({ papelId: id, area, nivel })
export type DefinirPermissao = z.input<typeof definirPermissao>

export interface PapelDaLista {
  id: number
  nome: string
  descricao: string | null
  permissoes: Permissoes
  /** Quem tem o papel, em ordem alfabética. */
  usuarios: { id: number; nome: string; ativo: boolean }[]
  /** O papel Administrador: não se exclui, não se renomeia, e a Administração dele é fixa. */
  fixo: boolean
}

/** A célula que não muda: Administração do papel Administrador. */
export function celulaFixa(nomeDoPapel: string, areaDaCelula: Area): boolean {
  return nomeDoPapel === PAPEL_ADMINISTRADOR && areaDaCelula === "administracao"
}

/** Limites da senha, os do Better Auth, para o formulário do Perfil mostrar. */
export { REGRAS_DO_LOGIN, TAMANHO_MAXIMO_DA_SENHA, TAMANHO_MINIMO_DA_SENHA }

export type { Area, Nivel }

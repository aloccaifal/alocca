"use server"

import type { administracao } from "@aloca/contracts"
import {
  alterarPapel,
  alterarUsuario,
  definirPermissao,
  desativarUsuario,
  excluirPapel,
  incluirPapel,
  incluirUsuario,
  reativarUsuario,
  redefinirSenha,
} from "@aloca/services"

import { executarAcao, type Resultado } from "@/lib/server/resultado"

// Usuários (UC48) -----------------------------------------------------------

/** A senha gerada volta uma vez só: quem cadastrou a entrega à pessoa, que a troca no Perfil. */
export async function incluirUsuarioAction(pedido: administracao.IncluirUsuario): Promise<Resultado<administracao.UsuarioComSenha>> {
  return executarAcao((ctx) => incluirUsuario(ctx, pedido))
}

export async function alterarUsuarioAction(pedido: administracao.AlterarUsuario): Promise<Resultado<administracao.UsuarioDaLista>> {
  return executarAcao((ctx) => alterarUsuario(ctx, pedido))
}

/** Usuário inativo não entra no sistema (RN46). */
export async function desativarUsuarioAction(id: number): Promise<Resultado<administracao.UsuarioDaLista>> {
  return executarAcao((ctx) => desativarUsuario(ctx, { id }))
}

export async function reativarUsuarioAction(id: number): Promise<Resultado<administracao.UsuarioDaLista>> {
  return executarAcao((ctx) => reativarUsuario(ctx, { id }))
}

export async function redefinirSenhaAction(id: number): Promise<Resultado<administracao.UsuarioComSenha>> {
  return executarAcao((ctx) => redefinirSenha(ctx, { id }))
}

// Papéis e permissões (UC49) ------------------------------------------------

export async function incluirPapelAction(pedido: administracao.IncluirPapel): Promise<Resultado<administracao.PapelDaLista>> {
  return executarAcao((ctx) => incluirPapel(ctx, pedido))
}

export async function alterarPapelAction(pedido: administracao.AlterarPapel): Promise<Resultado<administracao.PapelDaLista>> {
  return executarAcao((ctx) => alterarPapel(ctx, pedido))
}

export async function excluirPapelAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => excluirPapel(ctx, { id }))
}

/** Uma célula da matriz; a Administração do Administrador não muda. */
export async function definirPermissaoAction(pedido: administracao.DefinirPermissao): Promise<Resultado<administracao.PapelDaLista>> {
  return executarAcao((ctx) => definirPermissao(ctx, pedido))
}

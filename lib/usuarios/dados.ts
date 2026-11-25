import "server-only"

import type { administracao } from "@aloca/contracts"
import { listarPapeis, listarUsuarios } from "@aloca/services"

import { contextoDoUsuario } from "@/lib/server/contexto"

/**
 * Os usuários e os papéis do banco (UC48, UC49), e se quem entrou pode alterá-los. Nulo para quem não
 * consulta a Administração: a tela diz que não tem acesso.
 */
export async function lerUsuariosEPapeis(): Promise<{
  usuarios: administracao.UsuarioDaLista[]
  papeis: administracao.PapelDaLista[]
  podeEditar: boolean
} | null> {
  // As permissões vêm no contexto, já lido nesta requisição: não há outra ida ao banco.
  const ctx = await contextoDoUsuario()
  const { permissoes } = ctx
  if (permissoes.administracao === "sem_acesso") return null
  const [usuarios, papeis] = await Promise.all([listarUsuarios(ctx, undefined), listarPapeis(ctx, undefined)])
  return { usuarios: usuarios.itens, papeis: papeis.itens, podeEditar: permissoes.administracao === "consultar_e_alterar" }
}

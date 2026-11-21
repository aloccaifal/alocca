/**
 * Peças comuns aos serviços da Administração.
 */
import { randomBytes } from "node:crypto"

import { schema, type Transacao } from "@aloca/database"
import { and, count, eq, sql } from "drizzle-orm"

import { RegraRecusada } from "../errors"

/**
 * A mesma trava do `desativarUsuario` do banco. Toda mudança que pode tirar de
 * alguém a Administração (papéis, permissões, desativação) espera a outra
 * terminar. Sem isso, dois administradores que se tiram o acesso ao mesmo
 * tempo contariam o outro como ativo.
 */
export async function travarMudancasDeAdministracao(tx: Transacao) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('aloca:desativar_usuario'))`)
}

/**
 * Recusa a mudança se nenhum usuário ativo ficar com permissão para alterar a
 * Administração. Rode depois de gravar, na mesma transação: o erro desfaz tudo.
 */
export async function exigirQuemAltereAdministracao(tx: Transacao) {
  const papeisQueAdministram = tx
    .select({ papelId: schema.permissao.papelId })
    .from(schema.permissao)
    .where(and(eq(schema.permissao.area, "administracao"), eq(schema.permissao.nivel, "consultar_e_alterar")))
  const [{ total }] = await tx
    .select({ total: count() })
    .from(schema.usuario)
    .where(
      and(
        eq(schema.usuario.ativo, true),
        sql`exists (select 1 from ${schema.usuarioPapel}
                    where ${schema.usuarioPapel.usuarioId} = ${schema.usuario.id}
                      and ${schema.usuarioPapel.papelId} in (${papeisQueAdministram}))`,
      ),
    )
  if (total === 0) {
    throw new RegraRecusada("Nenhuma conta restaria ativa e com papel para alterar a Administração.", { regra: "RN45" })
  }
}

/**
 * Senha gerada para a conta nova ou redefinida: 16 caracteres aleatórios. Ela
 * aparece uma vez só, para quem cadastrou entregar à pessoa, que a troca no Perfil.
 */
export function gerarSenha() {
  return randomBytes(12).toString("base64url")
}

/** Nome para comparar: sem acento, sem diferença de maiúsculas e com um espaço só entre as palavras. */
export function chaveDoNome(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
}

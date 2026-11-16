/**
 * Usuários, papéis e permissões (área 7 do modelo; RF097 a RF100, RN46, B15),
 * em `@aloca/banco/autenticacao`.
 *
 * Incluir usuário passa por aqui, e não pelo cadastro do Better Auth: a
 * inclusão precisa do autor no histórico (RNF013), e o cadastro aberto está
 * desligado. A senha é gravada em `conta` no formato do Better Auth, e a
 * entrada depois é pelo Better Auth.
 */
import { hashPassword } from "better-auth/crypto"
import { and, count, eq, inArray, ne, sql } from "drizzle-orm"

import { REGRAS_DO_LOGIN, TAMANHO_MAXIMO_DA_SENHA, TAMANHO_MINIMO_DA_SENHA } from "./autenticacao"
import { type AreaSistema, areaSistema, conta, type NivelPermissao, papel, permissao, sessao, usuario, usuarioPapel } from "./schema"
import { comAutor } from "./transacao"
import type { Executor, Transacao } from "./tipos"

/** O serviço recusou o pedido por uma regra dos usuários. A mensagem é para a tela. */
export class UsuarioRecusado extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = "UsuarioRecusado"
  }
}

/** Nome do papel que o administrador inicial recebe (glossário: Administrador). */
export const PAPEL_ADMINISTRADOR = "Administrador"

/** O login como o Better Auth grava e procura: sem espaços nas pontas e em minúsculas. */
export function normalizarLogin(login: string) {
  return login.trim().toLowerCase()
}

export interface DadosDoUsuario {
  nome: string
  /** Como a pessoa digita; o banco guarda também em minúsculas, para a entrada. */
  login: string
  email: string
  ramal?: string | null
  senha: string
  papelIds?: readonly number[]
}

function conferirDados(dados: DadosDoUsuario) {
  const login = dados.login.trim()
  if (
    login.length < REGRAS_DO_LOGIN.minimo ||
    login.length > REGRAS_DO_LOGIN.maximo ||
    !REGRAS_DO_LOGIN.formato.test(login)
  ) {
    throw new UsuarioRecusado(REGRAS_DO_LOGIN.descricao)
  }
  conferirSenha(dados.senha)
  if (!dados.nome.trim()) throw new UsuarioRecusado("Informe o nome.")
  if (!/^\S+@\S+\.\S+$/.test(dados.email.trim())) throw new UsuarioRecusado("Informe um e-mail válido.")
}

function conferirSenha(senha: string) {
  if (senha.length < TAMANHO_MINIMO_DA_SENHA || senha.length > TAMANHO_MAXIMO_DA_SENHA) {
    throw new UsuarioRecusado(
      `A senha precisa ter de ${TAMANHO_MINIMO_DA_SENHA} a ${TAMANHO_MAXIMO_DA_SENHA} caracteres.`,
    )
  }
}

/**
 * O e-mail como o Better Auth procura na entrada: sem espaços nas pontas e em
 * minúsculas. Gravado de outro jeito, a entrada pelo e-mail não acha a conta.
 */
export function normalizarEmail(email: string) {
  return email.trim().toLowerCase()
}

/** Grava o usuário, a credencial e os papéis, dentro de uma transação que já tem o autor. */
async function gravarUsuario(tx: Transacao, dados: DadosDoUsuario, hash: string, id?: number) {
  const valores = {
    nome: dados.nome.trim(),
    login: normalizarLogin(dados.login),
    loginExibicao: dados.login.trim(),
    email: normalizarEmail(dados.email),
    ramal: dados.ramal?.trim() || null,
  }
  const [novo] =
    id === undefined
      ? await tx.insert(usuario).values(valores).returning()
      : await tx.insert(usuario).overridingSystemValue().values({ id, ...valores }).returning()
  // A credencial no formato do Better Auth: provedor "credential", conta = id do usuário.
  await tx.insert(conta).values({ usuarioId: novo.id, contaId: String(novo.id), provedorId: "credential", senha: hash })
  if (dados.papelIds?.length) {
    await tx.insert(usuarioPapel).values(dados.papelIds.map((papelId) => ({ usuarioId: novo.id, papelId })))
  }
  return novo
}

/** Inclui um usuário, com senha e papéis. Só a Administração faz isso (RF097). */
export async function incluirUsuario(db: Executor, autorId: number, dados: DadosDoUsuario) {
  conferirDados(dados)
  // O hash (scrypt) leva dezenas de milissegundos: fica fora da transação.
  const hash = await hashPassword(dados.senha)
  return comAutor(db, autorId, (tx) => gravarUsuario(tx, dados, hash))
}

/**
 * Inclui o primeiro usuário do sistema, com o papel Administrador e permissão
 * para alterar todas as áreas. Ele é o autor da própria inclusão (B15): o id é
 * reservado antes, para o histórico já ter quem gravou. Recusa se o sistema já
 * tiver usuários.
 */
export async function incluirPrimeiroAdministrador(db: Executor, dados: Omit<DadosDoUsuario, "papelIds">) {
  conferirDados(dados)
  const hash = await hashPassword(dados.senha)

  return db.transaction(async (tx) => {
    const [{ existentes }] = await tx.select({ existentes: count() }).from(usuario)
    if (existentes > 0) {
      throw new UsuarioRecusado("O sistema já tem usuários. Inclua os próximos pela Administração.")
    }

    const reservado: { rows: { id: number }[] } = await tx.execute(
      sql`select nextval(pg_get_serial_sequence('usuario', 'id'))::integer as id`,
    )
    const id = reservado.rows[0].id
    await tx.execute(sql`select set_config('app.usuario_id', ${String(id)}, true)`)
    await tx.execute(sql`select set_config('app.detalhe', 'Administrador inicial', true)`)

    const administrador = await gravarUsuario(tx, dados, hash, id)
    const [papelAdministrador] = await tx
      .insert(papel)
      .values({ nome: PAPEL_ADMINISTRADOR, descricao: "Cadastra usuários e define papéis e permissões." })
      .onConflictDoUpdate({ target: papel.nome, set: { nome: PAPEL_ADMINISTRADOR } })
      .returning()
    await tx
      .insert(permissao)
      .values(areaSistema.enumValues.map((area) => ({ papelId: papelAdministrador.id, area, nivel: "consultar_e_alterar" as const })))
      .onConflictDoUpdate({ target: [permissao.papelId, permissao.area], set: { nivel: "consultar_e_alterar" } })
    await tx.insert(usuarioPapel).values({ usuarioId: administrador.id, papelId: papelAdministrador.id })

    return { usuario: administrador, papel: papelAdministrador }
  })
}

/**
 * Desativa o usuário e encerra as sessões dele (RN46). O histórico guarda quem
 * desativou. Recusa desativar o último usuário ativo que pode alterar a
 * Administração, para o sistema não ficar sem quem cadastre usuários.
 */
export async function desativarUsuario(db: Executor, autorId: number, usuarioId: number) {
  return comAutor(db, autorId, async (tx) => {
    // Uma desativação por vez no sistema todo, até o fim da transação. Sem isso, dois
    // administradores que desativam um ao outro ao mesmo tempo contariam o outro como
    // ativo, e o sistema ficaria sem administrador.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('aloca:desativar_usuario'))`)

    const [alterado] = await tx.update(usuario).set({ ativo: false }).where(eq(usuario.id, usuarioId)).returning()
    if (!alterado) throw new UsuarioRecusado("Usuário não encontrado.")

    const restantes = await administradoresAtivos(tx, usuarioId)
    if (restantes === 0) {
      throw new UsuarioRecusado("O sistema precisa de pelo menos um usuário ativo que possa alterar a Administração.")
    }

    await tx.delete(sessao).where(eq(sessao.usuarioId, usuarioId))
    return alterado
  })
}

/** Reativa o usuário. Ele volta a entrar com a mesma senha. */
export async function reativarUsuario(db: Executor, autorId: number, usuarioId: number) {
  return comAutor(db, autorId, async (tx) => {
    const [alterado] = await tx.update(usuario).set({ ativo: true }).where(eq(usuario.id, usuarioId)).returning()
    if (!alterado) throw new UsuarioRecusado("Usuário não encontrado.")
    return alterado
  })
}

/**
 * A Administração define uma senha nova para o usuário, como quando ele a
 * esqueceu. As sessões abertas dele são encerradas. Para trocar a própria
 * senha, o usuário usa o Perfil, pelo Better Auth.
 */
export async function redefinirSenha(db: Executor, autorId: number, usuarioId: number, novaSenha: string) {
  conferirSenha(novaSenha)
  const hash = await hashPassword(novaSenha)
  return comAutor(db, autorId, async (tx) => {
    const alteradas = await tx
      .update(conta)
      .set({ senha: hash })
      .where(and(eq(conta.usuarioId, usuarioId), eq(conta.provedorId, "credential")))
      .returning({ id: conta.id })
    if (alteradas.length === 0) throw new UsuarioRecusado("Usuário não encontrado.")
    await tx.delete(sessao).where(eq(sessao.usuarioId, usuarioId))
  })
}

// ---------------------------------------------------------------------------
// Permissões (RF099, RF100)
// ---------------------------------------------------------------------------

/** Nível de acesso de cada área do sistema. */
export type Permissoes = Record<AreaSistema, NivelPermissao>

const ORDEM_DOS_NIVEIS: Record<NivelPermissao, number> = { sem_acesso: 0, consultar: 1, consultar_e_alterar: 2 }

/**
 * Permissões do usuário em cada área: o maior nível entre os papéis dele.
 * Área sem permissão em nenhum papel fica `sem_acesso`.
 */
export async function permissoesDoUsuario(db: Executor, usuarioId: number): Promise<Permissoes> {
  const linhas = await db
    .select({ area: permissao.area, nivel: permissao.nivel })
    .from(permissao)
    .innerJoin(usuarioPapel, eq(usuarioPapel.papelId, permissao.papelId))
    .where(eq(usuarioPapel.usuarioId, usuarioId))

  const permissoes = Object.fromEntries(areaSistema.enumValues.map((area) => [area, "sem_acesso"])) as Permissoes
  for (const { area, nivel } of linhas) {
    if (ORDEM_DOS_NIVEIS[nivel] > ORDEM_DOS_NIVEIS[permissoes[area]]) permissoes[area] = nivel
  }
  return permissoes
}

/** O usuário pode consultar, ou consultar e alterar, a área? */
export function pode(permissoes: Permissoes, area: AreaSistema, nivel: Exclude<NivelPermissao, "sem_acesso">) {
  return ORDEM_DOS_NIVEIS[permissoes[area]] >= ORDEM_DOS_NIVEIS[nivel]
}

/** Nomes dos papéis do usuário, em ordem alfabética. */
export async function papeisDoUsuario(db: Executor, usuarioId: number) {
  const linhas = await db
    .select({ nome: papel.nome })
    .from(papel)
    .innerJoin(usuarioPapel, eq(usuarioPapel.papelId, papel.id))
    .where(eq(usuarioPapel.usuarioId, usuarioId))
    .orderBy(papel.nome)
  return linhas.map((l) => l.nome)
}

/** Quantos usuários ativos, além do informado, podem alterar a Administração. */
async function administradoresAtivos(tx: Transacao, exceto: number) {
  const papeisQueAdministram = tx
    .select({ papelId: permissao.papelId })
    .from(permissao)
    .where(and(eq(permissao.area, "administracao"), eq(permissao.nivel, "consultar_e_alterar")))
  const [{ total }] = await tx
    .select({ total: count() })
    .from(usuario)
    .where(
      and(
        eq(usuario.ativo, true),
        ne(usuario.id, exceto),
        inArray(
          usuario.id,
          tx.select({ id: usuarioPapel.usuarioId }).from(usuarioPapel).where(inArray(usuarioPapel.papelId, papeisQueAdministram)),
        ),
      ),
    )
  return total
}

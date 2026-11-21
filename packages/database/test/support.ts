import { fileURLToPath } from "node:url"

import { PGlite } from "@electric-sql/pglite"
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"

import { relacoes } from "../src/relations"
import { usuario } from "../src/schema"

const pastaMigracoes = fileURLToPath(new URL("../drizzle", import.meta.url))

export type Banco = Awaited<ReturnType<typeof bancoDeTeste>>

/** Um PostgreSQL 18 embutido (PGlite), em memória, com a extensão que o modelo usa. */
export function clienteDeTeste() {
  return new PGlite({ extensions: { btree_gist } })
}

/**
 * Banco de teste: um PGlite com as migrações reais aplicadas, inclusive a
 * carga inicial (os três turnos e a configuração). Cada chamada cria um banco novo.
 */
export async function bancoDeTeste() {
  const cliente = clienteDeTeste()
  // No Drizzle 1.0, o schema não vai mais no drizzle(): as consultas relacionais
  // usam `relations`. O Better Auth recebe o schema pelo próprio adaptador.
  const db = drizzle({ client: cliente, relations: relacoes })
  await migrate(db, { migrationsFolder: pastaMigracoes })
  return { cliente, db }
}

/**
 * Informa o autor das gravações seguintes (`app.usuario_id`), que o gatilho de
 * histórico exige (RNF013). Na aplicação, o `comAutor` da fase 4 faz isso em
 * cada transação. O PGlite tem uma conexão só, então aqui vale para a sessão
 * toda; `null` apaga o autor.
 */
export async function definirAutor(banco: Banco, usuarioId: number | null) {
  await banco.cliente.query("select set_config('app.usuario_id', $1, false)", [usuarioId?.toString() ?? ""])
}

/**
 * Id que o próximo usuário vai receber. Lido da sequência, porque uma inclusão
 * recusada também gasta um valor dela.
 */
export async function proximoIdDeUsuario(banco: Banco) {
  const { rows } = await banco.cliente.query<{ proximo: number }>(
    "select (case when is_called then last_value + 1 else last_value end)::integer as proximo from usuario_id_seq",
  )
  return rows[0].proximo
}

/**
 * Cria um usuário e o deixa como autor das gravações seguintes. Ele é autor da
 * própria inclusão: o id que ele vai receber já está em `app.usuario_id` quando
 * o gatilho grava o histórico, como nos testes do 05-banco da modelagem. Serve
 * para o primeiro usuário de um banco vazio.
 */
export async function criarAutor(banco: Banco, dados = { nome: "Paulo Henrique Lima", login: "paulo.lima" }) {
  const proximo = await proximoIdDeUsuario(banco)
  await definirAutor(banco, proximo)
  const [autor] = await banco.db
    .insert(usuario)
    .values({ ...dados, email: `${dados.login}@ifal.edu.br` })
    .returning()
  if (autor.id !== proximo) throw new Error(`o usuário recebeu o id ${autor.id}, e não ${proximo}`)
  return autor
}

/**
 * Confere que o banco recusou a gravação pelo motivo certo: a mensagem do
 * PostgreSQL (o Drizzle a guarda em `cause`) precisa conter o trecho.
 *
 * Um nome de restrição ou de índice (só letras minúsculas, números e `_`) é
 * procurado entre aspas, como o PostgreSQL escreve. Assim, `vistoria_check`
 * não casa com `vistoria_check2`. Outro texto, como "sem usuário", é procurado
 * como está.
 */
export async function recusa(gravacao: PromiseLike<unknown>, trecho: string) {
  const erro = await Promise.resolve(gravacao).then(
    () => null,
    (e: unknown) => e,
  )
  if (erro === null) throw new Error(`deveria ter sido recusado (esperado: ${trecho})`)
  const mensagens: string[] = []
  for (let e: unknown = erro; e instanceof Error; e = e.cause) mensagens.push(e.message)
  const procurado = /^[a-z0-9_]+$/.test(trecho) ? `"${trecho}"` : trecho
  if (!mensagens.some((m) => m.includes(procurado))) {
    throw new Error(`recusado pelo motivo errado (esperado: ${procurado}): ${mensagens.join(" | ")}`)
  }
}

/**
 * `recusa` para um comando SQL dentro de uma transação. O comando roda depois
 * de um ponto de salvamento, que é desfeito no fim: a transação continua
 * usável depois da recusa, e o teste pode seguir.
 */
export async function recusaComando(banco: Banco, comando: string, trecho: string) {
  await banco.cliente.exec("savepoint antes_da_recusa")
  try {
    await recusa(banco.cliente.exec(comando), trecho)
  } finally {
    await banco.cliente.exec("rollback to savepoint antes_da_recusa")
  }
}

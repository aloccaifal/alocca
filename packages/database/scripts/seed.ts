/**
 * Sementes do banco (plano do banco, fase 6).
 *
 *   pnpm db:semente:referencia      papéis e permissões que faltam; serve para qualquer ambiente
 *   pnpm db:semente:demonstracao    dados de exemplo do protótipo; só em desenvolvimento
 *   pnpm db:semente:salas           só blocos e salas do protótipo; só em desenvolvimento
 *
 * O autor das gravações é o administrador mais antigo que está ativo, ou o
 * login informado em `--autor`. Crie antes o administrador inicial
 * (`pnpm db:administrador`). Na demonstração, a senha dos usuários de exemplo
 * é gerada e mostrada uma vez só.
 */
import { randomBytes } from "node:crypto"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

import { config } from "dotenv"
import { and, asc, eq } from "drizzle-orm"

import { criarBanco } from "../src/client"
import { papel, usuario, usuarioPapel } from "../src/schema"
import { semearSalas } from "../src/seeds/campus"
import { SementeRecusada, semearDemonstracao } from "../src/seeds/demo"
import { gravarPapeisDeReferencia, PAPEL_ADMINISTRADOR } from "../src/seeds/reference"
import { comAutor } from "../src/transaction"

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true })

const { values, positionals } = parseArgs({ options: { autor: { type: "string" } }, allowPositionals: true })
const tipo = positionals[0]
if (tipo !== "referencia" && tipo !== "demonstracao" && tipo !== "salas") {
  console.error("Uso: pnpm db:semente:referencia, pnpm db:semente:demonstracao ou pnpm db:semente:salas [--autor login]")
  process.exit(1)
}
if ((tipo === "demonstracao" || tipo === "salas") && process.env.NODE_ENV === "production") {
  console.error(`A semente de ${tipo === "salas" ? "salas" : "demonstração"} não roda com NODE_ENV=production.`)
  process.exit(1)
}
const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não está definida. Copie o .env.example para .env.")
  process.exit(1)
}

const db = criarBanco(url, { conexoes: 2 })

try {
  const [autor] = values.autor
    ? await db.select({ id: usuario.id, login: usuario.login }).from(usuario).where(eq(usuario.login, values.autor.toLowerCase()))
    : await db
        .select({ id: usuario.id, login: usuario.login })
        .from(usuario)
        .innerJoin(usuarioPapel, eq(usuarioPapel.usuarioId, usuario.id))
        .innerJoin(papel, eq(papel.id, usuarioPapel.papelId))
        .where(and(eq(usuario.ativo, true), eq(papel.nome, PAPEL_ADMINISTRADOR)))
        .orderBy(asc(usuario.id))
        .limit(1)
  if (!autor) throw new SementeRecusada("Nenhum administrador encontrado. Crie antes o administrador inicial: pnpm db:administrador.")

  if (tipo === "referencia") {
    const papeis = await comAutor(db, autor.id, (tx) => gravarPapeisDeReferencia(tx), { detalhe: "Semente de referência" })
    console.log(`Papéis de referência conferidos: ${[...papeis.keys()].join(", ")}. Autor: ${autor.login}.`)
  } else if (tipo === "salas") {
    const { blocos, salas } = await semearSalas(db, autor.id)
    console.log(`Semente de salas gravada: ${blocos} blocos e ${salas} salas. Autor: ${autor.login}.`)
  } else {
    const senha = randomBytes(12).toString("base64url")
    const { contagens, avisos } = await semearDemonstracao(db, autor.id, { senhaDosUsuarios: senha })
    console.log(`Semente de demonstração gravada. Autor: ${autor.login}.`)
    console.log(Object.entries(contagens).map(([tabela, n]) => `  ${tabela}: ${n}`).join("\n"))
    for (const aviso of avisos) console.warn(`Aviso: ${aviso}`)
    console.log(`Senha dos usuários de exemplo: ${senha}`)
    console.log("Guarde a senha agora: ela não aparece de novo.")
  }
} catch (erro) {
  if (erro instanceof SementeRecusada) {
    console.error(erro.message)
    process.exitCode = 1
  } else {
    throw erro
  }
} finally {
  await db.pool.end()
}

/**
 * Sementes do banco (plano do banco, fase 6).
 *
 *   pnpm db:semente:referencia      administrador inicial, papéis e faixas de horário padrão; serve para qualquer ambiente
 *   pnpm db:semente:demonstracao    dados de exemplo do protótipo; só em desenvolvimento
 *   pnpm db:semente:salas           só blocos e salas do protótipo; só em desenvolvimento
 *
 * Num banco sem usuários, a semente cria o administrador inicial (login `admin`)
 * com a senha de `ADMIN_SENHA`, do .env. Troque-a no Perfil depois de entrar. O
 * autor das gravações é o administrador ativo mais antigo. Na demonstração, a
 * senha dos usuários de exemplo é gerada e mostrada uma vez só.
 */
import { randomBytes } from "node:crypto"
import { fileURLToPath } from "node:url"

import { config } from "dotenv"

import { criarBanco } from "../src/client"
import { semearSalas } from "../src/seeds/campus"
import { semearDemonstracao } from "../src/seeds/demo"
import { SementeRecusada } from "../src/seeds/errors"
import { ADMINISTRADOR_INICIAL, semearReferencia } from "../src/seeds/production"
import { UsuarioRecusado } from "../src/users"

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true })

const tipo = process.argv[2]
if (tipo !== "referencia" && tipo !== "demonstracao" && tipo !== "salas") {
  console.error("Uso: pnpm db:semente:referencia, pnpm db:semente:demonstracao ou pnpm db:semente:salas")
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
  const referencia = await semearReferencia(db, { senhaDoAdministrador: process.env.ADMIN_SENHA })
  const { autor } = referencia
  if (referencia.administradorCriado) {
    console.log(`Administrador inicial criado: login ${ADMINISTRADOR_INICIAL.login}, com a senha de ADMIN_SENHA. Troque-a no Perfil depois de entrar.`)
  }
  console.log(`Papéis de referência conferidos: ${referencia.papeis.join(", ")}.`)
  console.log(`Faixas de horário padrão incluídas: ${referencia.faixasIncluidas}. Autor: ${autor.login}.`)

  if (tipo === "salas") {
    const { blocos, salas } = await semearSalas(db, autor.id)
    console.log(`Semente de salas gravada: ${blocos} blocos e ${salas} salas.`)
  } else if (tipo === "demonstracao") {
    const senha = randomBytes(12).toString("base64url")
    const { contagens, avisos } = await semearDemonstracao(db, autor.id, { senhaDosUsuarios: senha })
    console.log("Semente de demonstração gravada.")
    console.log(Object.entries(contagens).map(([tabela, n]) => `  ${tabela}: ${n}`).join("\n"))
    for (const aviso of avisos) console.warn(`Aviso: ${aviso}`)
    console.log(`Senha dos usuários de exemplo: ${senha}`)
    console.log("Guarde a senha agora: ela não aparece de novo.")
  }
} catch (erro) {
  if (erro instanceof SementeRecusada || erro instanceof UsuarioRecusado) {
    console.error(erro.message)
    process.exitCode = 1
  } else {
    throw erro
  }
} finally {
  await db.pool.end()
}

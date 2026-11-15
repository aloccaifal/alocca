/**
 * Cria o primeiro usuário do sistema, com o papel Administrador (B15).
 *
 *   pnpm db:administrador --nome "Paulo Henrique Lima" --login paulo.lima --email paulo.lima@ifal.edu.br
 *
 * A senha é gerada aqui e mostrada uma vez só. Troque-a no Perfil depois de
 * entrar. Só funciona com o banco sem usuários; os próximos são incluídos pela
 * Administração.
 */
import { randomBytes } from "node:crypto"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

import { config } from "dotenv"

import { criarBanco } from "../src/cliente"
import { incluirPrimeiroAdministrador, UsuarioRecusado } from "../src/usuarios"

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true })

const { values } = parseArgs({
  options: { nome: { type: "string" }, login: { type: "string" }, email: { type: "string" } },
})

if (!values.nome || !values.login || !values.email) {
  console.error('Uso: pnpm db:administrador --nome "Nome Completo" --login nome.sobrenome --email nome.sobrenome@ifal.edu.br')
  process.exit(1)
}
const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não está definida. Copie o .env.example para .env.")
  process.exit(1)
}

// 18 bytes viram 24 caracteres em base64url: sem espaço nem símbolo difícil de digitar.
const senha = randomBytes(18).toString("base64url")
const db = criarBanco(url, { conexoes: 1 })

try {
  const { usuario, papel } = await incluirPrimeiroAdministrador(db, {
    nome: values.nome,
    login: values.login,
    email: values.email,
    senha,
  })
  console.log(`Administrador criado: ${usuario.nome} (login ${usuario.login}), papel ${papel.nome}.`)
  console.log(`Senha: ${senha}`)
  console.log("Guarde a senha agora: ela não aparece de novo. Troque-a no Perfil depois de entrar.")
} catch (erro) {
  if (erro instanceof UsuarioRecusado) {
    console.error(erro.message)
    process.exitCode = 1
  } else {
    throw erro
  }
} finally {
  await db.pool.end()
}

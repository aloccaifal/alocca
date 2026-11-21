/**
 * Apoio de testes para os outros pacotes (`@aloca/banco/testes`): um PGlite com
 * as migrações reais e, se pedido, a semente de demonstração.
 *
 * Só para testes. Depende do PGlite, que é dependência de desenvolvimento do banco.
 */
import { incluirPrimeiroAdministrador } from "../src/usuarios"
import { semearDemonstracao } from "../src/sementes/demonstracao"
import { type Banco, bancoDeTeste } from "./apoio"

export { type Banco, bancoDeTeste }

/** Senha dos usuários de teste. Só existe nos bancos em memória dos testes. */
export const SENHA_DE_TESTE = "senha-de-teste"

/**
 * Banco com os dados do protótipo: o administrador inicial (Paulo, com os três
 * papéis de referência) e a semente de demonstração, que inclui os outros
 * usuários de exemplo (Marina com o papel alocação, Joana e Tiago com
 * mapeamento, Rogério inativo).
 */
export async function bancoDeDemonstracao() {
  const banco = await bancoDeTeste()
  const { usuario: administrador } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Paulo Henrique Lima",
    login: "paulo.lima",
    email: "paulo.lima@ifal.edu.br",
    senha: SENHA_DE_TESTE,
  })
  await semearDemonstracao(banco.db, administrador.id, { senhaDosUsuarios: SENHA_DE_TESTE })
  return { ...banco, administradorId: administrador.id }
}

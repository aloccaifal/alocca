/**
 * Apoio de testes para os outros pacotes (`@aloca/database/testing`): um PGlite com
 * as migrações reais e, se pedido, a semente de demonstração.
 *
 * Só para testes. Depende do PGlite, que é dependência de desenvolvimento do banco.
 */
import { incluirPrimeiroAdministrador } from "../src/users"
import { semearDemonstracao } from "../src/seeds/demo"
import { type Banco, bancoDeTeste } from "./support"

export { type Banco, bancoDeTeste }
/** Os dados do protótipo, para conferir as leituras com o que a tela do protótipo mostra. */
export { type DadosDoPrototipo, lerDadosDoPrototipo, type TurnoDoPrototipo } from "../src/seeds/prototype"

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

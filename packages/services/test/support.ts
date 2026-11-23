/**
 * Apoio dos testes dos serviços: o banco com a semente de demonstração e o
 * contexto de cada usuário de exemplo.
 */
import { type Executor, schema } from "@aloca/database"
import { bancoDeDemonstracao } from "@aloca/database/testing"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, expect, vi } from "vitest"

import { type Contexto, criarContexto } from "../src/context"
import { ErroDoServico, type TipoDeErro } from "../src/errors"

/**
 * Usuários da semente de demonstração:
 * - `paulo.lima`: os três papéis de referência (altera tudo);
 * - `marina.costa`: alocação (altera semestres, cadastros, horário, alocação,
 *   reservas e mapa; consulta vistoria; sem acesso à Administração);
 * - `joana.prado`: mapeamento (altera cadastros e vistoria; consulta o resto,
 *   menos a Administração);
 * - `rogerio.alves`: mapeamento, inativo.
 */
export type LoginDeExemplo = "paulo.lima" | "marina.costa" | "joana.prado" | "tiago.ramos" | "rogerio.alves"

const DESFAZER = Symbol("desfazer")

/**
 * Prepara o banco do arquivo de teste: um PGlite com as migrações e a semente de
 * demonstração, criado uma vez. Cada chamada de `emTransacao` roda numa
 * transação desfeita no fim, então os testes não dependem da ordem.
 *
 * Os serviços abrem as próprias transações (`comAutor`). Dentro de
 * `emTransacao`, elas viram pontos de salvamento da transação do teste.
 */
export function usarBancoDeDemonstracao() {
  let banco: Awaited<ReturnType<typeof bancoDeDemonstracao>>

  beforeAll(async () => {
    banco = await bancoDeDemonstracao()
  })
  afterAll(async () => {
    await banco?.cliente.close()
  })

  /** Roda `testar` numa transação que é desfeita no fim, e devolve o que ele devolveu. */
  async function emTransacao<T>(testar: (db: Executor) => Promise<T>): Promise<T> {
    let resultado: T | undefined
    try {
      await banco.db.transaction(async (tx) => {
        resultado = await testar(tx)
        throw DESFAZER
      })
    } catch (erro) {
      if (erro !== DESFAZER) throw erro
    }
    return resultado as T
  }

  /** Contexto do usuário de exemplo, como a sessão montaria. */
  async function contextoDe(db: Executor, login: LoginDeExemplo): Promise<Contexto> {
    const [usuario] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.login, login))
    if (!usuario) throw new Error(`Usuário de exemplo não encontrado: ${login}`)
    return criarContexto(db, usuario.id)
  }

  return {
    emTransacao,
    contextoDe,
    get administradorId() {
      return banco.administradorId
    },
  }
}

/** O hoje dos testes que dependem da data: o 2026.1 já terminou e o 2026.2 ainda está em preparação. */
export const HOJE_DOS_TESTES = "2026-11-22"

/**
 * Fixa o hoje do arquivo de teste ao meio-dia de `HOJE_DOS_TESTES`, no fuso do
 * campus: as regras de data passada (RN56) dão o mesmo resultado em qualquer dia.
 * Só o `Date` é trocado; os temporizadores seguem os de verdade.
 */
export function fixarHoje(data = HOJE_DOS_TESTES) {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${data}T12:00:00-03:00`) })
  })
  afterAll(() => {
    vi.useRealTimers()
  })
}

/** Confere que a promessa falha com um erro do serviço do tipo pedido, e o devolve. */
export async function recusa(promessa: Promise<unknown>, tipo: TipoDeErro): Promise<ErroDoServico> {
  const erro = await promessa.then(
    () => {
      throw new Error(`Era esperada a recusa "${tipo}", mas a operação passou.`)
    },
    (e: unknown) => e,
  )
  expect(erro).toBeInstanceOf(ErroDoServico)
  expect((erro as ErroDoServico).tipo).toBe(tipo)
  return erro as ErroDoServico
}

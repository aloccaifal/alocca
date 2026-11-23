/**
 * Gravação no banco (plano do banco, D6).
 *
 * Toda gravação passa por `comAutor`, porque o gatilho de histórico recusa a
 * que não diz quem gravou (RNF013). A gravação que põe uso numa sala segue
 * este caminho, dentro do `comAutor`:
 *
 * 1. `travarSalas` com todas as salas envolvidas;
 * 2. `conferirConflito` para cada sala e data;
 * 3. a gravação.
 *
 * A trava faz a segunda gravação na mesma sala esperar a primeira terminar.
 * Assim, ela confere o conflito já vendo o que a primeira gravou (RN31, RNF012).
 * Sem a trava, as duas conferem ao mesmo tempo, não veem conflito e gravam.
 *
 * ```ts
 * await comAutor(banco(), usuarioId, async (tx) => {
 *   await travarSalas(tx, [salaId])
 *   await conferirConflito(tx, { salaId, data, faixaIds })
 *   await tx.insert(reserva).values(...)
 * })
 * ```
 */
import { inArray, sql } from "drizzle-orm"

import { type TipoDeUso, type UsoDaSala, usosDaSala } from "./queries"
import { sala } from "./schema"
import { conferirData, type Data, type Executor, type Transacao } from "./types"

export interface OpcoesDoAutor {
  /**
   * Texto livre que vai para `registro_historico.detalhe`, como "Importação da
   * versão 3 do horário". Numa transação aninhada sem detalhe, vale o da
   * transação de fora: as gravações de uma importação levam o detalhe dela. Ao
   * terminar, a aninhada devolve o detalhe de fora.
   */
  detalhe?: string
}

/**
 * Abre uma transação com o autor das gravações (`app.usuario_id`), que o
 * gatilho de histórico grava em cada linha alterada. O autor vale só dentro da
 * transação. Se `gravar` lançar erro, nada é gravado.
 */
export async function comAutor<T>(
  db: Executor,
  usuarioId: number,
  gravar: (tx: Transacao) => Promise<T>,
  opcoes: OpcoesDoAutor = {},
): Promise<T> {
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new TypeError(`autor inválido: ${usuarioId}. Informe o id do usuário que está gravando.`)
  }
  return db.transaction(async (tx) => {
    // O detalhe de fora: vale para esta gravação sem detalhe próprio. Fora de qualquer
    // transação, o valor local já voltou a vazio.
    const deFora: { rows: { detalhe: string | null }[] } = await tx.execute(sql`select current_setting('app.detalhe', true) as detalhe`)
    const detalheDeFora = deFora.rows[0]?.detalhe ?? ""
    await tx.execute(sql`select set_config('app.usuario_id', ${String(usuarioId)}, true)`)
    await tx.execute(sql`select set_config('app.detalhe', ${opcoes.detalhe ?? detalheDeFora}, true)`)
    const resultado = await gravar(tx)
    // O ponto de salvamento liberado mantém o valor local: o detalhe de fora volta aqui,
    // para a gravação irmã seguinte, na mesma transação, não herdar o desta.
    await tx.execute(sql`select set_config('app.detalhe', ${detalheDeFora}, true)`)
    return resultado
  })
}

/** A sala pedida não existe. */
export class SalaInexistente extends Error {
  constructor(readonly salaIds: number[]) {
    super(`Sala inexistente: ${salaIds.join(", ")}`)
    this.name = "SalaInexistente"
  }
}

/**
 * Trava as salas até o fim da transação (`select ... for update`), sempre em
 * ordem de id. A ordem fixa evita o impasse de duas gravações que travam as
 * mesmas salas em ordens diferentes, uma esperando a outra. Devolve os ids
 * travados, em ordem.
 */
export async function travarSalas(tx: Transacao, salaIds: readonly number[]): Promise<number[]> {
  const ids = [...new Set(salaIds)].sort((a, b) => a - b)
  if (ids.length === 0) return []
  const travadas = await tx.select({ id: sala.id }).from(sala).where(inArray(sala.id, ids)).orderBy(sala.id).for("update")
  const encontradas = new Set(travadas.map((s) => s.id))
  const faltam = ids.filter((id) => !encontradas.has(id))
  if (faltam.length > 0) throw new SalaInexistente(faltam)
  return ids
}

/** Uso que já está na sala e impede o novo (glossário: Conflito). */
export class ConflitoDeUso extends Error {
  readonly regra = "RN31"
  /** `conflitos` diz quais usos impedem, para a tela mostrar. */
  constructor(readonly conflitos: UsoDaSala[]) {
    super("A sala já tem uso nessa data e faixa de horário. Escolha outra sala ou outra faixa (RN31).")
    this.name = "ConflitoDeUso"
  }
}

export interface UsoPretendido {
  salaId: number
  data: Data
  faixaIds: readonly number[]
  /**
   * Usos que não contam como conflito: os do próprio registro que está sendo
   * alterado, como a reserva que muda de faixa.
   */
  ignorar?: readonly { tipo: TipoDeUso; referenciaId: number }[]
}

/**
 * Confere se a sala está livre na data e nas faixas pedidas, pela função
 * `uso_da_sala`. Lança `ConflitoDeUso` com os usos que impedem. Para valer,
 * rode depois de `travarSalas`, na mesma transação.
 */
export async function conferirConflito(tx: Transacao, pretendido: UsoPretendido): Promise<void> {
  conferirData(pretendido.data)
  const faixas = new Set(pretendido.faixaIds)
  const ignorados = new Set((pretendido.ignorar ?? []).map((u) => `${u.tipo}:${u.referenciaId}`))
  const usos = await usosDaSala(tx, pretendido.salaId, pretendido.data, pretendido.data)
  const conflitos = usos.filter((u) => faixas.has(u.faixaHorarioId) && !ignorados.has(`${u.tipo}:${u.referenciaId}`))
  if (conflitos.length > 0) throw new ConflitoDeUso(conflitos)
}

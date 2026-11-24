/**
 * Limite da sobra de cadeiras (RF052, RN26).
 *
 * A turma tem sobra de cadeiras quando a quantidade de alunos considerada fica abaixo deste
 * percentual da capacidade da sala. O valor fica em `configuracao`, uma linha só, e vale para todo
 * o sistema: as sugestões, as pendências e o uso e aproveitamento leem dele.
 */
import { comAutor, schema } from "@aloca/database"
import { alocacao as c, nada } from "@aloca/contracts"

import { alteracao, consulta } from "../operation"

/** Sem a linha de configuração, vale o padrão do banco (0,50). */
const PADRAO = 0.5

const emPercentual = (limite: number) => Math.round(limite * 100)

export const limiteDaSobra = consulta({
  area: "alocacao",
  entrada: nada,
  async executar(ctx): Promise<c.LimiteDaSobra> {
    const [config] = await ctx.db.select({ limite: schema.configuracao.limiteSobraCadeiras }).from(schema.configuracao)
    return { percentual: emPercentual(config?.limite ?? PADRAO) }
  },
})

export const alterarLimiteDaSobra = alteracao({
  area: "alocacao",
  entrada: c.alterarLimiteDaSobra,
  async executar(ctx, { percentual }): Promise<c.LimiteDaSobra> {
    const limite = percentual / 100
    const [linha] = await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx
        .insert(schema.configuracao)
        .values({ id: true, limiteSobraCadeiras: limite })
        .onConflictDoUpdate({ target: schema.configuracao.id, set: { limiteSobraCadeiras: limite } })
        .returning({ limite: schema.configuracao.limiteSobraCadeiras }),
    )
    return { percentual: emPercentual(linha.limite) }
  },
})

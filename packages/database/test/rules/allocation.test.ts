/** Regras do banco na área 4, Alocação: vigência da sala de cada aula, trava das salas e configuração. */
import { describe, expect, it } from "vitest"

import { usarBancoDeExemplo } from "./example"

const db = usarBancoDeExemplo()

const usoNaData = (sala: number, data: string) =>
  db.linhas(`select tipo from uso_da_sala(${sala}, '${data}', '${data}') order by tipo`)

describe("alocação", () => {
  it("RN23: a mesma sala não se repete na aula em vigências que se cruzam", async () => {
    await db.recusa(
      `insert into alocacao (aula_id, sala_id, origem, vigente_desde, confirmada_por)
       values (1, 3, 'ajuste_disciplina', '2026-03-01', 1)`,
      "alocacao_aula_id_sala_id_daterange_excl",
    )
  })

  it("RN23: troca de sala a partir de 15/04 mantém a sala anterior nas datas anteriores", async () => {
    await db.exec(`update alocacao set vigente_ate = '2026-04-14' where id = 1;
                   insert into alocacao (aula_id, sala_id, origem, vigente_desde, confirmada_por)
                   values (1, 2, 'sala_referencia', '2026-04-15', 1)`)

    expect(await usoNaData(3, "2026-04-08")).toEqual([{ tipo: "aula" }]) // BPRI-1-24 antes da troca
    expect(await usoNaData(3, "2026-04-22")).toEqual([]) // BPRI-1-24 depois da troca
    expect(await usoNaData(2, "2026-04-22")).toEqual([{ tipo: "aula" }]) // BPRI-1-11 depois da troca
  })

  it("turma dividida em dois laboratórios: duas salas na mesma aula são aceitas", async () => {
    await db.exec(`insert into alocacao (aula_id, sala_id, origem, vigente_desde, confirmada_por)
                   values (1, 2, 'horario_oficial', '2026-02-09', 1)`)
  })

  it("RNF012: a trava das salas, em ordem de id, é aceita pelo banco", async () => {
    const travadas = await db.linhas(`select id from sala where id = any(array[3, 1]) order by id for update`)
    expect(travadas).toEqual([{ id: 1 }, { id: 3 }])
  })
})

describe("configuração", () => {
  it("tem uma linha só, com o limite de sobra entre 10% e 90% (RN26)", async () => {
    await db.recusa(`insert into configuracao (limite_sobra_cadeiras) values (0.4)`, "configuracao_pkey")
    await db.recusa(`update configuracao set limite_sobra_cadeiras = 0.95`, "configuracao_limite_sobra_cadeiras_check")
  })
})

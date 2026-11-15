/** Regras do banco na área 7, Acesso e histórico: autor de cada gravação (RNF013, B15) e usuários. */
import { describe, expect, it } from "vitest"

import { incluirReserva, usarBancoDeExemplo } from "./exemplo"

const db = usarBancoDeExemplo()

/** Apaga o autor até o fim do teste (a transação desfaz a troca). */
const semAutor = () => db.exec(`select set_config('app.usuario_id', '', false)`)

describe("histórico", () => {
  it("toda inclusão fica registrada com o usuário", async () => {
    const reserva = await incluirReserva(db)
    expect(
      await db.linhas(`select usuario_id, acao from registro_historico
                        where entidade = 'reserva' and registro_id = '${reserva}' order by id`),
    ).toEqual([{ usuario_id: 1, acao: "inclusao" }])
  })

  it("a chave composta vira texto unido por dois-pontos", async () => {
    const reserva = await incluirReserva(db, { faixas: [2] })
    expect(
      await db.valor(`select count(*)::int from registro_historico
                       where entidade = 'reserva_faixa' and registro_id = '${reserva}:2'`),
    ).toBe(1)
  })

  it("a alteração guarda a linha antes e depois", async () => {
    const reserva = await incluirReserva(db)
    await db.exec(`update reserva set situacao = 'cancelada', motivo_cancelamento = 'Evento adiado',
                     cancelada_em = now(), cancelada_por = 1 where id = ${reserva}`)
    expect(
      await db.valor(`select (antes->>'situacao') || ' -> ' || (depois->>'situacao') from registro_historico
                       where entidade = 'reserva' and registro_id = '${reserva}' and acao = 'alteracao'`),
    ).toBe("ativa -> cancelada")
  })

  it("a alteração sem usuário informado é recusada", async () => {
    await semAutor()
    await db.recusa(`update sala set andar = 2 where id = 1`, "sem usuário")
  })

  it("B15: a autenticação alterando o próprio usuário sem autor registra o próprio usuário", async () => {
    await semAutor()
    await db.exec(`update usuario set email_verificado = true where id = 1`)
    expect(
      await db.linhas(`select usuario_id, acao from registro_historico
                        where entidade = 'usuario' and registro_id = '1' order by id desc limit 1`),
    ).toEqual([{ usuario_id: 1, acao: "alteracao" }])
  })

  it("B15: a inclusão de usuário sem autor é recusada (só pela Administração)", async () => {
    await semAutor()
    await db.recusa(
      `insert into usuario (nome, login, email) values ('Ana Souza', 'ana.souza', 'ana.souza@ifal.edu.br')`,
      "sem usuário",
    )
  })

  it("atualizado_em muda na alteração", async () => {
    const antes = await db.valor(`select atualizado_em from bloco where id = 1`)
    await db.exec(`update bloco set nome = 'Bloco Principal' where id = 1`)
    // O gatilho grava now(), o início desta transação, que é depois da carga dos dados.
    expect(await db.valor(`select atualizado_em = now() from bloco where id = 1`)).toBe(true)
    expect(await db.valor(`select atualizado_em from bloco where id = 1`)).not.toEqual(antes)
  })
})

describe("usuário", () => {
  it("o e-mail é único sem diferenciar maiúsculas", async () => {
    await db.recusa(
      `insert into usuario (nome, login, email) values ('Outro', 'outro', 'Paulo.Lima@IFAL.edu.br')`,
      "usuario_email",
    )
  })
})

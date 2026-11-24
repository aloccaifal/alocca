/**
 * Anexo de autorização da reserva (UC34; RF081; RN56; RNF015; A9): anexar,
 * baixar, trocar e tirar, na data ou na série; o tipo pelo conteúdo; o
 * arquivo antigo apagado só quando nenhuma reserva o usa mais.
 */
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { type Executor, schema } from "@aloca/database"
import { documentos as d } from "@aloca/contracts"
import { and, eq, lt } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

import { anexarArquivo, formatoDoAnexo, lerAnexo, removerAnexo } from "../../src/availability/attachments"
import { cancelarReserva, detalharReserva, registrarReserva } from "../../src/availability/bookings"
import type { Contexto } from "../../src/context"
import type { EntradaInvalida } from "../../src/errors"
import { armazenamentoEmDisco } from "../../src/files/storage"
import { armazenamentoEmMemoria, comArquivos, PDF, PNG } from "../files-support"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

const QUARTA = "2026-11-25"

async function idDaSala(db: Executor, codigo: string) {
  const [linha] = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, codigo))
  return linha.id
}

/** As faixas da manhã do 2026.2, pela ordem. */
async function faixasDaManha(db: Executor, ordens: number[]) {
  const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, "2026.2"))
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestre.id), eq(schema.faixaHorario.turnoId, 1)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

const dados = { responsavelNome: "Coordenação de Informática", responsavelVinculo: "setor do campus", finalidade: "evento" as const, participantesPrevistos: 20 }

async function reservar(ctx: Contexto, db: Executor, quando: Parameters<typeof registrarReserva>[1]["quando"]) {
  const { reservas } = await registrarReserva(ctx, { salaId: await idDaSala(db, "BINF-1-07"), faixaIds: await faixasDaManha(db, [1, 2]), quando, ...dados, confirmarCapacidade: true })
  return reservas
}

async function caminhoDe(db: Executor, reservaId: number) {
  const [linha] = await db.select({ caminho: schema.reserva.autorizacaoArquivo }).from(schema.reserva).where(eq(schema.reserva.id, reservaId))
  return linha.caminho
}

describe("anexar e baixar a autorização (RF081)", () => {
  it("attaches a PDF to the booking, shows it as attached and downloads the same bytes", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      expect(reserva.autorizacaoAnexada).toBe(false)

      const gravado = await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      expect(gravado).toEqual({ reservaIds: [reserva.id], tipo: "application/pdf", tamanho: PDF.byteLength })
      expect((await detalharReserva(ctx, { id: reserva.id })).autorizacaoAnexada).toBe(true)

      // O banco guarda só o caminho, com nome aleatório e a extensão do conteúdo (B13, RNF015).
      const caminho = await caminhoDe(db, reserva.id)
      expect(caminho).toMatch(/^reservas\/[0-9a-f-]{36}\.pdf$/)
      expect([...ctx.arquivos.arquivos.keys()]).toEqual([caminho])

      const anexo = await lerAnexo(ctx, { reservaId: reserva.id })
      expect(anexo).toMatchObject({ nome: `autorizacao_reserva_${reserva.id}.pdf`, tipo: "application/pdf" })
      expect(Buffer.compare(anexo.conteudo, PDF)).toBe(0)
    })
  })

  it("accepts the File the form sends, and a photo of the document", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      const gravado = await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: new File([PNG], "oficio.pdf", { type: "application/pdf" }) })
      // O tipo vem do conteúdo, não do nome nem do tipo que o navegador informa.
      expect(gravado.tipo).toBe("image/png")
      expect((await lerAnexo(ctx, { reservaId: reserva.id })).nome).toBe(`autorizacao_reserva_${reserva.id}.png`)
    })
  })

  it("replaces the attachment and deletes the old file", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      const antigo = await caminhoDe(db, reserva.id)
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PNG })
      const novo = await caminhoDe(db, reserva.id)
      expect(novo).not.toBe(antigo)
      expect([...ctx.arquivos.arquivos.keys()]).toEqual([novo])
    })
  })

  it("keeps the change when deleting the old file fails, leaving the file for the log", async () => {
    await emTransacao(async (db) => {
      const arquivos = armazenamentoEmMemoria()
      const ctx = comArquivos(await contextoDe(db, "marina.costa"), arquivos)
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      const antigo = (await caminhoDe(db, reserva.id))!
      arquivos.apagar = async () => {
        throw new Error("disco cheio")
      }
      const erro = vi.spyOn(console, "error").mockImplementation(() => {})
      try {
        await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PNG })
        expect(await caminhoDe(db, reserva.id)).toMatch(/\.png$/)
        await removerAnexo(ctx, { reservaId: reserva.id })
        expect(await caminhoDe(db, reserva.id)).toBeNull()
        expect(erro).toHaveBeenCalledWith(`Anexo sem reserva não foi apagado: ${antigo}`, expect.any(Error))
      } finally {
        erro.mockRestore()
      }
    })
  })

  it("removes the attachment and its file", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      expect(await removerAnexo(ctx, { reservaId: reserva.id })).toEqual({ reservaIds: [reserva.id] })
      expect(await caminhoDe(db, reserva.id)).toBeNull()
      expect(ctx.arquivos.arquivos.size).toBe(0)
      await recusa(removerAnexo(ctx, { reservaId: reserva.id }), "regra")
      await recusa(lerAnexo(ctx, { reservaId: reserva.id }), "nao_encontrado")
    })
  })

  it("records who attached it in the history (RNF013)", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      const h = schema.registroHistorico
      const linhas = await db
        .select({ detalhe: h.detalhe, usuarioId: h.usuarioId })
        .from(h)
        .where(and(eq(h.entidade, "reserva"), eq(h.registroId, String(reserva.id))))
        .orderBy(h.id)
      expect(linhas.at(-1)).toEqual({ detalhe: "Autorização anexada à reserva de 25/11/2026", usuarioId: ctx.usuario.id })
    })
  })
})

describe("anexo na série", () => {
  it("attaches one file to the whole series from today on, and deletes it only when no booking uses it", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const reservas = await reservar(ctx, db, { repeticao: "toda_semana", de: QUARTA, ate: "2026-12-09" })
      expect(reservas).toHaveLength(3)

      const gravado = await anexarArquivo(ctx, { reservaId: reservas[1].id, arquivo: PDF, escopo: "serie" })
      expect(gravado.reservaIds).toEqual(reservas.map((r) => r.id))
      const caminho = await caminhoDe(db, reservas[0].id)
      expect(await Promise.all(reservas.map((r) => caminhoDe(db, r.id)))).toEqual([caminho, caminho, caminho])
      expect(ctx.arquivos.arquivos.size).toBe(1)

      // Tirar de uma data não apaga o arquivo das outras; a reserva continua na série.
      await removerAnexo(ctx, { reservaId: reservas[0].id })
      expect(ctx.arquivos.arquivos.size).toBe(1)
      expect((await detalharReserva(ctx, { id: reservas[0].id })).serie?.id).toBe(reservas[1].serie!.id)

      await removerAnexo(ctx, { reservaId: reservas[1].id, escopo: "serie" })
      expect(await Promise.all(reservas.map((r) => caminhoDe(db, r.id)))).toEqual([null, null, null])
      expect(ctx.arquivos.arquivos.size).toBe(0)
    })
  })

  it("refuses the series scope for a single booking", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await recusa(anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF, escopo: "serie" }), "regra")
      // O arquivo gravado antes da recusa foi apagado.
      expect(ctx.arquivos.arquivos.size).toBe(0)
    })
  })
})

describe("regras do anexo (RN41, RN56)", () => {
  it("refuses a cancelled booking, without leaving a file behind, but still downloads its attachment", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      await cancelarReserva(ctx, { id: reserva.id, motivo: "Evento adiado" })
      const erro = await recusa(anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PNG }), "regra")
      expect(erro.regra).toBe("RN41")
      await recusa(removerAnexo(ctx, { reservaId: reserva.id }), "regra")
      expect(ctx.arquivos.arquivos.size).toBe(1)
      expect((await lerAnexo(ctx, { reservaId: reserva.id })).tipo).toBe("application/pdf")
    })
  })

  it("refuses a booking whose date has passed (RN56)", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [passada] = await db
        .select({ id: schema.reserva.id })
        .from(schema.reserva)
        .where(and(lt(schema.reserva.data, "2026-11-22"), eq(schema.reserva.situacao, "ativa")))
        .limit(1)
      const erro = await recusa(anexarArquivo(ctx, { reservaId: passada.id, arquivo: PDF }), "regra")
      expect(erro.regra).toBe("RN56")
      expect(ctx.arquivos.arquivos.size).toBe(0)
    })
  })

  it("says when the booking or its file is missing", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      await recusa(anexarArquivo(ctx, { reservaId: 999_999, arquivo: PDF }), "nao_encontrado")
      await recusa(lerAnexo(ctx, { reservaId: 999_999 }), "nao_encontrado")
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      await recusa(lerAnexo(ctx, { reservaId: reserva.id }), "nao_encontrado")
      await anexarArquivo(ctx, { reservaId: reserva.id, arquivo: PDF })
      ctx.arquivos.arquivos.clear()
      const erro = await recusa(lerAnexo(ctx, { reservaId: reserva.id }), "nao_encontrado")
      expect(erro.message).toContain("não foi encontrado no servidor")
    })
  })
})

describe("entrada do anexo", () => {
  it("refuses a file that is not PDF, PNG nor JPG, whatever its name", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const [reserva] = await reservar(ctx, db, { repeticao: "uma_data", data: QUARTA })
      const texto = new File(["<html>autorização</html>"], "autorizacao.pdf", { type: "application/pdf" })
      const erro = (await recusa(anexarArquivo(ctx, { reservaId: reserva.id, arquivo: texto }), "entrada_invalida")) as EntradaInvalida
      expect(erro.campos.arquivo[0]).toContain("não é PDF, PNG nem JPG")
      expect(ctx.arquivos.arquivos.size).toBe(0)
    })
  })

  it("refuses an empty file, one above 10 MB and a missing booking id", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const vazio = (await recusa(anexarArquivo(ctx, { reservaId: 1, arquivo: Buffer.alloc(0) }), "entrada_invalida")) as EntradaInvalida
      expect(vazio.campos.arquivo).toEqual(["O arquivo está vazio."])
      const grande = Buffer.concat([PDF, Buffer.alloc(d.TAMANHO_MAXIMO_DO_ANEXO)])
      const erro = (await recusa(anexarArquivo(ctx, { reservaId: 1, arquivo: grande }), "entrada_invalida")) as EntradaInvalida
      expect(erro.campos.arquivo[0]).toContain("10 MB")
      const semId = (await recusa(anexarArquivo(ctx, { arquivo: PDF } as never), "entrada_invalida")) as EntradaInvalida
      expect(Object.keys(semId.campos)).toEqual(["reservaId"])
      await recusa(lerAnexo(ctx, { reservaId: "1" } as never), "entrada_invalida")
      await recusa(removerAnexo(ctx, { reservaId: 1, escopo: "tudo" } as never), "entrada_invalida")
    })
  })

  it("recognizes the formats by their first bytes", () => {
    expect(formatoDoAnexo(PDF)).toBe("pdf")
    expect(formatoDoAnexo(PNG)).toBe("png")
    expect(formatoDoAnexo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg")
    expect(formatoDoAnexo(new TextEncoder().encode("%PDX"))).toBeNull()
  })
})

describe("permissão do anexo (RN45)", () => {
  it("lets whoever only reads bookings download, but not attach nor remove", async () => {
    await emTransacao(async (db) => {
      const arquivos = armazenamentoEmMemoria()
      const marina = comArquivos(await contextoDe(db, "marina.costa"), arquivos)
      const [reserva] = await reservar(marina, db, { repeticao: "uma_data", data: QUARTA })
      await anexarArquivo(marina, { reservaId: reserva.id, arquivo: PDF })

      const joana = comArquivos(await contextoDe(db, "joana.prado"), arquivos)
      await recusa(anexarArquivo(joana, { reservaId: reserva.id, arquivo: PNG }), "sem_permissao")
      await recusa(removerAnexo(joana, { reservaId: reserva.id }), "sem_permissao")
      expect((await lerAnexo(joana, { reservaId: reserva.id })).tipo).toBe("application/pdf")

      const semAcesso = { ...joana, permissoes: { ...joana.permissoes, disponibilidade_e_reservas: "sem_acesso" as const } }
      await recusa(lerAnexo(semAcesso, { reservaId: reserva.id }), "sem_permissao")
    })
  })
})

describe("armazenamento em disco (A9)", () => {
  it("writes, reads and deletes inside its folder, never overwrites and refuses paths outside it", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "aloca-arquivos-"))
    try {
      const disco = armazenamentoEmDisco(pasta)
      await disco.gravar("reservas/a.pdf", PDF)
      expect(await readdir(join(pasta, "reservas"))).toEqual(["a.pdf"])
      expect(Buffer.compare((await disco.ler("reservas/a.pdf"))!, PDF)).toBe(0)
      await expect(disco.gravar("reservas/a.pdf", PNG)).rejects.toThrow()
      expect(await disco.ler("reservas/b.pdf")).toBeNull()
      await disco.apagar("reservas/a.pdf")
      await disco.apagar("reservas/a.pdf")
      expect(await disco.ler("reservas/a.pdf")).toBeNull()
      for (const fora of ["../fora.pdf", "reservas/../../fora.pdf", join(pasta, "x.pdf"), ""]) {
        await expect(disco.gravar(fora, PDF)).rejects.toThrow("Caminho de arquivo inválido")
      }
    } finally {
      await rm(pasta, { recursive: true, force: true })
    }
  })
})

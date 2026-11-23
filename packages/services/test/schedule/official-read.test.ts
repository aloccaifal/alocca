import { comAutor, schema } from "@aloca/database"
import { sql } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { afterEach, vi } from "vitest"

import { importarHorarioOficial } from "../../src/schedule/official-import"
import { lerHorarioOficial, listarVersoesDoHorario } from "../../src/schedule/official-read"
import { usarBancoDeDemonstracao } from "../support"
import { horarioBase, linha, payload, relogio } from "./helpers"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

afterEach(() => {
  vi.useRealTimers()
})

describe("lerHorarioOficial", () => {
  it("depois de reimportar, lê só o que vale hoje", async () => {
    relogio("2026-10-01")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const trocada = horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, dia: "Quinta" as const } : l))
      await importarHorarioOficial(ctx, payload(trocada, { valeAPartirDe: "2026-09-01" }))
      const lido = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      expect(lido.lessons.filter((l) => l.disciplina === "Física").map((l) => l.dia)).toEqual(["Quinta"])
      expect(lido.versao).toBe(2)
    })
  })

  it("sem versão importada, as aulas feitas à mão aparecem, com a versão nula", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      // Todas viram à mão e a versão sai: o semestre fica com aulas e sem versão nenhuma.
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.aula).set({ versaoHorarioId: null })
        await tx.execute(sql`delete from versao_horario`)
      })
      const lido = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      expect(lido.versao).toBeNull()
      expect(lido.arquivo).toBeNull()
      expect(lido.lessons.length).toBeGreaterThan(0)
    })
  })

  it("aula de duas faixas sai como duas linhas", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const lido = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      const mat = lido.lessons.filter((l) => l.disciplina === "Matemática")
      expect(mat.map((l) => [l.schoolClass, l.turno, l.dia, l.order, l.docente])).toEqual([
        ["941A", "Manhã", "Segunda", 1, "Sílvia Moura"],
        ["941A", "Manhã", "Segunda", 2, "Sílvia Moura"],
      ])
      expect(lido.classes.map((c) => c.codigo).sort()).toEqual(["941A", "941B"])
    })
  })

  it("docente de outro semestre não aparece", async () => {
    relogio("2026-03-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const outroSemestre = payload(
        [linha({ docente: "Outro Professor" })],
        { semesterCode: "2026.1", semesterStart: "2026-02-09", semesterEnd: "2026-07-10", escopo: "parcial" },
      )
      await importarHorarioOficial(ctx, outroSemestre)
      const lido = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      expect(new Set(lido.lessons.filter((l) => l.disciplina === "Matemática").map((l) => l.docente))).toEqual(new Set(["Sílvia Moura"]))
    })
  })

  it("versões em ordem da mais nova", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      await importarHorarioOficial(ctx, payload(horarioBase(), { arquivo: "v2.pdf" }))
      const versoes = await listarVersoesDoHorario(ctx, { semestre: "2026.2" })
      expect(versoes.map((v) => [v.versionNumber, v.arquivo])).toEqual([
        [2, "v2.pdf"],
        [1, "horario_2026.2.pdf"],
      ])
    })
  })
})

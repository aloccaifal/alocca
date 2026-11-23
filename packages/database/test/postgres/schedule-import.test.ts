/**
 * Persistência da importação do horário oficial, no PostgreSQL do Docker: a escrita cruza nove tabelas
 * (curso, turma, disciplina, docente, disciplina_turma, disciplina_turma_docente, faixa_horario, aula,
 * aula_faixa) e a leitura tem que devolver o que entrou. Roda com `pnpm test:banco:postgres`; sem o
 * banco, pula. Cria banco temporário e não toca no `aloca`.
 */
import { fileURLToPath } from "node:url"

import { config } from "dotenv"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { type BancoDoApp, criarBanco } from "../../src/client"
import { readOfficialSchedule, className, recordOfficialImport } from "../../src/schedule"
import { DADOS_DE_EXEMPLO } from "../rules/example"

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true })
const APP_URL = new URL(process.env.DATABASE_URL ?? "postgres://aloca:aloca@localhost:5432/aloca")
const TEMPORARY_NAME = `aloca_import_${process.pid}_${Date.now()}`
const databaseUrl = (name: string) => Object.assign(new URL(APP_URL), { pathname: `/${name}` }).toString()

async function postgresAvailable() {
  const client = new Client({ connectionString: databaseUrl("postgres"), connectionTimeoutMillis: 2_000 })
  try {
    await client.connect()
    return true
  } catch {
    return false
  } finally {
    await client.end().catch(() => {})
  }
}

const available = await postgresAvailable()
if (!available) console.warn("PostgreSQL fora do ar: a persistência da importação não foi testada.")

async function onServer(command: string) {
  const client = new Client({ connectionString: databaseUrl("postgres") })
  await client.connect()
  try {
    await client.query(command)
  } finally {
    await client.end()
  }
}

const SEMESTER = {
  semesterCode: "2026.1",
  semesterStart: "2026-02-09",
  semesterEnd: "2026-07-10",
  arquivo: "HORARIO_2026.1.pdf",
  formato: "pdf" as const,
}

const baseLesson = {
  courseAcronym: "EDI",
  courseName: "Edificações",
  nivel: "Técnico integrado",
  inicio: "07:00",
  fim: "07:50",
}

describe.skipIf(!available)("persistência da importação do horário", () => {
  let db: BancoDoApp

  beforeAll(async () => {
    await onServer(`create database ${TEMPORARY_NAME}`)
    db = criarBanco(databaseUrl(TEMPORARY_NAME), { conexoes: 4 })
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) })
    await db.pool.query(DADOS_DE_EXEMPLO)
  })

  afterAll(async () => {
    await db?.pool.end()
    await onServer(`drop database if exists ${TEMPORARY_NAME} with (force)`)
  })

  it("grava a cadeia inteira e lê de volta a mesma grade", async () => {
    const result = await recordOfficialImport(db, 1, {
      ...SEMESTER,
      lessons: [
        { ...baseLesson, schoolClass: "211C", turno: "Manhã", dia: "Segunda", order: 1, disciplina: "MATEMÁTICA", docente: "Luiz Galdino", lab: null },
        { ...baseLesson, schoolClass: "211C", turno: "Tarde", dia: "Segunda", order: 1, disciplina: "MATEMÁTICA", docente: "Luiz Galdino", lab: null },
        { ...baseLesson, schoolClass: "211C", turno: "Manhã", dia: "Terça", order: 2, inicio: "08:00", fim: "08:50", disciplina: "DESENHO ARQUITETÔNICO I", docente: "Maria Regina", lab: "LAB. DESENHO 2" },
      ],
    })
    expect(result).toEqual({ versao: 1, classes: 2, lessons: 3 })

    const parsed = await readOfficialSchedule(db, "2026.1")
    expect(parsed.versao).toBe(1)
    expect(parsed.arquivo).toBe("HORARIO_2026.1.pdf")
    // O mesmo código nos dois turnos sobrevive: é isso que turma.nome único no semestre exige.
    expect(parsed.classes.map((t) => `${t.codigo} ${t.turno}`).sort()).toEqual(["211C Manhã", "211C Tarde"])
    expect(parsed.lessons).toHaveLength(3)
    const drawing = parsed.lessons.find((a) => a.disciplina === "DESENHO ARQUITETÔNICO I")
    expect(drawing).toMatchObject({ turno: "Manhã", dia: "Terça", order: 2, lab: "LAB. DESENHO 2", docente: "Maria Regina" })
  })

  it("reimportar cria versão nova sem apagar a anterior", async () => {
    const payload = {
      ...SEMESTER,
      arquivo: "HORARIO_2026.1_v2.pdf",
      lessons: [
        { ...baseLesson, schoolClass: "914C", turno: "Manhã", dia: "Segunda", order: 1, disciplina: "QUÍMICA", docente: "Vania Nascimento", lab: null },
      ],
    }
    expect((await recordOfficialImport(db, 1, payload)).versao).toBe(2)
    expect((await recordOfficialImport(db, 1, payload)).versao).toBe(3)

    const parsed = await readOfficialSchedule(db, "2026.1")
    expect(parsed.versao).toBe(3)
    expect(parsed.lessons.map((a) => a.disciplina)).toEqual(["QUÍMICA"])
    // Só contam as aulas ligadas a uma versão importada: os dados de exemplo têm aulas próprias.
    const { rows } = await db.pool.query<{ n: number }>(
      "select count(*)::int as n from aula where versao_horario_id is not null",
    )
    expect(rows[0].n).toBe(5) // 3 da versão 1 + 1 da versão 2 + 1 da versão 3
  })

  it("casa docente por nome normalizado, não por grafia idêntica", async () => {
    await recordOfficialImport(db, 1, {
      ...SEMESTER,
      arquivo: "v3.pdf",
      lessons: [{ ...baseLesson, schoolClass: "700C", turno: "Noite", dia: "Quinta", order: 1, disciplina: "ARTES", docente: "Luiz GALDINO", lab: null }],
    })
    const { rows } = await db.pool.query<{ n: number }>(
      "select count(*)::int as n from docente where chave_texto(nome) = 'luiz galdino'",
    )
    expect(rows[0].n).toBe(1)
  })

  it("nome da turma carrega o turno e a leitura desfaz", () => {
    expect(className("211C", "Manhã")).toBe("211C Manhã")
  })
})

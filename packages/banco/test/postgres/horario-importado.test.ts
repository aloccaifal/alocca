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

import { type BancoDoApp, criarBanco } from "../../src/cliente"
import { lerHorarioOficial, nomeDaTurma, registrarImportacaoOficial } from "../../src/horario"
import { DADOS_DE_EXEMPLO } from "../regras/exemplo"

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true })
const URL_DO_APP = new URL(process.env.DATABASE_URL ?? "postgres://aloca:aloca@localhost:5432/aloca")
const NOME_TEMPORARIO = `aloca_import_${process.pid}_${Date.now()}`
const urlDoBanco = (nome: string) => Object.assign(new URL(URL_DO_APP), { pathname: `/${nome}` }).toString()

async function postgresDisponivel() {
  const cliente = new Client({ connectionString: urlDoBanco("postgres"), connectionTimeoutMillis: 2_000 })
  try {
    await cliente.connect()
    return true
  } catch {
    return false
  } finally {
    await cliente.end().catch(() => {})
  }
}

const disponivel = await postgresDisponivel()
if (!disponivel) console.warn("PostgreSQL fora do ar: a persistência da importação não foi testada.")

async function noServidor(comando: string) {
  const cliente = new Client({ connectionString: urlDoBanco("postgres") })
  await cliente.connect()
  try {
    await cliente.query(comando)
  } finally {
    await cliente.end()
  }
}

const SEMESTRE = {
  semestreCodigo: "2026.1",
  semestreInicio: "2026-02-09",
  semestreFim: "2026-07-10",
  arquivo: "HORARIO_2026.1.pdf",
  formato: "pdf" as const,
}

const aulaBase = {
  cursoSigla: "EDI",
  cursoNome: "Edificações",
  nivel: "Técnico integrado",
  inicio: "07:00",
  fim: "07:50",
}

describe.skipIf(!disponivel)("persistência da importação do horário", () => {
  let db: BancoDoApp

  beforeAll(async () => {
    await noServidor(`create database ${NOME_TEMPORARIO}`)
    db = criarBanco(urlDoBanco(NOME_TEMPORARIO), { conexoes: 4 })
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) })
    await db.pool.query(DADOS_DE_EXEMPLO)
  })

  afterAll(async () => {
    await db?.pool.end()
    await noServidor(`drop database if exists ${NOME_TEMPORARIO} with (force)`)
  })

  it("grava a cadeia inteira e lê de volta a mesma grade", async () => {
    const resultado = await registrarImportacaoOficial(db, 1, {
      ...SEMESTRE,
      aulas: [
        { ...aulaBase, turma: "211C", turno: "Manhã", dia: "Segunda", ordem: 1, disciplina: "MATEMÁTICA", docente: "Luiz Galdino", laboratorio: null },
        { ...aulaBase, turma: "211C", turno: "Tarde", dia: "Segunda", ordem: 1, disciplina: "MATEMÁTICA", docente: "Luiz Galdino", laboratorio: null },
        { ...aulaBase, turma: "211C", turno: "Manhã", dia: "Terça", ordem: 2, inicio: "08:00", fim: "08:50", disciplina: "DESENHO ARQUITETÔNICO I", docente: "Maria Regina", laboratorio: "LAB. DESENHO 2" },
      ],
    })
    expect(resultado).toEqual({ versao: 1, turmas: 2, aulas: 3 })

    const lido = await lerHorarioOficial(db, "2026.1")
    expect(lido.versao).toBe(1)
    expect(lido.arquivo).toBe("HORARIO_2026.1.pdf")
    // O mesmo código nos dois turnos sobrevive: é isso que turma.nome único no semestre exige.
    expect(lido.turmas.map((t) => `${t.codigo} ${t.turno}`).sort()).toEqual(["211C Manhã", "211C Tarde"])
    expect(lido.aulas).toHaveLength(3)
    const desenho = lido.aulas.find((a) => a.disciplina === "DESENHO ARQUITETÔNICO I")
    expect(desenho).toMatchObject({ turno: "Manhã", dia: "Terça", ordem: 2, laboratorio: "LAB. DESENHO 2", docente: "Maria Regina" })
  })

  it("reimportar cria versão nova sem apagar a anterior", async () => {
    const payload = {
      ...SEMESTRE,
      arquivo: "HORARIO_2026.1_v2.pdf",
      aulas: [
        { ...aulaBase, turma: "914C", turno: "Manhã", dia: "Segunda", ordem: 1, disciplina: "QUÍMICA", docente: "Vania Nascimento", laboratorio: null },
      ],
    }
    expect((await registrarImportacaoOficial(db, 1, payload)).versao).toBe(2)
    expect((await registrarImportacaoOficial(db, 1, payload)).versao).toBe(3)

    const lido = await lerHorarioOficial(db, "2026.1")
    expect(lido.versao).toBe(3)
    expect(lido.aulas.map((a) => a.disciplina)).toEqual(["QUÍMICA"])
    // Só contam as aulas ligadas a uma versão importada: os dados de exemplo têm aulas próprias.
    const { rows } = await db.pool.query<{ n: number }>(
      "select count(*)::int as n from aula where versao_horario_id is not null",
    )
    expect(rows[0].n).toBe(5) // 3 da versão 1 + 1 da versão 2 + 1 da versão 3
  })

  it("casa docente por nome normalizado, não por grafia idêntica", async () => {
    await registrarImportacaoOficial(db, 1, {
      ...SEMESTRE,
      arquivo: "v3.pdf",
      aulas: [{ ...aulaBase, turma: "700C", turno: "Noite", dia: "Quinta", ordem: 1, disciplina: "ARTES", docente: "Luiz GALDINO", laboratorio: null }],
    })
    const { rows } = await db.pool.query<{ n: number }>(
      "select count(*)::int as n from docente where chave_texto(nome) = 'luiz galdino'",
    )
    expect(rows[0].n).toBe(1)
  })

  it("nome da turma carrega o turno e a leitura desfaz", () => {
    expect(nomeDaTurma("211C", "Manhã")).toBe("211C Manhã")
  })
})

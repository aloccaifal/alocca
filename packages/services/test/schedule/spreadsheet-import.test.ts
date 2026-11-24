/**
 * Horário oficial por planilha modelo (RF025): a planilha modelo e a leitura, que devolve as aulas no
 * formato do leitor do PDF e o problema de cada linha, como no protótipo.
 */
import { type Executor, schema } from "@aloca/database"
import { horario } from "@aloca/contracts"
import { eq } from "drizzle-orm"
import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { lerPlanilha } from "../../src/imports/spreadsheet"
import { importarHorarioOficial } from "../../src/schedule/official-import"
import { lerPlanilhaDoHorario, planilhaModeloDoHorario } from "../../src/schedule/spreadsheet-import"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDe(db: Executor, tabela: "semestre" | "curso", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : schema.curso.sigla
  const [l] = await db.select({ id: schema[tabela].id }).from(schema[tabela]).where(eq(coluna, valor))
  return l.id
}

const TITULOS = "Curso;Turma;Turno;Dia;Aula;Disciplina;Docente;Laboratório"
const csv = (...linhas: string[]) => Buffer.from([TITULOS, ...linhas].join("\n"), "utf8")

describe("planilhaModeloDoHorario", () => {
  it("traz as colunas do protótipo, o exemplo e as faixas do semestre nas instruções", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const modelo = await planilhaModeloDoHorario(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      expect(modelo.nome).toBe("modelo_horario_oficial_2026.2.xlsx")

      const lidas = await lerPlanilha(modelo.conteudo, horario.COLUNAS_DA_PLANILHA_DO_HORARIO)
      expect(lidas).toEqual([
        { linha: 2, valores: { curso: "DS", turma: "914C", turno: "Manhã", dia: "Segunda", aula: "1", disciplina: "Matemática", docente: "Helena Duarte", laboratorio: "" } },
      ])
      const livro = new ExcelJS.Workbook()
      await livro.xlsx.load(new Uint8Array(modelo.conteudo).buffer)
      const textos: string[] = []
      livro.getWorksheet("Instruções")!.eachRow((row) => textos.push(String(row.getCell(1).value ?? "")))
      expect(textos).toContain("Manhã: 1ª aula 07:00 às 07:50; 2ª aula 07:50 às 08:40; 3ª aula 08:40 às 09:30; 4ª aula 09:50 às 10:40; 5ª aula 10:40 às 11:30; 6ª aula 11:30 às 12:20.")
    })
  })
})

describe("lerPlanilhaDoHorario", () => {
  it("devolve as aulas no formato do leitor do PDF, com as faixas, o curso e o laboratório do cadastro", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const r = await lerPlanilhaDoHorario(ctx, {
        semestreId: await idDe(db, "semestre", "2026.2"),
        arquivo: csv(
          "DS;914C;Manhã;Segunda;1;Matemática;Helena Duarte;",
          "desenvolvimento de sistemas;914c manhã;manha;terça-feira;3ª;Banco de Dados;;lab. 1-02 (40)",
          "DS;914C;Manhã;Sábado;2;Redes;Caio Ramos;binf-1-03",
        ),
      })
      expect(r.problemas).toEqual([])
      expect(r.linhas).toBe(3)
      const base = { schoolClass: "914C", turno: "Manhã", courseAcronym: "DS", courseName: "Desenvolvimento de Sistemas", nivel: "Técnico integrado" }
      expect(r.lessons).toEqual([
        { ...base, dia: "Segunda", order: 1, inicio: "07:00", fim: "07:50", disciplina: "Matemática", docente: "Helena Duarte", lab: null },
        { ...base, dia: "Terça", order: 3, inicio: "08:40", fim: "09:30", disciplina: "Banco de Dados", docente: null, lab: "LAB. 1-02 (40)" },
        { ...base, dia: "Sábado", order: 2, inicio: "07:50", fim: "08:40", disciplina: "Redes", docente: "Caio Ramos", lab: "LAB 1-03 (30)" },
      ])
      // As aulas lidas entram direto na importação.
      const gravada = await importarHorarioOficial(ctx, {
        semesterCode: "2026.2",
        semesterStart: "2026-08-03",
        semesterEnd: "2026-12-18",
        arquivo: "horario.csv",
        formato: "planilha",
        escopo: "parcial",
        lessons: r.lessons,
      })
      expect(gravada).toMatchObject({ versao: 1, novas: 3, pendencias: [] })
    })
  })

  it("aponta o problema de cada linha, como no protótipo", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "EDI"), turnoId: 1, nome: "915C Manhã" })
      const r = await lerPlanilhaDoHorario(ctx, {
        semestreId,
        arquivo: csv(
          "DS;914C;Manhã;Segunda;1;Matemática;;",
          "MEC;311C;Manhã;Segunda;1;Desenho Mecânico;;",
          ";914C;Manhã;Segunda;2;Matemática;;",
          "DS;;Manhã;Segunda;2;Matemática;;",
          "DS;914C;Madrugada;Segunda;2;Matemática;;",
          "DS;914C;Manhã;Domingo;2;Matemática;;",
          "DS;914C;Manhã;Quarta;7;Química;;",
          "DS;914C;Manhã;Quarta;1;;;",
          "DS;914C;Manhã;Quarta;2;Redes;;LAB 9-99",
          "DS;914C;Manhã;Segunda;1;matemática;;",
          "DS;915C;Manhã;Quinta;1;Filosofia;;",
          "EDI;914C;Manhã;Quinta;1;Desenho;;",
        ),
      })
      expect(r.lessons).toHaveLength(1)
      expect(r.problemas.map((p) => [p.linha, p.problema])).toEqual([
        [3, "Curso MEC não cadastrado: importe os cursos antes"],
        [4, "Curso vazio não cadastrado: importe os cursos antes"],
        [5, "Turma não informada"],
        [6, "Turno inválido: Madrugada"],
        [7, "Dia inválido: Domingo (use Segunda a Sábado)"],
        [8, "Aula deve ser de 1 a 6 na manhã"],
        [9, "Disciplina não informada"],
        [10, "Laboratório LAB 9-99 não associado a uma sala: associe na importação do PDF ou use o código da sala"],
        [11, "A turma já tem aula neste dia e faixa de horário na linha 2"],
        [12, "A turma 915C Manhã é do curso EDI"],
        [13, "A turma 914C aparece com outro curso na linha 2"],
      ])
      expect(r.problemas[0].valores).toMatchObject({ curso: "MEC", turma: "311C" })
    })
  })

  it("quem só consulta o horário oficial não lê a planilha para importar", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      await recusa(lerPlanilhaDoHorario(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), arquivo: csv("DS;914C;Manhã;Segunda;1;Matemática;;") }), "sem_permissao")
    })
  })
})

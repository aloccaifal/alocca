import type { Dia } from "@/components/classes/detail-data"

import type { ConversionContext, ConvertedClass, ConvertedLesson } from "./converter"

/** Um grupo da célula, como a pessoa o corrige. */
export type GrupoCorrigido = {
  disciplina: string
  docente: string
  /** Vazio: sem laboratório, a aula fica na sala de referência. */
  lab: string
}

/**
 * A correção de uma aula lida, feita na prévia antes de gravar (RF023). Vale só para esta
 * importação: a leitura do PDF continua a mesma, e a correção vai no lugar dela na gravação. A
 * célula da turma dividida traz um grupo por laboratório ou por disciplina, cada um com o seu
 * docente: a correção é grupo a grupo, e nenhum se perde sem a pessoa tirar.
 */
export type Correcao = {
  dia: Dia
  faixa: number
  grupos: GrupoCorrigido[]
}

export const NOTA_DA_CORRECAO = "corrigida na prévia"

/**
 * A célula que o leitor não reconheceu com certeza (RF022): o texto não separou (célula dividida,
 * dois grupos no mesmo slot que não são a turma dividida em laboratórios) ou não trouxe disciplina.
 */
export const naoReconhecida = (a: ConvertedLesson) => a.ambiguous || !a.lesson.disciplina.trim()

/** A aula como está, para abrir a correção com os valores lidos. */
export function correcaoDe(a: ConvertedLesson): Correcao {
  const grupos = a.groups?.length ? a.groups : [{ disciplina: a.lesson.disciplina, docente: a.lesson.docente, lab: a.lab }]
  return {
    dia: a.lesson.dia,
    faixa: a.lesson.faixa,
    grupos: grupos.map((g) => ({ disciplina: g.disciplina, docente: g.docente, lab: g.lab ?? "" })),
  }
}

/** A correção que se pode aplicar: algum grupo, todos com disciplina. */
export const correcaoPronta = (c: Correcao) => c.grupos.length > 0 && c.grupos.every((g) => g.disciplina.trim() !== "")

/** Os nomes dos grupos juntos, como o leitor junta os de uma célula dividida. */
const juntar = (nomes: string[]) => [...new Set(nomes.filter(Boolean))].join(" / ")

/** "7h00" como o semestre guarda a faixa, para "07:00". */
function horaDoPdf(horario: string): string | null {
  const m = horario.match(/^(\d{1,2})h(\d{2})$/)
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null
}

/** O horário da faixa: o que o PDF traz em outra célula da mesma faixa, ou o do semestre. */
function horarioDaFaixa(
  turno: ConvertedLesson["lesson"]["turno"],
  faixa: number,
  lidos: Map<string, ConvertedLesson["schedule"]>,
  timeSlots: ConversionContext["timeSlots"],
): ConvertedLesson["schedule"] | null {
  const lido = lidos.get(`${turno}|${faixa}`)
  if (lido) return lido
  const doSemestre = timeSlots[turno]?.find((f) => f.periodo === faixa)
  const inicio = doSemestre ? horaDoPdf(doSemestre.horario) : null
  if (!inicio) return null
  // O fim só vale para a faixa que o semestre ainda não tem; a que ele tem fica com o horário dela.
  const minutos = Number(inicio.slice(0, 2)) * 60 + Number(inicio.slice(3)) + 50
  const fim = `${String(Math.floor(minutos / 60) % 24).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`
  return { inicio, fim }
}

function corrigir(
  a: ConvertedLesson,
  c: Correcao,
  lidos: Map<string, ConvertedLesson["schedule"]>,
  timeSlots: ConversionContext["timeSlots"],
): ConvertedLesson {
  const grupos = c.grupos.map((g) => ({ disciplina: g.disciplina.trim(), docente: g.docente.trim(), lab: g.lab.trim() || null }))
  const lab = juntar(grupos.map((g) => g.lab ?? "")) || null
  const outraFaixa = c.faixa !== a.lesson.faixa
  const mismatch = outraFaixa ? null : a.mismatch
  return {
    ...a,
    lesson: {
      ...a.lesson,
      disciplina: juntar(grupos.map((g) => g.disciplina)),
      docente: juntar(grupos.map((g) => g.docente)),
      dia: c.dia,
      faixa: c.faixa,
      local: lab ?? (a.lesson.local === "fora" ? "fora" : ""),
    },
    lab,
    groups: grupos,
    schedule: (outraFaixa ? horarioDaFaixa(a.lesson.turno, c.faixa, lidos, timeSlots) : null) ?? a.schedule,
    mismatch,
    ambiguous: false,
    // O relógio diferente na mesma faixa continua a revisar: a correção não muda a margem do PDF.
    status: mismatch ? "revisar" : "ok",
    note: NOTA_DA_CORRECAO,
    corrigida: true,
  }
}

/**
 * As turmas com as correções da prévia aplicadas, pelo id de cada aula. A aula corrigida deixa de
 * ser ambígua e vai com os grupos que a pessoa deu, cada um com a disciplina, o docente e o
 * laboratório dele: a importação manda uma aula por grupo (turma dividida, RF021).
 */
export function aplicarCorrecoes(
  classes: ConvertedClass[],
  correcoes: Readonly<Record<string, Correcao>>,
  timeSlots: ConversionContext["timeSlots"],
): ConvertedClass[] {
  if (!Object.keys(correcoes).length) return classes
  const lidos = new Map<string, ConvertedLesson["schedule"]>()
  for (const t of classes) {
    for (const a of t.lessons) {
      const chave = `${a.lesson.turno}|${a.lesson.faixa}`
      if (!a.mismatch && !lidos.has(chave)) lidos.set(chave, a.schedule)
    }
  }
  return classes.map((t) =>
    t.lessons.some((a) => correcoes[a.id])
      ? { ...t, lessons: t.lessons.map((a) => (correcoes[a.id] ? corrigir(a, correcoes[a.id], lidos, timeSlots) : a)) }
      : t,
  )
}

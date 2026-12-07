import {
  pendencias,
  rotuloDoTipo,
  type TipoPendenciaId,
} from "../backlog/backlog-data"
import {
  cursoPadrao,
  docentePorDisciplina,
  dias,
  extrasPorTurma,
  disciplinaForaDaSala,
  gradeModelo,
  horariosPorTurno,
  porCurso,
  type Dia,
} from "./detail-data"
import {
  cadeirasDaTurma,
  situacaoDaTurma,
  type AulaManual,
  type Situacao,
  type Turma,
} from "./classes-data"
import { chaveFaixa } from "./lesson-editor"

export type TipoAula = "referencia" | "laboratorio" | "fora" | "vaga"

export type AulaGrade = {
  chave: string
  dia: Dia
  periodo: number
  horario: string
  disciplina: string

  sala: string | null
  tipo: TipoAula

  docente: string | null

  /** Só nas células vindas do banco: a aula e a disciplina da turma que ela representa. */
  aulaId?: number
  disciplinaTurmaId?: number
}

function celulaDeAulaManual(
  aula: AulaManual,
  turma: Turma,
): Pick<AulaGrade, "disciplina" | "sala" | "tipo" | "docente"> {
  if (aula.local === "fora")
    return {
      disciplina: aula.disciplina,
      sala: null,
      tipo: "fora",
      docente: aula.docente || null,
    }
  if (aula.local === "referencia")
    return {
      disciplina: aula.disciplina,
      sala: turma.sala ?? null,
      tipo: "referencia",
      docente: aula.docente || null,
    }
  return {
    disciplina: aula.disciplina,
    sala: aula.local,
    tipo: "laboratorio",
    docente: aula.docente || null,
  }
}

export type DisciplinaDaTurma = {
  disciplina: string
  docente: string
  alunos: number | null
  sala: string | null

  origem: string

  ajustaSala: boolean

  /** Disciplina do cadastro "fora da sala": não usa sala. Sem isto, a falta de sala é só "sem sala". */
  foraDaSala?: boolean
}

export type AulaSemSala = {
  id: string
  disciplina: string
  quando: string
  motivo: string
}

function cursoDaTurma(curso: string) {
  return porCurso[curso] ?? cursoPadrao
}

export function gradeDaTurma(turma: Turma): AulaGrade[] {
  const modelo = gradeModelo[turma.turno]
  const horarios = horariosPorTurno[turma.turno]
  const { profissional, laboratorio } = cursoDaTurma(turma.curso)
  const aulas: AulaGrade[] = []

  modelo.forEach((_, indiceDia, todos) => {

    const porDia = todos[(indiceDia + (turma.variacao ?? 0)) % todos.length]
    const dia = dias[indiceDia]
    porDia.forEach((token, indiceAula) => {
      const horario = horarios[indiceAula]
      const base = {
        chave: `${turma.id}-${indiceDia}-${indiceAula}`,
        dia,
        periodo: horario.periodo,
        horario: horario.horario,
      }

      const editada = turma.gradeEditada?.[chaveFaixa(dia, horario.periodo)]
      if (editada === null) {
        aulas.push({
          ...base,
          disciplina: "Aula vaga",
          sala: null,
          tipo: "vaga",
          docente: null,
        })
        return
      }
      if (editada) {
        aulas.push({ ...base, ...celulaDeAulaManual(editada, turma) })
        return
      }

      if (token === "VAGA") {
        aulas.push({
          ...base,
          disciplina: "Aula vaga",
          sala: null,
          tipo: "vaga",
          docente: null,
        })
        return
      }
      if (token === "FORA") {
        aulas.push({
          ...base,
          disciplina: disciplinaForaDaSala,
          sala: null,
          tipo: "fora",
          docente: null,
        })
        return
      }
      if (token === "PROFISSIONAL") {
        aulas.push({
          ...base,
          disciplina: profissional,
          sala: laboratorio,
          tipo: "laboratorio",
          docente: null,
        })
        return
      }
      aulas.push({
        ...base,
        disciplina: token,
        sala: turma.sala ?? null,
        tipo: "referencia",
        docente: null,
      })
    })
  })

  return aulas.map((aula) => {
    if (aula.tipo !== "referencia" && aula.tipo !== "laboratorio") return aula
    const ajuste = turma.ajustes?.[aula.disciplina]
    return ajuste ? { ...aula, sala: ajuste } : aula
  })
}

export type DadosTurma = {
  situacao: Situacao
  sala: string | null
  cadeiras: number | null
  estimativa: number | null
  quantidade: number | null
  bloco: string
  aulasNaSemana: number
  origem: string
  turmaOrigem: string | null
  estimativaAlteradaEm: string | null
}

export function dadosDaTurma(turma: Turma, limiteSobra: number): DadosTurma {
  const grade = gradeDaTurma(turma)
  const extras = extrasPorTurma[turma.id] ?? {}

  return {
    situacao: situacaoDaTurma(turma, limiteSobra),
    sala: turma.sala ?? null,
    cadeiras: cadeirasDaTurma(turma),
    estimativa: turma.alunos ?? null,
    quantidade: quantidadeDaTurma(turma),
    bloco: cursoDaTurma(turma.curso).bloco,
    aulasNaSemana: grade.filter((a) => a.tipo !== "vaga").length,
    origem: "horário oficial",
    turmaOrigem: extras.turmaOrigem ?? null,
    estimativaAlteradaEm: extras.estimativaAlteradaEm ?? null,
  }
}

export function quantidadeDaTurma(turma: Turma): number | null {
  const porDisciplina = Object.values(turma.qtdDisciplina ?? {})
  if (turma.alunos == null && porDisciplina.length === 0) return null
  return Math.max(turma.alunos ?? 0, ...porDisciplina)
}

export function quantidadeDaDisciplina(turma: Turma, disciplina: string): number | null {
  return turma.qtdDisciplina?.[disciplina] ?? turma.alunos ?? null
}

const rotuloOrigemAula: Record<TipoAula, string> = {
  referencia: "Sala de referência",
  laboratorio: "Horário oficial",
  fora: "Disciplina fora da sala",
  vaga: "",
}

export function disciplinasDaTurma(turma: Turma): DisciplinaDaTurma[] {
  const vistas = new Map<string, DisciplinaDaTurma>()

  for (const aula of gradeDaTurma(turma)) {
    if (aula.tipo === "vaga" || vistas.has(aula.disciplina)) continue
    vistas.set(aula.disciplina, {
      disciplina: aula.disciplina,
      docente:
        turma.docentes?.[aula.disciplina] ??
        aula.docente ??
        docentePorDisciplina[aula.disciplina] ??
        "—",
      alunos: quantidadeDaDisciplina(turma, aula.disciplina),
      sala: aula.sala,
      origem: rotuloOrigemAula[aula.tipo],
      ajustaSala: aula.tipo === "referencia",
    })
  }

  return [...vistas.values()]
}

export function aulasSemSalaDaTurma(turma: Turma): AulaSemSala[] {
  return [
    ...pendencias
      .filter(
        (p): p is (typeof pendencias)[number] & { tipo: TipoPendenciaId } =>
          p.tipo === "aula-sem-sala" && p.turma === turma.codigo,
      )
      .map((p) => {
        const [disciplina, ...resto] = p.detalhe.split(",")
        return {
          id: p.id,
          disciplina: disciplina.trim(),
          quando: resto.join(",").trim() || p.detalhe,
          motivo: rotuloDoTipo(p.tipo),
        }
      }),
    ...(turma.aulasSemSala ?? []),
  ]
}

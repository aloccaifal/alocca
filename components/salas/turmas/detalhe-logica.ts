import {
  pendencias,
  rotuloDoTipo,
  type TipoPendenciaId,
} from "../pendencias/pendencias-data"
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
} from "./detalhe-data"
import {
  cadeirasDaTurma,
  situacaoDaTurma,
  type Situacao,
  type Turma,
} from "./turmas-data"

/**
 * Regra da tela de detalhe, pura: a grade nasce do template do turno com a sala
 * da própria turma; as disciplinas e a lista de "aulas sem sala" saem da grade e
 * das pendências — não de um segundo cadastro que pudesse discordar.
 */

export type TipoAula = "referencia" | "laboratorio" | "fora" | "vaga"

export type AulaGrade = {
  chave: string
  dia: Dia
  periodo: number
  horario: string
  disciplina: string
  /** null = sem sala definida; "fora" e "vaga" também não têm sala. */
  sala: string | null
  tipo: TipoAula
}

export type DisciplinaDaTurma = {
  disciplina: string
  docente: string
  alunos: number | null
  sala: string | null
  /** Texto da coluna Origem. */
  origem: string
  /** O protótipo só oferece "Ajustar sala" onde a aula usa a sala da turma. */
  ajustaSala: boolean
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

/**
 * Grade do turno com a sala de referência da turma aplicada. Sem sala de
 * referência a aula continua na grade — o que falta é a sala, não a aula.
 */
export function gradeDaTurma(turma: Turma): AulaGrade[] {
  const modelo = gradeModelo[turma.turno]
  const horarios = horariosPorTurno[turma.turno]
  const { profissional, laboratorio } = cursoDaTurma(turma.curso)
  const aulas: AulaGrade[] = []

  modelo.forEach((_, indiceDia, todos) => {
    /*
      Duas turmas do mesmo turno não têm aula nos mesmos horários. O template é
      o mesmo, o que muda é de que dia ele começa: sem esse deslocamento toda
      turma ocuparia exatamente as mesmas faixas e nenhuma sala apareceria
      parcialmente livre.
    */
    const porDia = todos[(indiceDia + (turma.variacao ?? 0)) % todos.length]
    porDia.forEach((token, indiceAula) => {
      const horario = horarios[indiceAula]
      const base = {
        chave: `${turma.id}-${indiceDia}-${indiceAula}`,
        dia: dias[indiceDia],
        periodo: horario.periodo,
        horario: horario.horario,
      }

      if (token === "VAGA") {
        aulas.push({ ...base, disciplina: "Aula vaga", sala: null, tipo: "vaga" })
        return
      }
      if (token === "FORA") {
        aulas.push({
          ...base,
          disciplina: disciplinaForaDaSala,
          sala: null,
          tipo: "fora",
        })
        return
      }
      if (token === "PROFISSIONAL") {
        aulas.push({
          ...base,
          disciplina: profissional,
          sala: laboratorio,
          tipo: "laboratorio",
        })
        return
      }
      aulas.push({
        ...base,
        disciplina: token,
        sala: turma.sala ?? null,
        tipo: "referencia",
      })
    })
  })

  return aulas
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

export function dadosDaTurma(turma: Turma): DadosTurma {
  const grade = gradeDaTurma(turma)
  const extras = extrasPorTurma[turma.id] ?? {}

  return {
    situacao: situacaoDaTurma(turma),
    sala: turma.sala ?? null,
    cadeiras: cadeirasDaTurma(turma),
    estimativa: turma.alunos ?? null,
    quantidade: turma.alunos ?? null,
    bloco: cursoDaTurma(turma.curso).bloco,
    aulasNaSemana: grade.filter((a) => a.tipo !== "vaga").length,
    origem: "horário oficial",
    turmaOrigem: extras.turmaOrigem ?? null,
    estimativaAlteradaEm: extras.estimativaAlteradaEm ?? null,
  }
}

const rotuloOrigemAula: Record<TipoAula, string> = {
  referencia: "Sala de referência",
  laboratorio: "Horário oficial",
  fora: "Disciplina fora da sala",
  vaga: "",
}

/**
 * Uma linha por disciplina, na ordem em que ela aparece pela primeira vez na
 * grade. Derivar da grade — em vez de cadastrar de novo — é o que impede a
 * tabela de disciplinas dizer uma sala e a grade dizer outra.
 */
export function disciplinasDaTurma(turma: Turma): DisciplinaDaTurma[] {
  const vistas = new Map<string, DisciplinaDaTurma>()

  for (const aula of gradeDaTurma(turma)) {
    if (aula.tipo === "vaga" || vistas.has(aula.disciplina)) continue
    vistas.set(aula.disciplina, {
      disciplina: aula.disciplina,
      docente: docentePorDisciplina[aula.disciplina] ?? "—",
      alunos: turma.alunos ?? null,
      sala: aula.sala,
      origem: rotuloOrigemAula[aula.tipo],
      ajustaSala: aula.tipo === "referencia",
    })
  }

  return [...vistas.values()]
}

/**
 * "Aulas sem sala" da turma são as pendências de tipo aula-sem-sala que citam o
 * mesmo código — a tela de pendências e esta dizem o mesmo porque lêem o mesmo.
 */
export function aulasSemSalaDaTurma(turma: Turma): AulaSemSala[] {
  return pendencias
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
    })
}

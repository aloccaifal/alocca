import type { NivelCurso } from "@/components/registry/registry-data"
import { chaveDoNome, sugerirCursoExistente, sugerirSigla } from "@/lib/horario-oficial/curso"
import type { TurmaConvertida } from "@/lib/horario-oficial/conversor"
import { type DecisaoTurma, chaveTurma } from "./conferencia-turma"

export type CursoParaCriar = {
  nome: string
  sigla: string
  nivel: NivelCurso | null
  turmas: number
  aulas: number
  /** Curso do cadastro que pode ser o mesmo, escrito de outro jeito no PDF. */
  possivel: { sigla: string; nome: string } | null
}

export type PlanoImportacao = {
  /** Cursos que faltam no cadastro E têm grade: cadastrar libera as aulas presas neles. */
  cursosFaltando: CursoParaCriar[]
  /** Turmas sem curso cujo PDF não rendeu nenhuma aula — não vale cadastrar por elas. */
  semGrade: string[]
  /** Turmas cujo curso já está cadastrado: entram na importação sem decisão. */
  prontas: TurmaConvertida[]
  /** Turmas com ao menos uma célula que o leitor não separou com certeza. */
  ambiguas: TurmaConvertida[]
}

/**
 * O que uma importação automática precisa decidir, separado de tela: o que entra sozinho, o que
 * precisa de um curso novo, o que fica de fora e o que precisa de olhar depois.
 */
export function planoDaImportacao(
  turmas: TurmaConvertida[],
  cursos: { sigla: string; nome: string }[] = [],
): PlanoImportacao {
  const prontas = turmas.filter((t) => t.cursoSigla !== null)
  const faltando = new Map<string, { turmas: Set<string>; aulas: number; nivel: NivelCurso | null }>()
  for (const t of turmas) {
    if (t.cursoSigla !== null) continue
    const atual = faltando.get(t.cursoNoPdf) ?? { turmas: new Set<string>(), aulas: 0, nivel: null }
    atual.turmas.add(t.codigo.toLowerCase())
    atual.aulas += t.aulas.length
    atual.nivel ??= t.nivel
    faltando.set(t.cursoNoPdf, atual)
  }
  const cursosFaltando: CursoParaCriar[] = []
  const semGrade = new Set<string>()
  for (const [nome, info] of faltando) {
    if (info.aulas === 0) {
      // Cadastrar curso por causa de turma sem grade só polui o cadastro.
      for (const t of turmas) if (t.cursoNoPdf === nome && t.aulas.length === 0) semGrade.add(t.codigo)
      continue
    }
    const possivel = sugerirCursoExistente(nome, cursos)
    cursosFaltando.push({
      nome,
      sigla: sugerirSigla(nome),
      nivel: info.nivel,
      turmas: info.turmas.size,
      aulas: info.aulas,
      possivel: possivel ? { sigla: possivel.sigla, nome: possivel.nome } : null,
    })
  }
  return {
    cursosFaltando: cursosFaltando.sort((a, b) => b.aulas - a.aulas || a.nome.localeCompare(b.nome, "pt-BR")),
    semGrade: [...semGrade].sort((a, b) => a.localeCompare(b, "pt-BR")),
    prontas,
    ambiguas: turmas.filter((t) => t.aulas.some((a) => a.ambigua)),
  }
}

/**
 * Só entra na grade quem tem curso no cadastro. Turma de curso não cadastrado é escrita depois do
 * cadastro, nunca antes: uma turma apontando para curso inexistente não aparece em lugar nenhum.
 */
export function turmasGravaveis(
  turmas: TurmaConvertida[],
  decisoes: Record<string, DecisaoTurma> = {},
): TurmaConvertida[] {
  return turmas.filter((t) => t.cursoSigla !== null && decisoes[chaveTurma(t)] !== "pulada")
}

/** A chave que o conversor usa para o apelido de um curso escrito no PDF. */
export { chaveDoNome }

/**
 * Caminho manual: entra o que a pessoa aprovou, nada além disso. "Não decidiu" não é aprovação —
 * usar {@link turmasGravaveis} aqui gravaria o lote inteiro por engano.
 */
export function turmasAprovadas(
  turmas: TurmaConvertida[],
  decisoes: Record<string, DecisaoTurma>,
): TurmaConvertida[] {
  return turmas.filter((t) => t.cursoSigla !== null && decisoes[chaveTurma(t)] === "aprovada")
}

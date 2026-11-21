import { turmasAtuais } from "@/components/classes/store"
import type { AulaDoHorario } from "@/components/classes/store"
import type { Turno } from "@/components/classes/classes-data"
import type { AulaNoTurno, Dia } from "@/components/classes/detail-data"
import { normalizarTitulo } from "@/components/import/spreadsheet"
import { cursosAtuais, disciplinasForaAtuais, faixasPreparacaoAtuais } from "@/components/registry/registry-store"
import type { Curso } from "@/components/registry/registry-data"
import { interpretarTitulo } from "./titulo"
import type { BlocoLido, PaginaLida } from "./modelo"

export type EstadoAula = "ok" | "revisar" | "problema"

export type AulaConvertida = {
  aula: AulaDoHorario
  estado: EstadoAula
  acao: "inclui" | "atualiza"
  nota: string
  laboratorio: string | null
  /** Relógio da margem do PDF diferente do semestre configurado no mesmo slot. */
  descompasso: { pdf: string; semestre: string } | null
}

export type PaginaIgnorada = { pagina: number; titulo: string; motivo: string }
export type ProblemaPagina = { pagina: number; turma: string; motivo: string }

export type ResultadoConversao = {
  aulas: AulaConvertida[]
  ignoradas: PaginaIgnorada[]
  problemas: ProblemaPagina[]
  turmasSemAula: string[]
}

export type ContextoConversao = {
  cursos: Curso[]
  turmas: { codigo: string; curso: string; turno: Turno }[]
  faixas: Record<Turno, AulaNoTurno[]>
  disciplinasFora: string[]
}

const DIAS: readonly string[] = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const CODIGO_TURMA = /^\d{3}[A-Z]$/

export function contextoAtual(): ContextoConversao {
  return {
    cursos: cursosAtuais(),
    turmas: turmasAtuais().map((t) => ({ codigo: t.codigo, curso: t.curso, turno: t.turno })),
    faixas: faixasPreparacaoAtuais(),
    disciplinasFora: disciplinasForaAtuais(),
  }
}

function horaDeRelogio(horario: string): string | null {
  const m = horario.match(/^(\d{1,2})h(\d{2})$/)
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null
}

function acharCurso(nome: string, cursos: Curso[]): Curso | null {
  if (!nome) return null
  const alvo = normalizarTitulo(nome)
  return (
    cursos.find((c) => normalizarTitulo(c.nome) === alvo) ??
    cursos.find((c) => normalizarTitulo(c.sigla) === alvo) ??
    null
  )
}

function foraDaSala(bloco: BlocoLido, disciplinasFora: string[]): boolean {
  return disciplinasFora.some((d) => normalizarTitulo(d) === normalizarTitulo(bloco.disciplina ?? ""))
}

function notasDoBloco(bloco: BlocoLido, fora: boolean): string[] {
  const notas: string[] = []
  if (bloco.revisar)
    notas.push(`Linhas do PDF: ${bloco.linhasOriginais.map((l) => JSON.stringify(l)).join(" ")}`)
  if (bloco.laboratorio) notas.push(`Laboratório: ${bloco.laboratorio}`)
  if (fora) notas.push("fora da sala")
  return notas
}

export function converterPaginas(
  paginas: PaginaLida[],
  contexto: ContextoConversao = contextoAtual(),
): ResultadoConversao {
  const aulas: AulaConvertida[] = []
  const ignoradas: PaginaIgnorada[] = []
  const problemas: ProblemaPagina[] = []
  const turmasSemAula: string[] = []
  const vistas = new Map<string, number>()

  for (const pagina of paginas) {
    const titulo = interpretarTitulo(pagina.titulo ?? "")
    if (!pagina.titulo?.trim()) {
      problemas.push({ pagina: pagina.pagina, turma: "", motivo: "Página sem título de curso." })
      continue
    }
    if (titulo.tipo === "capa") {
      if (pagina.blocos.length)
        problemas.push({
          pagina: pagina.pagina,
          turma: pagina.titulo,
          motivo: "Página de capa com blocos de aula.",
        })
      else ignoradas.push({ pagina: pagina.pagina, titulo: pagina.titulo, motivo: "capa de curso ou seção" })
      continue
    }
    const curso = acharCurso(titulo.curso, contexto.cursos)
    if (!curso) {
      problemas.push({
        pagina: pagina.pagina,
        turma: titulo.nomeTurma,
        motivo: `Curso ${titulo.curso || pagina.titulo} não cadastrado: importe os cursos antes.`,
      })
      continue
    }
    const codigo = CODIGO_TURMA.test(titulo.identificador) ? titulo.identificador : titulo.nomeTurma
    const origem = vistas.get(codigo.toLowerCase())
    if (origem !== undefined) {
      problemas.push({
        pagina: pagina.pagina,
        turma: codigo,
        motivo: `Página repetida para esta turma: a página ${origem} já a definiu.`,
      })
      continue
    }
    vistas.set(codigo.toLowerCase(), pagina.pagina)
    if (!pagina.blocos.length) {
      turmasSemAula.push(codigo)
      continue
    }

    for (const bloco of pagina.blocos) {
      if (!DIAS.includes(bloco.dia)) {
        problemas.push({ pagina: pagina.pagina, turma: codigo, motivo: `Dia desconhecido: ${bloco.dia}.` })
        continue
      }
      const fora = foraDaSala(bloco, contexto.disciplinasFora)
      const nota = notasDoBloco(bloco, fora).join(" · ")
      const estado: EstadoAula = bloco.revisar || !bloco.disciplina ? "revisar" : "ok"
      for (const faixa of bloco.faixas) {
        const configurada = contexto.faixas[faixa.turno]?.find((f) => f.periodo === faixa.ordem)
        if (!configurada) {
          problemas.push({
            pagina: pagina.pagina,
            turma: codigo,
            motivo: `A ${faixa.turno} não tem ${faixa.ordem}ª faixa no semestre.`,
          })
          continue
        }
        // Uma página de turma empilha turnos: a mesma turma é uma turma por turno.
        const acao: AulaConvertida["acao"] = contexto.turmas.some(
          (t) => t.codigo.toLowerCase() === codigo.toLowerCase() && t.turno === faixa.turno,
        )
          ? "atualiza"
          : "inclui"
        const inicio = horaDeRelogio(configurada.horario)
        // A Nª aula é o que posiciona a célula na grade; o relógio da margem é metadado.
        // Desacordo de relógio não custuma apagar hora de aula: grava e marca para revisar.
        const descompasso =
          inicio && inicio !== faixa.inicio ? { pdf: faixa.inicio, semestre: inicio } : null
        const notaDescompasso = descompasso
          ? `o PDF marca ${descompasso.pdf} e o semestre tem ${descompasso.semestre} na ${faixa.ordem}ª aula da ${faixa.turno}`
          : null
        aulas.push({
          aula: {
            curso: curso.nome,
            codigo,
            turno: faixa.turno,
            dia: bloco.dia as Dia,
            faixa: faixa.ordem,
            disciplina: bloco.disciplina ?? "",
            docente: bloco.docentes.join(" / "),
            local: bloco.laboratorio ?? (fora ? "fora" : ""),
          },
          estado,
          acao,
          nota: [nota, notaDescompasso].filter(Boolean).join(" · "),
          laboratorio: bloco.laboratorio,
          descompasso,
        })
      }
    }
  }
  return { aulas, ignoradas, problemas, turmasSemAula }
}

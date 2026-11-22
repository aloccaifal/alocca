import { turmasAtuais } from "@/components/classes/store"
import type { AulaDoHorario } from "@/components/classes/store"
import type { Turno } from "@/components/classes/classes-data"
import type { AulaNoTurno, Dia } from "@/components/classes/detail-data"
import { normalizarTitulo } from "@/components/import/spreadsheet"
import { cursosAtuais, disciplinasForaAtuais, faixasPreparacaoAtuais } from "@/components/registry/registry-store"
import type { Curso, NivelCurso } from "@/components/registry/registry-data"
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
  /** O texto da célula não separou com certeza (duas turmas no mesmo slot, célula dividida). */
  ambigua: boolean
  /** Horário da faixa como o PDF escreve — é o que vira `faixa_horario.inicio/fim` no banco. */
  horario: { inicio: string; fim: string }
  /** Página do PDF onde a célula foi lida — sem isso, "vou conferir no arquivo" é impossível. */
  pagina: number
  /** Título da página como o PDF o escreve, para conferir contra o curso do cadastro. */
  tituloVerbatim: string
}

export type PaginaIgnorada = { pagina: number; titulo: string; motivo: string }
export type ProblemaPagina = { pagina: number; turma: string; motivo: string }

/**
 * Uma turma do PDF como a conferência a vê. Uma turma é um turno: a mesma página empilha
 * Manhã e Tarde como grupos separados. Toda decisão (aprovar, pular, cadastrar curso) é aqui.
 */
export type TurmaConvertida = {
  codigo: string
  /** Nome do curso como o PDF o escreve — a sigla do cadastro pode ainda não existir. */
  cursoNoPdf: string
  /** Sigla do cadastro, ou null quando o curso do PDF não está cadastrado. */
  cursoSigla: string | null
  /** null quando o problema veio antes dos blocos e não dá para saber o turno. */
  turno: Turno | null
  /** Nível que o próprio título declara (PROEJA, Subsequente, Superior); null quando não diz. */
  nivel: NivelCurso | null
  pagina: number
  tituloVerbatim: string
  aulas: AulaConvertida[]
  situacao: "ok" | "revisar" | "problema"
  motivo: string | null
}

export type ResultadoConversao = {
  /** Uma entrada por turma-turno, inclusive as que não viraram aula — é o que se confere. */
  turmas: TurmaConvertida[]
  /** Derivada de `turmas`: a mesma lista de aulas, na ordem dos grupos. */
  aulas: AulaConvertida[]
  ignoradas: PaginaIgnorada[]
  problemas: ProblemaPagina[]
}

export type ContextoConversao = {
  cursos: Curso[]
  turmas: { codigo: string; curso: string; turno: Turno }[]
  faixas: Record<Turno, AulaNoTurno[]>
  disciplinasFora: string[]
  /** Nome do PDF (normalizado) → sigla do cadastro, para quando o PDF escreve o nome torto. */
  apelidos?: Record<string, string>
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

function acharCurso(
  nome: string,
  cursos: Curso[],
  apelidos: Record<string, string> = {},
): Curso | null {
  if (!nome) return null
  const alvo = normalizarTitulo(nome)
  const apelido = apelidos[alvo]
  if (apelido) {
    const apontado = cursos.find((c) => c.sigla.toUpperCase() === apelido.toUpperCase())
    if (apontado) return apontado
  }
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

function juntarPartes(atual: string, novo: string): string {
  if (!novo) return atual
  const partes = atual
    .split(" / ")
    .map((p) => p.trim())
    .filter(Boolean)
  for (const parte of novo.split(" / ").map((p) => p.trim()).filter(Boolean))
    if (!partes.includes(parte)) partes.push(parte)
  return partes.join(" / ")
}

export function converterPaginas(
  paginas: PaginaLida[],
  contexto: ContextoConversao = contextoAtual(),
): ResultadoConversao {
  const ignoradas: PaginaIgnorada[] = []
  const problemas: ProblemaPagina[] = []
  const vistas = new Map<string, number>()
  // Nível é por CURSO, não por grupo: o documento escreve "MECÂNICA - 611C" numa página e
  // "SUBSEQUENTE EM MECÂNICA-612C" em outra. A palavra que o próprio documento usa vence o formato
  // do código, e o que se decide aqui vale para todas as turmas daquele curso no documento.
  const nivelPorCurso = new Map<string, { nivel: NivelCurso | null; porPalavra: boolean }>()
  // Um grupo por (turma, turno). Tudo que a conferência decide é por grupo, nunca por linha.
  const grupos = new Map<string, TurmaConvertida>()
  const grupoDe = (
    codigo: string,
    turno: Turno | null,
    pagina: PaginaLida,
    titulo: ReturnType<typeof interpretarTitulo>,
    curso: Curso | null,
  ): TurmaConvertida => {
    const verbatim = pagina.titulo ?? ""
    const chave = `${codigo.toLowerCase()}|${turno ?? "sem turno"}`
    let grupo = grupos.get(chave)
    if (!grupo) {
      grupo = {
        codigo,
        cursoNoPdf: titulo.curso || verbatim,
        cursoSigla: curso?.sigla ?? null,
        turno,
        nivel: titulo.nivel,
        pagina: pagina.pagina,
        tituloVerbatim: verbatim,
        aulas: [],
        situacao: "ok",
        motivo: null,
      }
      grupos.set(chave, grupo)
    }
    return grupo
  }
  const marcarProblema = (grupo: TurmaConvertida, motivo: string) => {
    grupo.situacao = "problema"
    grupo.motivo = grupo.motivo ? `${grupo.motivo} · ${motivo}` : motivo
  }
  // Revisar nunca rebaixa um problema já marcado, e problema nunca volta para trás.
  const marcarRevisar = (grupo: TurmaConvertida) => {
    if (grupo.situacao === "ok") grupo.situacao = "revisar"
  }
  // A store guarda uma aula por (turma, turno, dia, faixa). Duas células no mesmo slot — o
  // documento divide a célula em grupos lado a lado — precisam virar uma aula, senão a segunda
  // sobrescreve a primeira sem ninguém ver.
  const escritas = new Map<string, AulaConvertida>()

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
    const codigo = CODIGO_TURMA.test(titulo.identificador) ? titulo.identificador : titulo.nomeTurma
    const curso = acharCurso(titulo.curso, contexto.cursos, contexto.apelidos)
    if (titulo.nivel) {
      const chaveCurso = titulo.curso || titulo.nomeTurma
      const atual = nivelPorCurso.get(chaveCurso)
      if (!atual || (titulo.nivelPorPalavra && !atual.porPalavra)) {
        nivelPorCurso.set(chaveCurso, { nivel: titulo.nivel, porPalavra: titulo.nivelPorPalavra })
      }
    }
    const motivoCurso = `Curso ${titulo.curso || pagina.titulo} não cadastrado.`
    // O nome que vai na aula: o do cadastro quando existe; o do PDF quando não. Ler a página mesmo
    // sem curso é o que permite dizer quais turmas têm grade — e só essas valem um cadastro.
    const nomeDoCurso = curso?.nome ?? (titulo.curso || pagina.titulo)
    if (!curso) problemas.push({ pagina: pagina.pagina, turma: titulo.nomeTurma, motivo: motivoCurso })
    const origem = vistas.get(codigo.toLowerCase())
    if (origem !== undefined) {
      const motivo = `Página repetida para esta turma: a página ${origem} já a definiu.`
      problemas.push({ pagina: pagina.pagina, turma: codigo, motivo })
      // Marca todos os grupos desta turma: a página repetida derruba o conteúdo dela, e quem
      // estiver olhando qualquer turno precisa ver que ali falta informação — não só o primeiro.
      const existentes = [...grupos.values()].filter((g) => g.codigo.toLowerCase() === codigo.toLowerCase())
      const alvos = existentes.length ? existentes : [grupoDe(codigo, null, pagina, titulo, curso)]
      for (const grupoTurma of alvos) marcarProblema(grupoTurma, motivo)
      continue
    }
    vistas.set(codigo.toLowerCase(), pagina.pagina)
    if (!pagina.blocos.length) {
      const motivo = "Grade vazia: a página anuncia a turma mas não tem nenhuma aula."
      problemas.push({ pagina: pagina.pagina, turma: codigo, motivo })
      marcarProblema(grupoDe(codigo, null, pagina, titulo, curso), motivo)
      continue
    }

    for (const bloco of pagina.blocos) {
      if (!DIAS.includes(bloco.dia)) {
        problemas.push({ pagina: pagina.pagina, turma: codigo, motivo: `Dia desconhecido: ${bloco.dia}.` })
        marcarRevisar(grupoDe(codigo, bloco.faixas[0]?.turno ?? null, pagina, titulo, curso))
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
          // A aula não tem para onde ir; o grupo fica marcado para a pessoa olhar, sem sumir.
          marcarRevisar(grupoDe(codigo, faixa.turno, pagina, titulo, curso))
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
        // Desacordo de relógio não costuma apagar hora de aula: grava e marca para revisar.
        const descompasso =
          inicio && inicio !== faixa.inicio ? { pdf: faixa.inicio, semestre: inicio } : null
        const notaDescompasso = descompasso
          ? `o PDF marca ${descompasso.pdf} e o semestre tem ${descompasso.semestre} na ${faixa.ordem}ª aula da ${faixa.turno}`
          : null
        const local = bloco.laboratorio ?? (fora ? "fora" : "")
        const chave = `${codigo.toLowerCase()}|${faixa.turno}|${bloco.dia}|${faixa.ordem}`
        const jaEscrita = escritas.get(chave)
        if (jaEscrita) {
          const outro = [bloco.disciplina ?? "", bloco.docentes.join(" / "), local]
            .filter(Boolean)
            .join(" · ")
          jaEscrita.aula.disciplina = juntarPartes(jaEscrita.aula.disciplina, bloco.disciplina ?? "")
          jaEscrita.aula.docente = juntarPartes(jaEscrita.aula.docente, bloco.docentes.join(" / "))
          jaEscrita.aula.local = juntarPartes(jaEscrita.aula.local, local)
          jaEscrita.laboratorio = [jaEscrita.laboratorio, bloco.laboratorio]
            .filter(Boolean)
            .join(" / ")
          jaEscrita.ambigua = true
          jaEscrita.estado = "revisar"
          jaEscrita.nota = [jaEscrita.nota, `outro grupo no mesmo slot: ${outro}`]
            .filter(Boolean)
            .join(" · ")
          continue
        }
        const convertida: AulaConvertida = {
          aula: {
            curso: nomeDoCurso,
            codigo,
            turno: faixa.turno,
            dia: bloco.dia as Dia,
            faixa: faixa.ordem,
            disciplina: bloco.disciplina ?? "",
            docente: bloco.docentes.join(" / "),
            local,
          },
          ambigua: bloco.revisar,
          horario: { inicio: faixa.inicio, fim: faixa.fim },
          estado: descompasso ? "revisar" : estado,
          acao,
          nota: [nota, descompasso ? notaDescompasso : null].filter(Boolean).join(" · "),
          laboratorio: bloco.laboratorio,
          descompasso,
          pagina: pagina.pagina,
          tituloVerbatim: pagina.titulo,
        }
        grupoDe(codigo, faixa.turno, pagina, titulo, curso).aulas.push(convertida)
        escritas.set(chave, convertida)
      }
    }
    if (!curso) {
      // O curso falta, mas a grade foi lida: marca os grupos criados para a tela oferecer o cadastro
      // sabendo quantas aulas estão presas ali. Sem blocos, fica o registro sem turno.
      const criados = [...grupos.values()].filter((g) => g.codigo.toLowerCase() === codigo.toLowerCase())
      const alvos = criados.length ? criados : [grupoDe(codigo, null, pagina, titulo, null)]
      for (const grupoTurma of alvos) marcarProblema(grupoTurma, `${motivoCurso} Importe os cursos antes.`)
    }
  }
  // Situação do grupo: problema fica; senão qualquer aula imperfeita leva o grupo a revisar.
  const turmas = [...grupos.values()]
  for (const grupo of turmas) {
    if (grupo.situacao !== "problema" && grupo.aulas.some((a) => a.estado !== "ok")) grupo.situacao = "revisar"
  }
  // Fecha o nível de cada grupo pelo que se decidiu para o curso inteiro, não pela página que abriu o
  // grupo: a primeira página de um curso pode ser a que não diz nada.
  for (const grupo of grupos.values()) {
    const doCurso = nivelPorCurso.get(grupo.cursoNoPdf)
    if (doCurso?.nivel) grupo.nivel = doCurso.nivel
  }

  return { turmas, aulas: turmas.flatMap((t) => t.aulas), ignoradas, problemas }
}

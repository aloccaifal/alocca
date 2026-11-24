import { aplicarHorarioOficial, type AulaDoHorario } from "../classes/store"
import { turmasAtuais } from "../classes/store"
import { dias, horariosPorTurno, type Dia } from "../classes/detail-data"
import type { Turno } from "../classes/classes-data"
import { usuario } from "../layout/header-data"
import { cursosAtuais, disciplinasForaAtuais, salaAtual, salasAtuais } from "../registry/registry-store"
import type { Sala } from "../allocation/rooms-data"
import {
  diaPl,
  normalizarTitulo,
  numeroPl,
  repetidaAntes,
  textoPl,
  type ConfigImportacao,
} from "../import/spreadsheet"

import { tiposMudanca, type TipoMudanca } from "./schedule-data"
import { recordScheduleImport } from "./schedule-store"

export type LinhaHorario = {
  cursoSigla: string
  cursoNome: string
  codigo: string
  turnoTxt: string
  turno: Turno | null
  diaTxt: string
  dia: number
  faixa: number | null
  disciplina: string
  docente: string
  labTxt: string
  lab: Sala | null
  fora: boolean
}

const TURNO_POR_TEXTO: Record<string, Turno> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
}

function cursoDaPlanilha(valor: string) {
  const alvo = normalizarTitulo(valor)
  if (!alvo) return null
  return (
    cursosAtuais().find(
      (c) => c.sigla.toLowerCase() === alvo || c.nome.toLowerCase() === alvo,
    ) ?? null
  )
}

function laboratorioDaPlanilha(valor: string): Sala | null {
  const bruto = valor.trim()
  if (!bruto) return null
  const codigo = bruto.toUpperCase()
  const porCodigo = salaAtual(codigo)
  if (porCodigo) return porCodigo
  const nome = normalizarTitulo(bruto)
  return salasAtuais().find((s) => s.lab && normalizarTitulo(s.lab) === nome) ?? null
}

export function configHorarioOficial(): ConfigImportacao<LinhaHorario> {
  return {
    titulo: "Importar o horário oficial por planilha",
    arquivoModelo: "modelo_horario_oficial.csv",
    chave: "a mesma turma, dia e aula",
    instrucoes: [
      "Uma linha por aula: turma, dia e faixa de horário. Aulas seguidas da mesma disciplina ocupam uma linha cada.",
      "Turma que ainda não existe é criada sem estimativa de alunos; a existente é reaproveitada pelo código, sem diferenciar maiúsculas.",
      "Disciplina da lista de fora da sala deixa a sala de referência livre na faixa.",
    ],
    campos: [
      { chave: "curso", titulo: "Curso", obrigatorio: true, instrucao: "Sigla ou nome do curso cadastrado.", exemplo: "DS" },
      { chave: "turma", titulo: "Turma", obrigatorio: true, instrucao: "Código da turma, como se lê na tela.", exemplo: "914C" },
      { chave: "turno", titulo: "Turno", obrigatorio: true, instrucao: "Manhã, Tarde ou Noite.", exemplo: "Manhã" },
      { chave: "dia", titulo: "Dia", obrigatorio: true, instrucao: "Segunda a Sexta.", exemplo: "Segunda" },
      { chave: "aula", titulo: "Aula", obrigatorio: true, instrucao: "Número da faixa no turno: 1 a 6.", exemplo: 1 },
      { chave: "disc", titulo: "Disciplina", obrigatorio: true, exemplo: "Matemática" },
      { chave: "doc", titulo: "Docente", exemplo: "Helena Duarte" },
      { chave: "lab", titulo: "Laboratório", instrucao: "Código da sala ou o nome do laboratório no horário. Vazio: a aula fica na sala de referência.", exemplo: "" },
    ],
    exemplo: [
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Segunda", aula: 1, disc: "Matemática", doc: "Helena Duarte", lab: "" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Segunda", aula: 2, disc: "Matemática", doc: "Helena Duarte", lab: "" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Segunda", aula: 3, disc: "Banco de Dados", doc: "Caio Ramos", lab: "LAB. 1-02 (40)" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Terça", aula: 1, disc: "Educação Física", doc: "Rafael Soares", lab: "" },
      { curso: "DS", turma: "911c", turno: "Manhã", dia: "Quinta", aula: 1, disc: "Filosofia", doc: "Igor Fontes", lab: "" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Segunda", aula: 1, disc: "Física", doc: "Otávio Prado", lab: "" },
      { curso: "MEC", turma: "311C", turno: "Manhã", dia: "Segunda", aula: 1, disc: "Desenho Mecânico", doc: "", lab: "" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Sábado", aula: 1, disc: "Matemática", doc: "", lab: "" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Quarta", aula: 7, disc: "Química", doc: "", lab: "" },
      { curso: "DS", turma: "921C", turno: "Manhã", dia: "Quarta", aula: 1, disc: "Química", doc: "", lab: "" },
      { curso: "DS", turma: "914C", turno: "Manhã", dia: "Quarta", aula: 2, disc: "Redes", doc: "", lab: "LAB 9-99" },
    ],
    ler: (b) => {
      const curso = cursoDaPlanilha(b.curso)
      const turnoTxt = textoPl(b.turno)
      const turno = TURNO_POR_TEXTO[normalizarTitulo(turnoTxt)] ?? null
      const labTxt = textoPl(b.lab)
      const disciplina = textoPl(b.disc)
      return {
        cursoSigla: curso?.sigla ?? "",
        cursoNome: curso?.nome ?? textoPl(b.curso),
        codigo: textoPl(b.turma).toUpperCase(),
        turnoTxt,
        turno,
        diaTxt: textoPl(b.dia),
        dia: diaPl(b.dia),
        faixa: numeroPl(b.aula),
        disciplina,
        docente: textoPl(b.doc),
        labTxt,
        lab: laboratorioDaPlanilha(labTxt),
        fora: disciplinasForaAtuais().some((d) => d.toLowerCase() === disciplina.toLowerCase()),
      }
    },
    validar: (l, i, todas) => {
      if (!l.cursoSigla) return { problema: `Curso ${l.cursoNome || "vazio"} não cadastrado: importe os cursos antes` }
      if (!l.codigo) return { problema: "Turma não informada" }
      if (!l.turno) return { problema: `Turno inválido: ${l.turnoTxt || "vazio"}` }
      if (l.dia < 0) return { problema: `Dia inválido: ${l.diaTxt || "vazio"} (use Segunda a Sexta)` }
      const faixas = horariosPorTurno[l.turno].length
      if (l.faixa == null || l.faixa < 1 || l.faixa > faixas || l.faixa % 1)
        return { problema: `Aula deve ser de 1 a ${faixas} na ${l.turno.toLowerCase()}` }
      if (!l.disciplina) return { problema: "Disciplina não informada" }
      if (l.labTxt && !l.lab)
        return { problema: `Laboratório ${l.labTxt} não associado a uma sala: use o código da sala cadastrada` }

      const existente = turmaPorCodigo(l.codigo)
      if (existente && existente.turno !== l.turno)
        return { problema: `A turma ${existente.codigo} é do turno da ${existente.turno.toLowerCase()}` }
      if (existente && existente.curso !== l.cursoNome)
        return { problema: `A turma ${existente.codigo} é do curso ${existente.curso}` }
      const mesmaNaPlanilha = todas
        .slice(0, i)
        .some((x) => x.codigo === l.codigo && (x.turno !== l.turno || x.cursoSigla !== l.cursoSigla))
      if (!existente && mesmaNaPlanilha)
        return { problema: `A turma ${l.codigo} aparece com outro curso ou turno na planilha` }

      const repetida = repetidaAntes(todas, i, (x) => `${x.codigo}|${x.dia}|${x.faixa}|${x.turno}`)
      if (repetida) return { problema: `A turma já tem aula neste dia e faixa de horário na linha ${repetida}` }

      if (!existente) return { acao: "inclui", nota: `turma nova${l.lab ? `; no ${l.lab.codigo}` : ""}` }
      return {
        acao: "atualiza",
        nota: l.lab ? `no ${l.lab.codigo}` : l.fora ? "fora da sala" : "sala de referência",
      }
    },
    resumo: (linhas) => {
      const porCodigo = new Map<string, { codigo: string; n: number; nova: boolean }>()
      for (const l of linhas) {
        const atual = porCodigo.get(l.codigo) ?? { codigo: l.codigo, n: 0, nova: !turmaPorCodigo(l.codigo) }
        atual.n += 1
        porCodigo.set(l.codigo, atual)
      }
      return [...porCodigo.values()].map(
        (x) =>
          `${x.codigo}: ${x.n} ${x.n === 1 ? "aula" : "aulas"}${x.nova ? " (turma nova)" : ""}`,
      )
    },
    colunas: ["Turma", "Dia e aula", "Disciplina", "Docente", "Local"],
    celulas: (l) => [
      `${l.codigo} · ${l.cursoNome}`,
      `${l.dia >= 0 ? dias[l.dia] : l.diaTxt}, ${l.faixa ?? "?"}ª aula (${l.turno ?? l.turnoTxt})`,
      l.disciplina,
      l.docente || "—",
      l.lab ? l.lab.codigo : l.labTxt || (l.fora ? "fora da sala" : "sala de referência"),
    ],
    gravar: (linhas, arquivo) => gravarPlanilhaNaTela(linhas, arquivo),
  }
}

/**
 * Leva as linhas da planilha para a tela e registra a importação. Com `versao`, o número é o que o
 * banco deu; sem ela, a tela conta a próxima.
 */
export function gravarPlanilhaNaTela(linhas: LinhaHorario[], arquivo: string, versao?: number) {
  const aulas: AulaDoHorario[] = linhas.map((l) => ({
    curso: l.cursoNome,
    codigo: l.codigo,
    turno: l.turno!,
    dia: dias[l.dia] as Dia,
    faixa: l.faixa!,
    disciplina: l.disciplina,
    docente: l.docente,
    local: l.lab ? l.lab.codigo : l.fora ? "fora" : "",
  }))
  const { mudancas } = aplicarHorarioOficial(aulas)
  recordScheduleImport({
    arquivo,
    paginas: null,
    por: usuario.nome,
    mudancas,
    ...(versao === undefined ? {} : { versao }),
  })
}

function turmaPorCodigo(codigo: string) {
  return turmasAtuais().find((t) => t.codigo.toLowerCase() === codigo.toLowerCase()) ?? null
}

/**
 * Indicadores da nova versão, contados da própria lista de mudanças.
 * A aula em conflito também mudou: conta entre as alteradas.
 */
export function contarMudancas(mudancas: { tipo: string }[]) {
  const conta = (tipo: TipoMudanca) => mudancas.filter((m) => m.tipo === tipo).length
  return {
    incluidas: conta("Incluída"),
    alteradas: conta("Alterada") + conta("Em conflito"),
    removidas: conta("Removida"),
    conflitos: conta("Em conflito"),
  }
}

export function mudancasFiltradas<L extends { tipo: string; turma: string; disc: string }>(
  mudancas: L[],
  { tipo, termo }: { tipo: TipoMudanca | ""; termo: string },
): L[] {
  const busca = normalizarTitulo(termo)
  return mudancas.filter(
    (m) =>
      (!tipo || m.tipo === tipo) &&
      (!busca || `${m.turma} ${m.disc}`.toLowerCase().includes(busca)),
  )
}

export { tiposMudanca }
export type { TipoMudanca }

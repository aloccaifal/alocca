import type { alocacao, cadastros } from "@aloca/contracts"

import { dataNoCampus } from "../shared/date-text"

import type { Situacao } from "./classes-data"
import { dias, type Dia } from "./detail-data"
import type { AulaGrade, AulaSemSala, DadosTurma, DisciplinaDaTurma, TipoAula } from "./detail-logic"

const situacoes: Record<alocacao.SituacaoDaTurma, Situacao> = {
  sem_sala: "sem-sala",
  sem_estimativa: "sem-estimativa",
  acima_da_capacidade: "acima-capacidade",
  sobra_de_cadeiras: "sobra-cadeiras",
  alocada: "alocada",
}

/** "07:00" vira "7h00", o rótulo que a grade mostra. */
export function rotuloDoHorario(inicio: string): string {
  const [hora, minuto] = inicio.split(":")
  return `${Number(hora)}h${minuto}`
}

function tipoDaAula(aula: alocacao.AulaDaTurma): TipoAula {
  if (aula.foraDaSala === "laboratorio") return "laboratorio"
  if (aula.foraDaSala === "disciplina_fora_da_sala") return "fora"
  return "referencia"
}

function docentesDaDisciplina(d: alocacao.DisciplinaDaTurma): string | null {
  return d.docentes.join(" / ") || null
}

/** A aula é de outro turno que o da turma (contraturno): as faixas dela são de lá. */
function deContraturno(t: alocacao.TurmaDetalhada, aula: alocacao.AulaDaTurma): boolean {
  return aula.faixas.some((f) => f.turno !== t.turno.nome)
}

/**
 * Uma célula por (dia, faixa do turno). A grade tem os cinco dias de segunda a sexta,
 * como a tela hoje; as aulas de sábado (diaSemana 6) não cabem nela e vão para a lista própria
 * (`aulasDeSabadoDoBanco`). A aula do contraturno também fica fora: a
 * faixa de mesma ordem do turno da turma é outro horário (ver `aulasNoContraturnoDoBanco`).
 */
export function gradeDoBanco(t: alocacao.TurmaDetalhada, faixas: cadastros.FaixaDoTurno[]): AulaGrade[] {
  const porCelula = new Map<string, { aula: alocacao.AulaDaTurma; disciplina: alocacao.DisciplinaDaTurma }>()
  for (const disciplina of t.disciplinas) {
    for (const aula of disciplina.aulas) {
      if (deContraturno(t, aula)) continue
      for (const faixa of aula.faixas) {
        const chave = `${aula.diaSemana}-${faixa.ordem}`
        // O serviço traz também a versão que só começa depois (a aula trocada para setembro, por
        // exemplo): na faixa vale a que começou antes, que é a de hoje.
        const atual = porCelula.get(chave)
        if (!atual || aula.vigenteDesde < atual.aula.vigenteDesde) porCelula.set(chave, { aula, disciplina })
      }
    }
  }

  const celulas: AulaGrade[] = []
  dias.forEach((dia, indice) => {
    const diaSemana = indice + 1
    for (const faixa of faixas) {
      const base = { dia, periodo: faixa.ordem, horario: rotuloDoHorario(faixa.inicio) }
      const achada = porCelula.get(`${diaSemana}-${faixa.ordem}`)
      if (!achada) {
        celulas.push({ ...base, chave: `vaga-${diaSemana}-${faixa.ordem}`, disciplina: "Aula vaga", sala: null, tipo: "vaga", docente: null })
        continue
      }
      const { aula, disciplina } = achada
      celulas.push({
        ...base,
        chave: `${aula.id}-${diaSemana}-${faixa.ordem}`,
        disciplina: disciplina.disciplina.nome,
        sala: aula.sala?.codigo ?? null,
        tipo: tipoDaAula(aula),
        docente: docentesDaDisciplina(disciplina),
        aulaId: aula.id,
        disciplinaTurmaId: disciplina.id,
      })
    }
  })
  return celulas
}

const SABADO = "Sábado" as Dia

/**
 * As aulas de sábado, com sala ou sem: a grade é de segunda a sexta, e sem esta lista a aula de
 * sábado não teria onde ser alterada nem excluída.
 */
export function aulasDeSabadoDoBanco(t: alocacao.TurmaDetalhada): (AulaGrade & { aulaId: number; disciplinaTurmaId: number })[] {
  return t.disciplinas.flatMap((disciplina) =>
    disciplina.aulas
      .filter((aula) => aula.diaSemana === 6)
      .map((aula) => {
        const [primeira] = [...aula.faixas].sort((a, b) => a.ordem - b.ordem)
        return {
          chave: `sabado-${aula.id}`,
          dia: SABADO,
          periodo: primeira?.ordem ?? 1,
          horario: primeira ? rotuloDoHorario(primeira.inicio) : "",
          disciplina: disciplina.disciplina.nome,
          sala: aula.sala?.codigo ?? null,
          tipo: tipoDaAula(aula),
          docente: docentesDaDisciplina(disciplina),
          aulaId: aula.id,
          disciplinaTurmaId: disciplina.id,
        }
      }),
  )
}

/**
 * As aulas que dividem a faixa com a aula que a grade mostra: a turma dividida em laboratórios
 * (RF021) ou em grupos tem mais de uma aula na mesma faixa, e a grade mostra uma por célula. Sem
 * esta lista, o outro grupo não teria onde ser alterado (RF023). A versão que só começa depois que
 * a da célula termina não entra: ela é a mesma aula mudada, e não outro grupo.
 */
export function aulasNaMesmaFaixaDoBanco(
  t: alocacao.TurmaDetalhada,
  faixas: cadastros.FaixaDoTurno[],
): (AulaGrade & { aulaId: number; disciplinaTurmaId: number })[] {
  const naCelula = new Map<string, alocacao.AulaDaTurma>()
  const grade = gradeDoBanco(t, faixas)
  const porId = new Map(t.disciplinas.flatMap((d) => d.aulas.map((a) => [a.id, a] as const)))
  for (const celula of grade) {
    const aula = celula.aulaId === undefined ? undefined : porId.get(celula.aulaId)
    if (aula) naCelula.set(`${aula.diaSemana}-${celula.periodo}`, aula)
  }
  const mostradas = new Set(grade.flatMap((c) => (c.aulaId === undefined ? [] : [c.aulaId])))
  return t.disciplinas.flatMap((disciplina) =>
    disciplina.aulas
      .filter((aula) => !mostradas.has(aula.id) && !deContraturno(t, aula) && aula.diaSemana <= dias.length)
      .filter((aula) =>
        aula.faixas.some((f) => {
          const outra = naCelula.get(`${aula.diaSemana}-${f.ordem}`)
          return outra !== undefined && (outra.vigenteAte === null || aula.vigenteDesde <= outra.vigenteAte)
        }),
      )
      .map((aula) => {
        const [primeira] = [...aula.faixas].sort((a, b) => a.ordem - b.ordem)
        return {
          chave: `mesma-faixa-${aula.id}`,
          dia: dias[aula.diaSemana - 1],
          periodo: primeira?.ordem ?? 1,
          horario: primeira ? rotuloDoHorario(primeira.inicio) : "",
          disciplina: disciplina.disciplina.nome,
          sala: aula.sala?.codigo ?? null,
          tipo: tipoDaAula(aula),
          docente: docentesDaDisciplina(disciplina),
          aulaId: aula.id,
          disciplinaTurmaId: disciplina.id,
        }
      }),
  )
}

/** As aulas da turma em outro turno, uma por aula, para a lista fora da grade. */
export function aulasNoContraturnoDoBanco(
  t: alocacao.TurmaDetalhada,
): (AulaGrade & { turno: string; aulaId: number; disciplinaTurmaId: number })[] {
  return t.disciplinas.flatMap((disciplina) =>
    disciplina.aulas
      .filter((aula) => deContraturno(t, aula) && aula.diaSemana <= dias.length)
      .map((aula) => {
        const [primeira] = [...aula.faixas].sort((a, b) => a.ordem - b.ordem)
        return {
          chave: `contraturno-${aula.id}`,
          dia: dias[aula.diaSemana - 1],
          periodo: primeira?.ordem ?? 1,
          horario: primeira ? rotuloDoHorario(primeira.inicio) : "",
          turno: primeira?.turno ?? "",
          disciplina: disciplina.disciplina.nome,
          sala: aula.sala?.codigo ?? null,
          tipo: tipoDaAula(aula),
          docente: docentesDaDisciplina(disciplina),
          aulaId: aula.id,
          disciplinaTurmaId: disciplina.id,
        }
      }),
  )
}

export function dadosDoBanco(t: alocacao.TurmaDetalhada): DadosTurma {
  return {
    situacao: situacoes[t.situacao],
    sala: t.salaReferencia?.codigo ?? null,
    cadeiras: t.salaReferencia?.capacidade ?? null,
    estimativa: t.estimativaAlunos,
    quantidade: t.quantidadeConsiderada,
    // O bloco não vem na turma do banco; o campo só é exibido quando há valor.
    bloco: "—",
    aulasNaSemana: t.disciplinas.reduce((total, d) => total + d.aulas.length, 0),
    origem: t.origemCadastro === "horario_oficial" ? "horário oficial" : "inclusão manual",
    turmaOrigem: t.turmaOrigem?.nome ?? null,
    estimativaAlteradaEm: t.estimativaAlteradaEm ? dataNoCampus(t.estimativaAlteradaEm) : null,
  }
}

const rotuloOrigem: Record<TipoAula, string> = {
  referencia: "Sala de referência",
  laboratorio: "Horário oficial",
  fora: "Disciplina fora da sala",
  vaga: "",
}

/**
 * De onde vem a sala da disciplina: a origem gravada na alocação vale mais que o tipo da aula. Sem isso,
 * a disciplina ajustada para outra sala aparecia como "Sala de referência".
 */
function origemDaDisciplina(d: alocacao.DisciplinaDaTurma): string {
  // A mesma aula que dá a sala mostrada dá a origem: com versões da aula misturadas, as duas não se separam.
  const daSala = d.aulas.find((a) => a.sala) ?? d.aulas[0]
  if (!daSala) return ""
  if (daSala.sala?.origem === "ajuste_disciplina") return "Ajuste da disciplina"
  if (daSala.sala?.origem === "encaixe") return "Encaixe"
  return rotuloOrigem[tipoDaAula(daSala)]
}

export function disciplinasDoBanco(t: alocacao.TurmaDetalhada): (DisciplinaDaTurma & { id: number })[] {
  return t.disciplinas.map((d) => {
    return {
      id: d.id,
      disciplina: d.disciplina.nome,
      docente: docentesDaDisciplina(d) ?? "—",
      alunos: d.quantidadeAlunos ?? t.quantidadeConsiderada,
      sala: d.aulas.find((a) => a.sala)?.sala?.codigo ?? null,
      origem: origemDaDisciplina(d),
      ajustaSala: d.aulas.some((a) => a.foraDaSala === null),
      foraDaSala: d.aulas.length > 0 && d.aulas.every((a) => a.foraDaSala === "disciplina_fora_da_sala"),
    }
  })
}

const nomesDosDias = [...dias, "Sábado"]

export function aulasSemSalaDoBanco(t: alocacao.TurmaDetalhada): AulaSemSala[] {
  return t.disciplinas.flatMap((d) =>
    d.aulas
      .filter((a) => !a.sala && !a.foraDaSala)
      .map((a) => {
        const inicio = a.faixas[0] ? `, ${rotuloDoHorario(a.faixas[0].inicio)}` : ""
        return {
          id: String(a.id),
          disciplina: d.disciplina.nome,
          quando: `${nomesDosDias[a.diaSemana - 1] ?? "Dia"}${inicio}`,
          motivo: "Aula sem sala",
        }
      }),
  )
}

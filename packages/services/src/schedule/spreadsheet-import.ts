/**
 * Horário oficial por planilha modelo (RF025; RN07, RN44).
 *
 * A planilha é outro leitor do horário: devolve as aulas no mesmo formato do leitor do PDF, e a
 * tela segue com a mesma prévia e a mesma confirmação (`previaDaNovaVersao` e
 * `importarHorarioOficial`, com o formato "planilha"). A leitura não grava nada.
 *
 * As colunas e as recusas seguem o protótipo. O sábado é aceito, como no PDF e no banco.
 */
import { type Executor, schema } from "@aloca/database"
import { cadastros, horario as c } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { lerSemestre } from "../allocation/periods"
import { chaveDoNome } from "../common"
import { bytesDoArquivo, gerarModelo, lerPlanilha, textoDaCelula } from "../imports/spreadsheet"
import { alteracao, consulta } from "../operation"
import { className, classCode } from "./records"

const DIAS: Readonly<Record<string, c.AulaImportada["dia"]>> = {
  segunda: "Segunda",
  terca: "Terça",
  quarta: "Quarta",
  quinta: "Quinta",
  sexta: "Sexta",
  sabado: "Sábado",
}
const TURNOS: Readonly<Record<string, c.AulaImportada["turno"]>> = { manha: "Manhã", tarde: "Tarde", noite: "Noite" }

const hora = (t: string) => t.slice(0, 5)

/** Turnos e faixas do semestre: a aula da planilha diz só o número da faixa. */
async function faixasDoSemestre(db: Executor, semestreId: number) {
  const linhas = await db
    .select({ turno: schema.turno.nome, ordem: schema.faixaHorario.ordem, inicio: schema.faixaHorario.inicio, fim: schema.faixaHorario.fim })
    .from(schema.faixaHorario)
    .innerJoin(schema.turno, eq(schema.turno.id, schema.faixaHorario.turnoId))
    .where(eq(schema.faixaHorario.semestreId, semestreId))
  const porTurno = new Map<string, Map<number, { inicio: string; fim: string }>>()
  for (const l of linhas) {
    const faixas = porTurno.get(l.turno) ?? new Map()
    faixas.set(l.ordem, { inicio: hora(l.inicio), fim: hora(l.fim) })
    porTurno.set(l.turno, faixas)
  }
  return porTurno
}

/** "1ª aula 07:00 às 07:50" de cada turno, para as instruções. */
function faixasPorExtenso(porTurno: Map<string, Map<number, { inicio: string; fim: string }>>) {
  return ["Manhã", "Tarde", "Noite"]
    .filter((t) => porTurno.has(t))
    .map((t) => {
      const faixas = [...porTurno.get(t)!.entries()].sort(([a], [b]) => a - b)
      return `${t}: ${faixas.map(([ordem, f]) => `${ordem}ª aula ${f.inicio} às ${f.fim}`).join("; ")}.`
    })
}

/** A planilha modelo do horário, com as faixas do semestre nas instruções (RF025, RF088). */
export const planilhaModeloDoHorario = consulta({
  area: "horario_oficial",
  entrada: c.planilhaModeloDoHorario,
  async executar(ctx, { semestreId }) {
    const semestre = await lerSemestre(ctx.db, semestreId)
    const faixas = faixasPorExtenso(await faixasDoSemestre(ctx.db, semestre.id))
    return gerarModelo({
      titulo: `Horário oficial ${semestre.codigo}`,
      arquivo: `modelo_horario_oficial_${semestre.codigo}.xlsx`,
      instrucoes: [
        "Uma linha por aula: turma, dia e faixa de horário. Aulas seguidas da mesma disciplina ocupam uma linha cada.",
        "Turmas que ainda não existem são criadas; as existentes são reaproveitadas pelo nome, sem diferenciar maiúsculas de minúsculas (RN07).",
        "Disciplinas da lista de disciplinas fora da sala (como Educação Física) deixam a sala de referência livre na faixa de horário.",
        "Os cursos precisam estar cadastrados. O laboratório pode ser o código da sala ou o nome dele no horário oficial.",
        ...(faixas.length ? ["Faixas de horário do semestre:", ...faixas] : ["O semestre ainda não tem faixas de horário: cadastre as faixas antes de importar."]),
      ],
      chave: null,
      colunas: c.COLUNAS_DA_PLANILHA_DO_HORARIO,
    })
  },
})

interface Cadastrados {
  cursos: { sigla: string; nome: string; nivel: cadastros.NivelDeEnsino; chaves: string[] }[]
  faixas: Map<string, Map<number, { inicio: string; fim: string }>>
  /** Turma do semestre pelo nome sem caixa ("914c manhã"), com a sigla do curso. */
  turmas: Map<string, { nome: string; curso: string }>
  /** Sala pelo código e pelo nome no horário, sem caixa: o texto que a aula guarda. */
  laboratorios: Map<string, string>
}

async function lerCadastrados(db: Executor, semestreId: number): Promise<Cadastrados> {
  const [cursos, faixas, turmas, salas] = await Promise.all([
    db.select({ id: schema.curso.id, sigla: schema.curso.sigla, nome: schema.curso.nome, nivel: schema.curso.nivel }).from(schema.curso),
    faixasDoSemestre(db, semestreId),
    db
      .select({ nome: schema.turma.nome, curso: schema.curso.sigla })
      .from(schema.turma)
      .innerJoin(schema.curso, eq(schema.curso.id, schema.turma.cursoId))
      .where(eq(schema.turma.semestreId, semestreId)),
    db
      .select({ codigo: schema.sala.codigo, nomeNoHorario: schema.sala.nomeNoHorario })
      .from(schema.sala)
      .where(eq(schema.sala.situacao, "ativa")),
  ])
  const laboratorios = new Map<string, string>()
  for (const s of salas) {
    laboratorios.set(chaveDoNome(s.codigo), s.codigo)
    // O nome no horário vence o código igual: é o que o PDF grava.
    if (s.nomeNoHorario) laboratorios.set(chaveDoNome(s.nomeNoHorario), s.nomeNoHorario)
  }
  return {
    cursos: cursos.map((x) => ({ ...x, chaves: [chaveDoNome(x.sigla), chaveDoNome(x.nome)] })),
    faixas,
    turmas: new Map(turmas.map((t) => [t.nome.toLowerCase(), t])),
    laboratorios,
  }
}

class Problema extends Error {}
const problema = (mensagem: string): never => {
  throw new Problema(mensagem)
}

/** Confere uma linha e devolve a aula no formato do leitor do PDF. */
function lerLinha(v: Record<string, string>, ctx: Cadastrados): c.AulaImportada {
  const curso = ctx.cursos.find((x) => x.chaves.includes(chaveDoNome(v.curso)))
  if (!curso) problema(`Curso ${v.curso || "vazio"} não cadastrado: importe os cursos antes`)
  const turno = TURNOS[chaveDoNome(v.turno)]
  // "914C Manhã" vale como "914C": o turno já tem coluna própria.
  const codigo = turno ? v.turma.replace(new RegExp(`\\s+${turno}$`, "i"), "").trim() : v.turma
  if (!codigo) problema("Turma não informada")
  if (!turno) problema(`Turno inválido: ${v.turno || "vazio"}`)
  const dia = DIAS[chaveDoNome(v.dia).replace(/[- ]feira$/, "")]
  if (!dia) problema(`Dia inválido: ${v.dia || "vazio"} (use Segunda a Sábado)`)
  const faixas = ctx.faixas.get(turno)
  if (!faixas?.size) problema(`O semestre não tem faixas de horário na ${turno.toLowerCase()}: cadastre as faixas antes`)
  const ordem = Number(v.aula.replace(/ª.*$/, "").trim())
  const faixa = Number.isInteger(ordem) ? faixas!.get(ordem) : undefined
  if (!faixa) problema(`Aula deve ser de 1 a ${Math.max(...faixas!.keys())} na ${turno.toLowerCase()}`)
  if (!v.disciplina) problema("Disciplina não informada")
  let lab: string | null = null
  if (v.laboratorio) {
    lab = ctx.laboratorios.get(chaveDoNome(v.laboratorio)) ?? null
    if (!lab) problema(`Laboratório ${v.laboratorio} não associado a uma sala: associe na importação do PDF ou use o código da sala`)
  }
  const existente = ctx.turmas.get(className(codigo, turno).toLowerCase())
  if (existente && existente.curso !== curso!.sigla) problema(`A turma ${existente.nome} é do curso ${existente.curso}`)
  return {
    // A turma que já existe fica com a grafia do cadastro (RN07: o nome não diferencia caixa).
    schoolClass: existente ? classCode(existente.nome) : codigo,
    turno,
    courseAcronym: curso!.sigla,
    courseName: curso!.nome,
    nivel: cadastros.ROTULO_DO_NIVEL_DE_ENSINO[curso!.nivel] as c.AulaImportada["nivel"],
    dia: dia!,
    order: ordem,
    inicio: faixa!.inicio,
    fim: faixa!.fim,
    disciplina: v.disciplina,
    docente: v.docente || null,
    lab,
  }
}

/**
 * Lê a planilha do horário e confere cada linha, sem gravar (RF025, RF089). As aulas lidas seguem
 * para `previaDaNovaVersao` e `importarHorarioOficial` com `formato: "planilha"`.
 */
export const lerPlanilhaDoHorario = alteracao({
  area: "horario_oficial",
  entrada: c.lerPlanilhaDoHorario,
  async executar(ctx, { semestreId, arquivo }): Promise<c.LeituraDaPlanilhaDoHorario> {
    const semestre = await lerSemestre(ctx.db, semestreId)
    const lidas = await lerPlanilha(await bytesDoArquivo(arquivo), c.COLUNAS_DA_PLANILHA_DO_HORARIO)
    const contexto = await lerCadastrados(ctx.db, semestre.id)

    const lessons: c.AulaImportada[] = []
    const problemas: c.LinhaDoHorarioComProblema[] = []
    /** A primeira linha de cada turma, dia e faixa; e o curso e a grafia de cada turma nova. */
    const vistas = new Map<string, number>()
    const primeira = new Map<string, { curso: string; codigo: string; linha: number }>()
    for (const { linha, valores } of lidas) {
      const v = Object.fromEntries(Object.entries(valores).map(([chave, valor]) => [chave, textoDaCelula(valor)]))
      try {
        const aula = lerLinha(v, contexto)
        const turma = className(aula.schoolClass, aula.turno).toLowerCase()
        const outra = primeira.get(turma)
        if (outra && outra.curso !== aula.courseAcronym) problema(`A turma ${outra.codigo} aparece com outro curso na linha ${outra.linha}`)
        const chave = `${turma}|${aula.dia}|${aula.order}`
        const repetida = vistas.get(chave)
        if (repetida) problema(`A turma já tem aula neste dia e faixa de horário na linha ${repetida}`)
        vistas.set(chave, linha)
        if (outra) aula.schoolClass = outra.codigo
        else primeira.set(turma, { curso: aula.courseAcronym, codigo: aula.schoolClass, linha })
        lessons.push(aula)
      } catch (erro) {
        if (!(erro instanceof Problema)) throw erro
        problemas.push({ linha, valores: v, problema: erro.message })
      }
    }
    return { lessons, problemas, linhas: lidas.length }
  },
})

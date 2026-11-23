/**
 * Importação dos usos fixos não letivos e das destinações do semestre por
 * planilha modelo (RF095; RN28, RN31, RN33).
 *
 * Uma linha por sala e turno. A linha passa por `registrarUsoFixo` e
 * `destinarSala`, como na tela: a sala precisa estar ativa e livre no turno o
 * semestre todo, e não pode ser sala de referência de uma turma nesse turno.
 * O uso fixo ou a destinação que a sala já tem no turno sai, pela operação de
 * remover, e dá lugar ao da planilha; se o novo não entrar, o antigo fica.
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"

import { chaveDoNome } from "../common"
import { type Importacao, problema, type SemestreDaImportacao } from "../imports/engine"
import { normalizarTitulo } from "../imports/spreadsheet"
import { opcao, texto } from "../imports/values"
import { destinarSala, registrarUsoFixo, removerDestinacao, removerUsoFixo } from "./fixed-uses"

interface LinhaDoUso {
  destinacao: boolean
  sala: string
  turno: string
  atividade: string
  curso: string
}

/** A sala e o turno da linha, e o que a sala já tem no turno do semestre. */
async function lugarDaLinha(db: Executor, linha: LinhaDoUso, semestre: SemestreDaImportacao) {
  const [sala] = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, linha.sala))
  if (!sala) problema(`Sala ${linha.sala} não cadastrada`)
  const turnos = await db.select({ id: schema.turno.id, nome: schema.turno.nome }).from(schema.turno)
  const turno = turnos.find((t) => normalizarTitulo(t.nome) === normalizarTitulo(linha.turno))
  if (!turno) problema(`Turno inválido: ${linha.turno} (use ${turnos.map((t) => t.nome).join(", ")})`)

  const { usoFixo, destinacao, curso } = schema
  const doLugar = <T extends typeof usoFixo | typeof destinacao>(tabela: T) =>
    and(eq(tabela.semestreId, semestre.id), eq(tabela.salaId, sala.id), eq(tabela.turnoId, turno.id))
  const [uso] = await db.select({ id: usoFixo.id, atividade: usoFixo.atividade }).from(usoFixo).where(doLugar(usoFixo))
  const [destinada] = await db
    .select({ id: destinacao.id, cursoId: destinacao.cursoId, curso: curso.nome })
    .from(destinacao)
    .innerJoin(curso, eq(curso.id, destinacao.cursoId))
    .where(doLugar(destinacao))
  return { salaId: sala.id, turnoId: turno.id, uso, destinada }
}

export const importacaoDeUsosFixos: Importacao<LinhaDoUso> = {
  cadastro: "usos-fixos",
  arquivo: "modelo_usos_fixos_e_destinacoes.xlsx",
  chave: "a mesma sala e turno",
  instrucoes: (_ctx, semestre) => [
    `Uma linha por sala e turno do semestre ${semestre!.codigo}. Uso fixo: atividade não letiva no turno inteiro, o semestre todo. Destinação: sala guardada para um curso no turno.`,
    "A sala e turno que já têm uso fixo ou destinação passam a ter o da planilha.",
  ],
  campos: { atividade: "Atividade", cursoId: "Curso", salaId: "Sala", turnoId: "Turno" },

  ler(valores) {
    const linha = {
      destinacao: opcao(valores.tipo, { "uso fixo": false, destinacao: true }, undefined, (t) => `Tipo inválido: ${t || "vazio"} (use Uso fixo ou Destinação)`),
      sala: texto(valores.sala).toUpperCase(),
      turno: texto(valores.turno),
      atividade: texto(valores.atividade),
      curso: texto(valores.curso),
    }
    if (!linha.sala) problema("Sala não informada")
    if (!linha.turno) problema("Turno não informado")
    if (!linha.destinacao && !linha.atividade) problema("Informe a atividade do uso fixo")
    if (linha.destinacao && !linha.curso) problema("Informe o curso da destinação")
    return linha
  },

  repetida(valores) {
    const sala = texto(valores.sala).toUpperCase()
    const turno = texto(valores.turno)
    return sala && turno ? { chave: `${sala}|${normalizarTitulo(turno)}`, mensagem: "Sala e turno repetidos na planilha" } : null
  },

  async aplicar(ctx, linha, semestre) {
    const { salaId, turnoId, uso, destinada } = await lugarDaLinha(ctx.db, linha, semestre!)
    const lugar = { semestreId: semestre!.id, salaId, turnoId }
    const liberar = async () => {
      if (uso) await removerUsoFixo(ctx, { id: uso.id })
      if (destinada) await removerDestinacao(ctx, { id: destinada.id })
    }

    if (!linha.destinacao) {
      if (uso?.atividade === linha.atividade) return { acao: "sem_mudanca" }
      await liberar()
      await registrarUsoFixo(ctx, { ...lugar, atividade: linha.atividade })
      const nota = uso ? `atividade: ${uso.atividade} → ${linha.atividade}` : destinada ? `substitui a destinação a ${destinada.curso}` : null
      return { acao: uso || destinada ? "atualiza" : "inclui", nota }
    }

    const cursos = await ctx.db.select({ id: schema.curso.id, sigla: schema.curso.sigla, nome: schema.curso.nome }).from(schema.curso)
    const curso = cursos.find((x) => x.sigla === linha.curso.toUpperCase() || chaveDoNome(x.nome) === chaveDoNome(linha.curso))
    if (!curso) problema(`Curso ${linha.curso} não cadastrado`)
    if (destinada?.cursoId === curso.id) return { acao: "sem_mudanca" }
    await liberar()
    await destinarSala(ctx, { ...lugar, cursoId: curso.id })
    const nota = destinada ? `curso: ${destinada.curso} → ${curso.nome}` : uso ? `substitui o uso fixo ${uso.atividade}` : null
    return { acao: uso || destinada ? "atualiza" : "inclui", nota }
  },
}

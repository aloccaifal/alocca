import "server-only"

import { cadastros, type horario } from "@aloca/contracts"
import { listarCursos, listarDisciplinasForaDaSala, listarTurmas, listarTurnos, listarVersoesDoHorario } from "@aloca/services"

import { ordemTurno, type Turno } from "@/components/classes/classes-data"
import { codigoDaTurma } from "@/lib/turmas/nome"
import { contextoDoUsuario, semestreDaTela } from "@/lib/server/contexto"

import type { ConversionContext } from "./converter"

/** "07:00" como o PDF escreve a margem: "7h00". */
const horarioDoPdf = (inicio: string) => `${Number(inicio.slice(0, 2))}h${inicio.slice(3, 5)}`

/**
 * O que o leitor do PDF precisa para conferir as páginas, lido do banco no semestre da tela: os cursos,
 * as turmas que já existem, as faixas de cada turno e as disciplinas fora da sala.
 */
export async function lerContextoDaConversao(): Promise<ConversionContext> {
  const ctx = await contextoDoUsuario()
  const semestre = await semestreDaTela(ctx)
  const [cursos, turmas, turnos, fora] = await Promise.all([
    listarCursos(ctx, undefined),
    listarTurmas(ctx, { semestreId: semestre.id }),
    listarTurnos(ctx, { semestreId: semestre.id }),
    listarDisciplinasForaDaSala(ctx, undefined),
  ])
  const timeSlots = Object.fromEntries(ordemTurno.map((t) => [t, [] as { periodo: number; horario: string }[]])) as ConversionContext["timeSlots"]
  for (const turno of turnos.itens) {
    if (!(turno.nome in timeSlots)) continue
    timeSlots[turno.nome as Turno] = turno.faixas.map((f) => ({ periodo: f.ordem, horario: horarioDoPdf(f.inicio) }))
  }
  return {
    courses: cursos.itens.map((c) => ({
      sigla: c.sigla,
      nome: c.nome,
      nivel: cadastros.ROTULO_DO_NIVEL_DE_ENSINO[c.nivel] as ConversionContext["courses"][number]["nivel"],
      bloco: c.blocoReferencia?.sigla ?? null,
      inativo: !c.ativo,
    })),
    classes: turmas.itens.map((t) => ({ codigo: codigoDaTurma(t.nome), curso: t.curso.nome, turno: t.turno.nome as Turno })),
    timeSlots,
    subjectsOutside: fora.itens.map((d) => d.nome),
  }
}

/** As versões do horário do semestre da tela (RF026), da mais recente para a mais antiga. */
export async function lerVersoesDoHorario(): Promise<{ semestre: string; versoes: horario.VersaoDoHorario[] }> {
  const ctx = await contextoDoUsuario()
  const { codigo } = await semestreDaTela(ctx)
  return { semestre: codigo, versoes: await listarVersoesDoHorario(ctx, { semestre: codigo }) }
}

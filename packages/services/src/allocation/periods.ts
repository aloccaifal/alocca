/**
 * Datas de vigência das mudanças na grade (RN23, RN56).
 *
 * No semestre em preparação, a grade muda desde o início. No semestre de
 * trabalho, só de hoje em diante: as datas passadas ficam como foram. O
 * semestre encerrado não muda.
 */
import { type Executor, schema } from "@aloca/database"
import { eq } from "drizzle-orm"

import { hoje, somarDias } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"

export type Semestre = typeof schema.semestre.$inferSelect

export async function lerSemestre(db: Executor, id: number): Promise<Semestre> {
  const [semestre] = await db.select().from(schema.semestre).where(eq(schema.semestre.id, id))
  if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
  return semestre
}

/** Recusa mudar a grade de um semestre encerrado. */
export function exigirSemestreAberto(semestre: Semestre) {
  if (semestre.situacao === "encerrado") throw new RegraRecusada(`O semestre ${semestre.codigo} já foi encerrado.`)
}

/** A partir de quando uma mudança na grade vale. */
export function inicioDasMudancas(semestre: Semestre, pedido?: string): string {
  exigirSemestreAberto(semestre)
  const minimo = semestre.situacao === "de_trabalho" && hoje() > semestre.inicio ? hoje() : semestre.inicio
  const inicio = pedido && pedido > minimo ? pedido : minimo
  if (pedido && pedido < minimo) {
    throw new RegraRecusada(
      `As datas passadas ficam como foram: a mudança vale a partir de ${minimo.split("-").reverse().join("/")}.`,
      { regra: "RN56" },
    )
  }
  if (inicio > semestre.fim) {
    // O semestre de trabalho terminou e o próximo ainda não o substituiu: não há mais dia em que a mudança valha.
    if (semestre.situacao === "de_trabalho" && hoje() > semestre.fim) {
      throw new RegraRecusada(
        `O semestre de trabalho ${semestre.codigo} terminou em ${semestre.fim.split("-").reverse().join("/")}, e as mudanças valem de hoje em diante. Em Semestres, torne o próximo semestre o de trabalho.`,
      )
    }
    throw new RegraRecusada(`A data fica depois do fim do semestre ${semestre.codigo}.`)
  }
  return inicio
}

/** A véspera de uma data, para encerrar o que vale até ela. */
export const vespera = (data: string) => somarDias(data, -1)

/**
 * O dia em que se olha a sala de uma aula: hoje, dentro da vigência da aula.
 * Para a aula que ainda não começou, o primeiro dia; para a que já acabou, o último.
 */
export function diaDeReferencia(vigenteDesde: string, vigenteAte: string | null, fimDoSemestre: string) {
  const dia = hoje()
  const ate = vigenteAte ?? fimDoSemestre
  return dia < vigenteDesde ? vigenteDesde : dia > ate ? ate : dia
}

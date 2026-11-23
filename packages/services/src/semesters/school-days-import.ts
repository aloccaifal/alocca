/**
 * Importação dos dias sem aula do semestre por planilha modelo (RF123; RN36).
 *
 * A data nova passa por `marcarDiaSemAula`, como na tela. A data que já está
 * marcada no semestre fica, e só o motivo muda. A data fora do semestre e o
 * domingo não entram; o sábado entra, para as aulas de sábado.
 */
import { comAutor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"

import { type Importacao, problema } from "../imports/engine"
import { dataDaCelula, dataNaTela, texto } from "../imports/values"
import { marcarDiaSemAula } from "./school-days"

interface LinhaDoDia {
  data: string
  motivo: string
}

/** 0 é domingo; 6, sábado. */
const diaDaSemana = (data: string) => new Date(`${data}T00:00:00Z`).getUTCDay()

export const importacaoDeDiasSemAula: Importacao<LinhaDoDia> = {
  cadastro: "dias-sem-aula",
  arquivo: "modelo_dias_sem_aula.xlsx",
  chave: "a mesma data",
  instrucoes: (_ctx, semestre) => [
    `Uma linha por data sem aula do semestre ${semestre!.codigo} (${dataNaTela(semestre!.inicio)} a ${dataNaTela(semestre!.fim)}), como no calendário acadêmico. Nessas datas, as aulas não usam as salas.`,
  ],
  campos: { data: "Data", motivo: "Motivo" },

  ler(valores) {
    const data = dataDaCelula(valores.data)
    if (!data) problema(`Data inválida: ${texto(valores.data) || "vazia"} (use dd/mm/aaaa)`)
    const motivo = texto(valores.motivo)
    if (!motivo) problema("Motivo não informado")
    return { data, motivo }
  },

  repetida(valores) {
    const data = dataDaCelula(valores.data)
    return data ? { chave: data, mensagem: "Data repetida na planilha" } : null
  },

  async aplicar(ctx, { data, motivo }, semestre) {
    if (data < semestre!.inicio || data > semestre!.fim) problema(`Data fora do semestre ${semestre!.codigo}`)
    if (diaDaSemana(data) === 0) problema("Domingo: já não tem aula regular")
    const sabado = diaDaSemana(data) === 6 ? "sábado: só as aulas de sábado deixam a sala" : null

    const { diaSemAula } = schema
    const [marcado] = await ctx.db
      .select()
      .from(diaSemAula)
      .where(and(eq(diaSemAula.semestreId, semestre!.id), eq(diaSemAula.data, data)))
    if (!marcado) {
      await marcarDiaSemAula(ctx, { data, motivo })
      return { acao: "inclui", nota: sabado }
    }
    if (marcado.motivo === motivo) return { acao: "sem_mudanca" }
    // Com o semestre travado, como no marcar da tela: o encerramento que chegou depois do
    // começo da importação não deixa mudar o dia.
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [atual] = await tx
        .select({ codigo: schema.semestre.codigo, situacao: schema.semestre.situacao })
        .from(schema.semestre)
        .where(eq(schema.semestre.id, semestre!.id))
        .for("update")
      if (atual.situacao === "encerrado") problema(`O semestre ${atual.codigo} já foi encerrado.`)
      await tx.update(diaSemAula).set({ motivo }).where(eq(diaSemAula.id, marcado.id))
    })
    return { acao: "atualiza", nota: [`motivo: ${marcado.motivo} → ${motivo}`, sabado].filter(Boolean).join("; ") }
  },
}

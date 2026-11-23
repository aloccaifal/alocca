/**
 * Importação das disciplinas fora da sala por planilha modelo (RF123; RN32).
 * A linha passa por `incluirDisciplinaForaDaSala`; a que já está na lista fica
 * como está.
 */
import { schema } from "@aloca/database"

import { chaveDoNome } from "../common"
import { type Importacao, problema } from "../imports/engine"
import { texto } from "../imports/values"
import { incluirDisciplinaForaDaSala } from "./out-of-class"

export const importacaoDeDisciplinasForaDaSala: Importacao<{ nome: string }> = {
  cadastro: "disciplinas-fora-da-sala",
  arquivo: "modelo_disciplinas_fora_da_sala.xlsx",
  chave: "a mesma disciplina",
  instrucoes: () => [
    "Uma linha por disciplina cujas aulas não usam a sala de referência da turma, como Educação Física. Use o nome como aparece no horário oficial.",
  ],
  campos: { nome: "Disciplina" },

  ler(valores) {
    const nome = texto(valores.disciplina)
    if (!nome) problema("Disciplina não informada")
    return { nome }
  },

  repetida(valores) {
    const nome = texto(valores.disciplina)
    return nome ? { chave: chaveDoNome(nome), mensagem: "Disciplina repetida na planilha" } : null
  },

  async aplicar(ctx, { nome }) {
    const atuais = await ctx.db.select({ nome: schema.disciplinaForaDaSala.nome }).from(schema.disciplinaForaDaSala)
    if (atuais.some((d) => chaveDoNome(d.nome) === chaveDoNome(nome))) return { acao: "sem_mudanca", nota: "Já está na lista" }
    await incluirDisciplinaForaDaSala(ctx, { nome })
    return { acao: "inclui" }
  },
}

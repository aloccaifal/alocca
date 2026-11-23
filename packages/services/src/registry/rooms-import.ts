/**
 * Importação de blocos e salas por planilha modelo (RF091; RN06, RN44).
 *
 * Cria os blocos que ainda não existem. As cadeiras não entram aqui: a
 * capacidade vem da vistoria (RN09), e a sala nova fica sem capacidade até a
 * primeira (RN10). A linha passa por `incluirBloco`, `incluirSala`,
 * `alterarSala`, `desativarSala` e `reativarSala`, como na tela.
 */
import { schema } from "@aloca/database"
import { cadastros } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { type Importacao, problema } from "../imports/engine"
import { opcao, texto } from "../imports/values"
import { incluirBloco } from "./blocks"
import { alterarSala, desativarSala, incluirSala, reativarSala } from "./rooms"

interface LinhaDaSala {
  codigo: string
  sigla: string
  andar: number
  numero: string
  nomeDoBloco: string
  tipo: cadastros.TipoDeSala
  nomeNoHorario: string | null
  situacao: "ativa" | "desativada"
}

const TIPOS: Record<string, cadastros.TipoDeSala> = {
  "sala convencional": "convencional",
  convencional: "convencional",
  laboratorio: "laboratorio",
}
const ROTULO_DO_TIPO: Record<cadastros.TipoDeSala, string> = { convencional: "Sala convencional", laboratorio: "Laboratório" }

export const importacaoDeSalas: Importacao<LinhaDaSala> = {
  cadastro: "salas",
  arquivo: "modelo_blocos_e_salas.xlsx",
  chave: "o código da sala",
  instrucoes: () => [
    "Uma linha por sala. Um bloco que ainda não existe é criado com a sigla e o nome informados.",
    "As cadeiras não entram nesta planilha: a capacidade da sala vem da vistoria. A sala nova fica sem capacidade até a primeira vistoria.",
  ],
  campos: {
    sigla: "Sigla do bloco",
    nome: "Nome do bloco",
    blocoId: "Sigla do bloco",
    andar: "Código da sala",
    numero: "Código da sala",
    tipo: "Tipo",
    nomeNoHorario: "Nome no horário oficial",
  },

  ler(valores) {
    const codigo = texto(valores.codigo).toUpperCase()
    if (!codigo) problema("Código da sala não informado")
    if (!cadastros.CODIGO_DA_SALA.test(codigo)) problema(`Código ${codigo} fora do padrão BLOCO-ANDAR-NÚMERO (RN06)`)
    const [prefixo, andar, numero] = codigo.split("-")
    const sigla = texto(valores.siglaDoBloco).toUpperCase()
    if (prefixo !== sigla) problema(`O código começa com ${prefixo}, mas a sigla do bloco é ${sigla || "vazia"}`)
    return {
      codigo,
      sigla,
      andar: andar === "T" ? 0 : Number(andar),
      numero,
      nomeDoBloco: texto(valores.nomeDoBloco),
      tipo: opcao(valores.tipo, TIPOS, undefined, (t) => `Tipo inválido: ${t || "vazio"} (use Sala convencional ou Laboratório)`),
      nomeNoHorario: texto(valores.nomeNoHorario) || null,
      situacao: opcao(
        valores.situacao,
        { ativa: "ativa", desativada: "desativada" } as const,
        "ativa",
        (t) => `Situação inválida: ${t} (use Ativa ou Desativada)`,
      ),
    }
  },

  repetida(valores) {
    const codigo = texto(valores.codigo).toUpperCase()
    return codigo ? { chave: codigo, mensagem: "Sala repetida na planilha" } : null
  },

  async aplicar(ctx, linha) {
    const notas: string[] = []
    let [bloco] = await ctx.db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, linha.sigla))
    if (!bloco) {
      if (!linha.nomeDoBloco) problema(`Bloco ${linha.sigla} não cadastrado: informe o nome do bloco para criá-lo`)
      bloco = await incluirBloco(ctx, { sigla: linha.sigla, nome: linha.nomeDoBloco })
      notas.push(`cria o ${linha.nomeDoBloco}`)
    }

    const [sala] = await ctx.db.select().from(schema.sala).where(eq(schema.sala.codigo, linha.codigo))
    if (!sala) {
      const nova = await incluirSala(ctx, {
        blocoId: bloco.id,
        andar: linha.andar,
        numero: linha.numero,
        tipo: linha.tipo,
        nomeNoHorario: linha.nomeNoHorario,
      })
      if (linha.situacao === "desativada") {
        await desativarSala(ctx, { id: nova.id })
        notas.push("desativada")
      }
      notas.push("sem capacidade até a vistoria")
      return { acao: "inclui", nota: notas.join("; ") }
    }

    // O nome no horário só vale para laboratório (RF029); vazio na planilha mantém o atual.
    const nome = linha.tipo === "laboratorio" ? (linha.nomeNoHorario ?? sala.nomeNoHorario) : null
    if (linha.tipo !== sala.tipo || nome !== sala.nomeNoHorario) {
      await alterarSala(ctx, { id: sala.id, tipo: linha.tipo, nomeNoHorario: nome })
      if (linha.tipo !== sala.tipo) notas.push(`tipo: ${ROTULO_DO_TIPO[sala.tipo]} → ${ROTULO_DO_TIPO[linha.tipo]}`)
      if (nome !== sala.nomeNoHorario) notas.push(`nome no horário: ${sala.nomeNoHorario ?? "vazio"} → ${nome ?? "vazio"}`)
    }
    if (linha.situacao !== sala.situacao) {
      await (linha.situacao === "ativa" ? reativarSala : desativarSala)(ctx, { id: sala.id })
      notas.push(linha.situacao === "ativa" ? "reativa" : "desativa")
    }
    return notas.length ? { acao: "atualiza", nota: notas.join("; ") } : { acao: "sem_mudanca" }
  },
}

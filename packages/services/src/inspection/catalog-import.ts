/**
 * Importação do catálogo de vistoria por planilha modelo (RF123; UC23). A
 * linha passa por `incluirItemVistoria`, `tirarItemDoFormulario` e
 * `devolverItemAoFormulario`, como na tela. O nome acha o item, sem diferença
 * de acento nem de maiúsculas; tirar do formulário mantém o que as vistorias
 * anteriores contaram.
 */
import { schema } from "@aloca/database"

import { chaveDoNome } from "../common"
import { type Importacao, problema } from "../imports/engine"
import { opcao, texto } from "../imports/values"
import { devolverItemAoFormulario, incluirItemVistoria, tirarItemDoFormulario } from "./catalog"

interface LinhaDoItem {
  nome: string
  noFormulario: boolean
}

export const importacaoDeItensVistoria: Importacao<LinhaDoItem> = {
  cadastro: "itens-vistoria",
  arquivo: "modelo_catalogo_de_vistoria.xlsx",
  chave: "o mesmo item",
  instrucoes: () => ["Uma linha por item de vistoria conferido nas salas. Tirar um item do formulário mantém o que as vistorias anteriores contaram."],
  campos: { nome: "Item de vistoria" },

  ler(valores) {
    const nome = texto(valores.item)
    if (!nome) problema("Item não informado")
    return {
      nome,
      noFormulario: opcao(
        valores.situacao,
        { "no formulario": true, "fora do formulario": false },
        true,
        (t) => `Situação inválida: ${t} (use No formulário ou Fora do formulário)`,
      ),
    }
  },

  repetida(valores) {
    const nome = texto(valores.item)
    return nome ? { chave: chaveDoNome(nome), mensagem: "Item repetido na planilha" } : null
  },

  async aplicar(ctx, linha) {
    const itens = await ctx.db
      .select({ id: schema.itemVistoria.id, nome: schema.itemVistoria.nome, noFormulario: schema.itemVistoria.noFormulario })
      .from(schema.itemVistoria)
    const item = itens.find((i) => chaveDoNome(i.nome) === chaveDoNome(linha.nome))
    if (!item) {
      const novo = await incluirItemVistoria(ctx, { nome: linha.nome })
      if (!linha.noFormulario) await tirarItemDoFormulario(ctx, { id: novo.id })
      return { acao: "inclui", nota: linha.noFormulario ? null : "fora do formulário" }
    }
    if (item.noFormulario === linha.noFormulario) return { acao: "sem_mudanca" }
    await (linha.noFormulario ? devolverItemAoFormulario : tirarItemDoFormulario)(ctx, { id: item.id })
    return { acao: "atualiza", nota: linha.noFormulario ? "volta ao formulário" : "sai do formulário" }
  },
}

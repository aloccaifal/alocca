/**
 * Importação das vistorias do semestre por planilha modelo (RF092; RN09,
 * RN13, RN43, RN44, RN50; DIR02).
 *
 * **Uma linha por sala e item**, como no formulário de vistoria impresso
 * (RF016): a linha Cadeiras e uma linha para cada item de vistoria, com o total
 * presente, as unidades com problema, as não verificadas e o problema
 * encontrado (RF012). O formato foi escolhido no lugar de uma linha por sala,
 * com colunas por item, porque:
 * - as colunas não dependem do catálogo: incluir, renomear ou tirar um item do
 *   formulário não muda a planilha modelo, e a prévia mostra seis colunas, e
 *   não quatro por item;
 * - quem digita copia o formulário impresso como ele vem, sala por sala;
 * - o item é um valor da linha, e não um título de coluna: o item fora do
 *   catálogo é o problema daquela linha, como a sala inexistente ou o número
 *   inválido (RF089).
 *
 * As linhas da mesma sala formam a vistoria dela no semestre e se aplicam
 * juntas (`ImportacaoEmGrupo`), por `concluirVistoria` ou `salvarRascunho`, as
 * operações da tela: sem atalho no banco. A vistoria se conclui quando tem as
 * cadeiras contadas e nenhuma unidade não verificada; senão fica em rascunho,
 * que não muda a capacidade nem os defeitos da sala (RN09, RN13, RN50).
 *
 * A sala que já tem vistoria no semestre é atualizada, sem duplicar (RN44):
 * cada linha troca a contagem do seu item, e o que a planilha não traz fica
 * como está. Assim, a linha que não mudou nada pode ficar de fora da gravação
 * sem apagar o item. A vistoria concluída não volta a rascunho, como na tela.
 */
import { schema } from "@aloca/database"
import { importacao as ci, type vistoria as cv } from "@aloca/contracts"
import { asc, eq } from "drizzle-orm"
import type { z } from "zod"

import { chaveDoNome } from "../common"
import { type Aplicada, type ImportacaoEmGrupo, ProblemasNasLinhas, problema } from "../imports/engine"
import { quantidade, texto } from "../imports/values"
import { concluirVistoria, formularioDaVistoria, salvarRascunho } from "./inspections"

interface LinhaDaVistoria {
  sala: string
  /** O item como veio na planilha. */
  item: string
  /** A linha das cadeiras, e não de um item do catálogo. */
  cadeiras: boolean
  totalPresente: number
  comProblema: number
  naoVerificados: number
  problema: string | null
}

/** "Cadeiras", ou "cadeira", sem diferença de acento nem de maiúsculas. */
const ehCadeiras = (item: string) => ["cadeiras", "cadeira"].includes(chaveDoNome(item))

/** A contagem de uma linha, como a vistoria guarda: das cadeiras ou de um item. */
interface Contada {
  totalPresente: number | null
  comProblema: number
  naoVerificados: number
  problema: string | null
}

const ROTULOS: readonly [keyof Contada, string][] = [
  ["totalPresente", "total presente"],
  ["comProblema", "com problema"],
  ["naoVerificados", "não verificado"],
  ["problema", "problema encontrado"],
]

/** O que muda da contagem que a vistoria tem para a da linha, como "total presente: 38 → 40". */
function mudancas(antes: Contada, depois: Contada): string[] {
  return ROTULOS.filter(([campo]) => (antes[campo] ?? null) !== (depois[campo] ?? null)).map(
    ([campo, rotulo]) => `${rotulo}: ${antes[campo] ?? "vazio"} → ${depois[campo] ?? "vazio"}`,
  )
}

const capacidade = (valor: number | null) => (valor === null ? "não informada" : String(valor))

type Contagem = z.input<typeof cv.concluirVistoria>

export const importacaoDeVistorias: ImportacaoEmGrupo<LinhaDaVistoria> = {
  cadastro: "vistorias",
  arquivo: "modelo_vistorias.xlsx",
  chave: "a mesma sala e item",
  async instrucoes(ctx, semestre) {
    const itens = await ctx.db
      .select({ nome: schema.itemVistoria.nome })
      .from(schema.itemVistoria)
      .where(eq(schema.itemVistoria.noFormulario, true))
      .orderBy(asc(schema.itemVistoria.ordem))
    return [
      `Uma linha por sala e item, como no formulário de vistoria impresso: a linha ${ci.LINHA_DAS_CADEIRAS} e uma linha para cada item de vistoria. As linhas da mesma sala formam a vistoria dela em ${semestre!.codigo}.`,
      itens.length
        ? `Itens do formulário: ${itens.map((i) => i.nome).join(", ")}.`
        : `O formulário ainda não tem itens de vistoria: por enquanto, só a linha ${ci.LINHA_DAS_CADEIRAS}.`,
      "Em condições de uso: o total presente menos as unidades com problema e as não verificadas. Nas cadeiras, é a capacidade da sala.",
      `A vistoria é concluída quando a sala tem a linha ${ci.LINHA_DAS_CADEIRAS} e nenhuma unidade não verificada. Senão, fica em rascunho, que não muda a capacidade nem os defeitos da sala.`,
      "A sala entra inteira: se uma linha dela tem problema, nenhuma entra. Na sala que já tem vistoria no semestre, o item que a planilha não traz fica como está, e a vistoria concluída não volta a rascunho.",
    ]
  },
  campos: {
    salaId: "Sala",
    cadeirasPresentes: "Total presente",
    cadeirasComProblema: "Com problema",
    cadeirasNaoVerificadas: "Não verificado",
    observacoes: "Problema encontrado",
    itens: "Item",
  },

  ler(valores) {
    const sala = texto(valores.sala).toUpperCase()
    if (!sala) problema("Sala não informada")
    const item = texto(valores.item)
    if (!item) problema("Item não informado")
    const totalPresente = quantidade(valores.totalPresente, "Total presente")
    if (totalPresente === null) problema("Total presente não informado")
    const comProblema = quantidade(valores.comProblema, "Com problema") ?? 0
    const naoVerificados = quantidade(valores.naoVerificado, "Não verificado") ?? 0
    if (comProblema + naoVerificados > totalPresente) problema("Com problema e não verificado somam mais que o total presente")
    const cadeiras = ehCadeiras(item)
    // Na tela, o problema do item só se descreve quando há unidade com problema; nas cadeiras, são as observações.
    const descricao = texto(valores.problema) || null
    if (descricao && !cadeiras && comProblema === 0) {
      problema("Problema encontrado sem unidade com problema: informe quantas estão com problema, ou apague o texto")
    }
    return { sala, item, cadeiras, totalPresente, comProblema, naoVerificados, problema: descricao }
  },

  repetida(valores) {
    const sala = texto(valores.sala).toUpperCase()
    const item = texto(valores.item)
    if (!sala || !item) return null
    return { chave: `${sala}|${ehCadeiras(item) ? "cadeiras" : chaveDoNome(item)}`, mensagem: "Sala e item repetidos na planilha" }
  },

  grupo(valores) {
    const sala = texto(valores.sala).toUpperCase()
    return sala ? { chave: sala, mensagem: `A vistoria da ${sala} não entra: outra linha dela tem problema` } : null
  },

  async aplicar(ctx, linhas, semestre) {
    const codigo = linhas[0].sala
    const [sala] = await ctx.db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, codigo))
    if (!sala) problema(`Sala ${codigo} não cadastrada`)

    // Cada linha acha o seu item no catálogo pelo nome, sem diferença de acento nem de maiúsculas.
    const catalogo = await ctx.db
      .select({ id: schema.itemVistoria.id, nome: schema.itemVistoria.nome, noFormulario: schema.itemVistoria.noFormulario })
      .from(schema.itemVistoria)
    const itemDa = new Map<LinhaDaVistoria, number>()
    const foraDoCatalogo = new Map<LinhaDaVistoria, string>()
    for (const linha of linhas.filter((l) => !l.cadeiras)) {
      const item = catalogo.find((i) => chaveDoNome(i.nome) === chaveDoNome(linha.item))
      if (!item) foraDoCatalogo.set(linha, `Item ${linha.item} fora do catálogo de vistoria`)
      else if (!item.noFormulario) {
        foraDoCatalogo.set(linha, `Item ${item.nome} fora do formulário de vistoria: devolva-o ao formulário, no catálogo, para contá-lo`)
      } else itemDa.set(linha, item.id)
    }
    if (foraDoCatalogo.size) throw new ProblemasNasLinhas(foraDoCatalogo)

    // A vistoria que a sala já tem no semestre, para atualizar sem duplicar (RN44).
    const { vistoria: atual } = await formularioDaVistoria(ctx, { salaId: sala.id, semestreId: semestre!.id })
    const itens = new Map((atual?.itens ?? []).map((i) => [i.itemVistoriaId, i]))
    const cadeirasAtuais: Contada | null =
      atual && atual.cadeirasPresentes !== null
        ? {
            totalPresente: atual.cadeirasPresentes,
            comProblema: atual.cadeirasComProblema,
            naoVerificados: atual.cadeirasNaoVerificadas,
            problema: atual.observacoes,
          }
        : null
    const antesDa = (linha: LinhaDaVistoria) => (linha.cadeiras ? cadeirasAtuais : (itens.get(itemDa.get(linha)!) ?? null))

    // Cada linha troca a contagem do seu item; o item que a planilha não traz fica como está.
    const contados = new Map<number, Contada & { totalPresente: number }>(itens)
    for (const linha of linhas) if (!linha.cadeiras) contados.set(itemDa.get(linha)!, linha)
    const itensContados = [...contados].map(([itemVistoriaId, i]) => ({
      itemVistoriaId,
      totalPresente: i.totalPresente,
      comProblema: i.comProblema,
      naoVerificados: i.naoVerificados,
      problema: i.problema,
    }))
    const cadeiras = linhas.find((l) => l.cadeiras)
    const contagem: Contagem = {
      salaId: sala.id,
      semestreId: semestre!.id,
      cadeirasPresentes: cadeiras ? cadeiras.totalPresente : (atual?.cadeirasPresentes ?? null),
      cadeirasComProblema: cadeiras ? cadeiras.comProblema : (atual?.cadeirasComProblema ?? 0),
      cadeirasNaoVerificadas: cadeiras ? cadeiras.naoVerificados : (atual?.cadeirasNaoVerificadas ?? 0),
      observacoes: cadeiras ? cadeiras.problema : (atual?.observacoes ?? null),
      itens: itensContados,
    }
    // RN50: conclui com as cadeiras contadas e nenhuma unidade sem verificar.
    const conclui = contagem.cadeirasPresentes != null && !contagem.cadeirasNaoVerificadas && itensContados.every((i) => !i.naoVerificados)

    if (atual?.situacao === "concluida" && !conclui) {
      const naoVerificadas = linhas.filter((l) => l.naoVerificados > 0)
      if (naoVerificadas.length) {
        const mensagem = `A vistoria da ${codigo} em ${semestre!.codigo} já foi concluída e não volta a rascunho: confira as unidades não verificadas`
        throw new ProblemasNasLinhas(new Map(naoVerificadas.map((l) => [l, mensagem])))
      }
    }

    const aplicadas: Aplicada[] = linhas.map((linha) => {
      const antes = antesDa(linha)
      if (!atual || !antes) return { acao: "inclui" }
      const notas = mudancas(antes, linha)
      return notas.length ? { acao: "atualiza", nota: notas.join("; ") } : { acao: "sem_mudanca" }
    })
    const mudaASituacao = atual !== null && atual.situacao !== (conclui ? "concluida" : "rascunho")
    if (atual && !mudaASituacao && aplicadas.every((a) => a.acao === "sem_mudanca")) return aplicadas

    // A situação da vistoria e a capacidade da sala vão na primeira linha que muda a vistoria.
    let sobreASala: string | null
    if (conclui) {
      const { capacidadeAntes, capacidadeDepois } = await concluirVistoria(ctx, contagem)
      const mudou = capacidadeAntes !== capacidadeDepois
      sobreASala =
        atual?.situacao === "concluida"
          ? mudou
            ? `capacidade: ${capacidade(capacidadeAntes)} → ${capacidade(capacidadeDepois)}`
            : null
          : `vistoria concluída: capacidade ${mudou ? `${capacidade(capacidadeAntes)} → ` : ""}${capacidade(capacidadeDepois)}`
    } else {
      await salvarRascunho(ctx, contagem)
      const motivo = contagem.cadeirasPresentes == null ? `sem a linha ${ci.LINHA_DAS_CADEIRAS}` : "há unidades não verificadas"
      sobreASala = `vistoria em rascunho (${motivo}): não muda a capacidade`
    }
    let primeira = aplicadas.findIndex((a) => a.acao !== "sem_mudanca")
    if (primeira === -1) {
      // Só a situação muda, como o rascunho completo que agora se conclui: a primeira linha a leva.
      primeira = 0
      aplicadas[0] = { acao: "atualiza" }
    }
    const nota = [sobreASala, aplicadas[primeira].nota].filter(Boolean).join("; ")
    aplicadas[primeira] = { ...aplicadas[primeira], nota: nota || null }
    return aplicadas
  },
}

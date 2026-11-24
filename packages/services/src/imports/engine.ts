/**
 * Motor da importação por planilha modelo (UC46; RF089, RF090; RN43, RN44).
 *
 * Cada cadastro descreve como ler uma linha e como aplicá-la com as operações
 * da própria tela. Assim, a importação não fura nenhuma regra que a tela
 * respeita: a linha passa pela mesma permissão, pelo mesmo contrato e pelas
 * mesmas recusas.
 *
 * - **Prévia:** aplica as linhas numa transação que sempre é desfeita, cada uma
 *   num ponto de salvamento. A linha que a operação recusa mostra o motivo, e
 *   as seguintes veem o que as anteriores fariam (um bloco criado na linha 3
 *   serve à sala da linha 5). Nada fica gravado (RNF007).
 * - **Gravação:** confere que a planilha é a da prévia e aplica de novo, de
 *   verdade, só as linhas confirmadas. A que deixou de servir fica de fora,
 *   com o motivo.
 */
import { comAutor, type Executor } from "@aloca/database"
import { importacao as c } from "@aloca/contracts"

import type { Contexto } from "../context"
import { EntradaInvalida, ErroDoServico, RegraRecusada, traduzirErro } from "../errors"
import { type Celula, type LinhaLida, textoDaCelula } from "./spreadsheet"

/** O que a linha fez, ou faria, no cadastro. */
export interface Aplicada {
  acao: c.AcaoDaLinha
  nota?: string | null
  /** A senha gerada para a conta nova, na importação de usuários. */
  senha?: c.SenhaGerada
}

/** O semestre pedido, nos cadastros que são de um semestre. */
export interface SemestreDaImportacao {
  id: number
  codigo: string
  inicio: string
  fim: string
}

/** Como um cadastro se importa. `L` é a linha já lida e conferida. */
export interface Importacao<L> {
  cadastro: c.CadastroImportavel
  /** O nome do arquivo da planilha modelo. */
  arquivo: string
  /** Por onde a linha acha o registro que atualiza, como "o código da sala" (RN44). */
  chave: string | null
  /** As instruções próprias do cadastro, na aba Instruções. */
  instrucoes(ctx: Contexto, semestre: SemestreDaImportacao | null): Promise<string[]> | string[]
  /** Lê os valores da linha, sem ir ao banco. Lança `RegraRecusada` com o problema. */
  ler(valores: Record<string, Celula>): L
  /**
   * A chave da linha, tirada das células antes da leitura, para achar a
   * repetida na planilha mesmo quando a primeira tem outro problema, e como
   * dizer, como "Sala repetida na planilha". Nula quando a célula da chave está vazia.
   */
  repetida(valores: Record<string, Celula>): { chave: string; mensagem: string } | null
  /** Aplica a linha com as operações da tela. As recusas delas viram o problema da linha. */
  aplicar(ctx: Contexto, linha: L, semestre: SemestreDaImportacao | null): Promise<Aplicada>
  /** O título da coluna de cada campo das operações, para o erro do contrato apontar a coluna. */
  campos: Record<string, string>
}

/** Recusa a linha com o problema, para a prévia mostrar (RF089). */
export function problema(mensagem: string): never {
  throw new RegraRecusada(mensagem)
}

/** A mensagem do erro, com o título da coluna nos erros do contrato. */
function mensagemDoErro(erro: ErroDoServico, campos: Record<string, string>) {
  if (!(erro instanceof EntradaInvalida)) return erro.message
  return Object.entries(erro.campos)
    .map(([campo, mensagens]) => `${campos[campo.split(".")[0]] ?? campo}: ${mensagens.join(" ")}`)
    .join("; ")
}

const DESFAZER = Symbol("desfazer")

/** Roda `fazer` numa transação que é sempre desfeita, e devolve o resultado. */
export async function simular<T>(db: Executor, fazer: (tx: Executor) => Promise<T>): Promise<T> {
  let resultado: T | undefined
  try {
    await db.transaction(async (tx) => {
      resultado = await fazer(tx)
      throw DESFAZER
    })
  } catch (erro) {
    if (erro !== DESFAZER) throw erro
  }
  return resultado as T
}

interface LinhaProcessada {
  linha: number
  valores: Record<string, string>
  aplicada: Aplicada | null
  problema: string | null
}

/**
 * Lê e aplica as linhas, na ordem da planilha, cada uma no seu ponto de
 * salvamento. `confirmadas` limita às linhas que a pessoa confirmou; as outras
 * ficam de fora sem tocar no banco.
 */
async function processar<L>(
  ctx: Contexto,
  tx: Executor,
  importacao: Importacao<L>,
  lidas: LinhaLida[],
  semestre: SemestreDaImportacao | null,
  confirmadas?: ReadonlySet<number>,
): Promise<LinhaProcessada[]> {
  const vistas = new Map<string, number>()
  const processadas: LinhaProcessada[] = []
  for (const lida of lidas) {
    const valores = Object.fromEntries(Object.entries(lida.valores).map(([chave, valor]) => [chave, textoDaCelula(valor)]))
    const processada: LinhaProcessada = { linha: lida.linha, valores, aplicada: null, problema: null }
    processadas.push(processada)
    try {
      // A chave entra antes da leitura: a segunda linha com a mesma chave é recusada mesmo
      // quando a primeira tem outro problema. O problema da própria linha vem primeiro.
      const identidade = importacao.repetida(lida.valores)
      const antes = identidade ? vistas.get(identidade.chave) : undefined
      if (identidade && antes === undefined) vistas.set(identidade.chave, lida.linha)
      const linha = importacao.ler(lida.valores)
      if (identidade && antes !== undefined) problema(`${identidade.mensagem} (linha ${antes})`)
      if (confirmadas && !confirmadas.has(lida.linha)) continue
      processada.aplicada = await tx.transaction((pontoDeSalvamento) =>
        importacao.aplicar({ ...ctx, db: pontoDeSalvamento }, linha, semestre),
      )
    } catch (erro) {
      const traduzido = traduzirErro(erro)
      if (!(traduzido instanceof ErroDoServico)) throw traduzido
      processada.problema = mensagemDoErro(traduzido, importacao.campos)
    }
  }
  return processadas
}

const detalhe = (cadastro: c.CadastroImportavel) => `Importação por planilha: ${c.ROTULO_DO_CADASTRO[cadastro].toLocaleLowerCase("pt-BR")}`

/** A prévia da planilha: o que cada linha faria e por que a que tem problema não entra. Não grava nada. */
export async function previaDe<L>(
  ctx: Contexto,
  importacao: Importacao<L>,
  lidas: LinhaLida[],
  semestre: SemestreDaImportacao | null,
  assinatura: string,
): Promise<c.PreviaDaImportacao> {
  const processadas = await simular(ctx.db, (tx) =>
    comAutor(tx, ctx.usuario.id, (autor) => processar(ctx, autor, importacao, lidas, semestre), { detalhe: detalhe(importacao.cadastro) }),
  )
  const totais: c.PreviaDaImportacao["totais"] = { inclui: 0, atualiza: 0, sem_mudanca: 0, com_problema: 0 }
  const linhas = processadas.map((p): c.LinhaDaPrevia => {
    totais[p.aplicada?.acao ?? "com_problema"] += 1
    return { linha: p.linha, valores: p.valores, acao: p.aplicada?.acao ?? null, nota: p.aplicada?.nota ?? null, problema: p.problema }
  })
  return {
    cadastro: importacao.cadastro,
    titulo: c.ROTULO_DO_CADASTRO[importacao.cadastro],
    assinatura,
    colunas: c.COLUNAS_DA_PLANILHA[importacao.cadastro].map(({ chave, titulo }) => ({ chave, titulo })),
    linhas,
    totais,
  }
}

/** Grava as linhas confirmadas, numa transação só. A que deixou de servir fica de fora, com o motivo. */
export async function gravar<L>(
  ctx: Contexto,
  importacao: Importacao<L>,
  lidas: LinhaLida[],
  semestre: SemestreDaImportacao | null,
  confirmadas: ReadonlySet<number>,
): Promise<c.ResultadoDaImportacao> {
  const processadas = await comAutor(
    ctx.db,
    ctx.usuario.id,
    (tx) => processar(ctx, tx, importacao, lidas, semestre, confirmadas),
    { detalhe: detalhe(importacao.cadastro) },
  )
  const resultado: c.ResultadoDaImportacao = { totais: { inclui: 0, atualiza: 0, sem_mudanca: 0 }, recusadas: [], senhas: [] }
  for (const p of processadas) {
    if (!confirmadas.has(p.linha)) continue
    if (p.aplicada) {
      resultado.totais[p.aplicada.acao] += 1
      if (p.aplicada.senha) resultado.senhas.push(p.aplicada.senha)
    } else resultado.recusadas.push({ linha: p.linha, problema: p.problema! })
  }
  // A linha confirmada que a planilha não tem (vazia ou fora dela) não some do resultado.
  const lidasPeloNumero = new Set(processadas.map((p) => p.linha))
  for (const linha of confirmadas) {
    if (!lidasPeloNumero.has(linha)) resultado.recusadas.push({ linha, problema: "A linha não está na planilha, ou está vazia." })
  }
  resultado.recusadas.sort((a, b) => a.linha - b.linha)
  return resultado
}

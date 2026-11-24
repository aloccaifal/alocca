/**
 * Anexo de autorização da reserva (UC34; RF081; RNF015; arquitetura, A9; banco, B13).
 *
 * O documento que autoriza o uso da sala fica num volume do servidor, e a
 * reserva guarda só o caminho (`reserva.autorizacao_arquivo`). Decisões da fase I:
 *
 * - O tipo é conferido pelo conteúdo (PDF, PNG ou JPG), não pelo nome nem pelo
 *   tipo que o navegador informa. O nome original não é guardado: o arquivo é
 *   gravado com um nome aleatório e baixado como `autorizacao_reserva_<id>`
 *   (RNF015: o nome do arquivo pode trazer dado pessoal).
 * - Anexar vale para a data ou para a série de hoje em diante, como a
 *   alteração. Na série, as reservas apontam para o mesmo arquivo; ele só é
 *   apagado quando nenhuma reserva aponta mais para ele.
 * - Como as outras mudanças, só a reserva ativa de data que não passou recebe
 *   ou perde o anexo (RN56). O anexo da reserva passada ou cancelada continua
 *   para consulta.
 * - O arquivo é gravado antes da transação e apagado se ela falhar; o antigo
 *   só é apagado depois da gravação no banco. Uma falha no meio deixa, no
 *   máximo, um arquivo sem reserva, nunca uma reserva sem arquivo.
 */
import { randomUUID } from "node:crypto"

import { comAutor, schema } from "@aloca/database"
import { documentos as d } from "@aloca/contracts"
import { count, eq, inArray } from "drizzle-orm"

import type { Contexto } from "../context"
import { EntradaInvalida, NaoEncontrado, RegraRecusada } from "../errors"
import { arquivosDo } from "../files/files"
import { bytesDoArquivo } from "../imports/spreadsheet"
import { alteracao, consulta } from "../operation"
import { alvosDaAlteracao, exigirQueSePossaMudar, lerLinhaDaReserva } from "./bookings"
import { emBr } from "./common"

const ASSINATURAS: { formato: d.FormatoDoAnexo; bytes: number[] }[] = [
  { formato: "pdf", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { formato: "png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { formato: "jpg", bytes: [0xff, 0xd8, 0xff] },
]

/** O formato do arquivo pelos primeiros bytes; `null` quando não é PDF, PNG nem JPG. */
export function formatoDoAnexo(bytes: Uint8Array): d.FormatoDoAnexo | null {
  return ASSINATURAS.find((a) => a.bytes.every((b, i) => bytes[i] === b))?.formato ?? null
}

type LinhaDaReserva = typeof schema.reserva.$inferSelect

const formatoDoCaminho = (caminho: string) => caminho.slice(caminho.lastIndexOf(".") + 1) as d.FormatoDoAnexo

/**
 * Apaga os arquivos que nenhuma reserva usa mais. Roda depois da gravação no
 * banco: uma falha aqui não desfaz a mudança, que já valeu; só deixa um arquivo
 * sem reserva, que fica registrado no log do servidor.
 */
async function apagarSemUso(ctx: Contexto, caminhos: (string | null)[]) {
  for (const caminho of new Set(caminhos.filter((c): c is string => c !== null))) {
    try {
      const [{ usos }] = await ctx.db.select({ usos: count() }).from(schema.reserva).where(eq(schema.reserva.autorizacaoArquivo, caminho))
      if (usos === 0) await arquivosDo(ctx).apagar(caminho)
    } catch (erro) {
      console.error(`Anexo sem reserva não foi apagado: ${caminho}`, erro)
    }
  }
}

/**
 * Troca o anexo das reservas da data ou da série, travando as linhas e
 * conferindo de novo que ainda podem mudar. Devolve os caminhos antigos.
 */
async function trocarAnexo(ctx: Contexto, atual: LinhaDaReserva, escopo: "data" | "serie", caminho: string | null, acao: string) {
  exigirQueSePossaMudar(atual)
  const alvos = await alvosDaAlteracao(ctx.db, atual, escopo)
  return comAutor(
    ctx.db,
    ctx.usuario.id,
    async (tx) => {
      const ids = alvos.map((a) => a.id)
      const travadas = await tx.select().from(schema.reserva).where(inArray(schema.reserva.id, ids)).for("update")
      // Cancelada ou de data que passou enquanto a tela estava aberta.
      for (const reserva of travadas) exigirQueSePossaMudar(reserva)
      // Na série, uma data que saiu dela (alterada só na data) depois da leitura não recebe o anexo.
      if (escopo === "serie" && travadas.some((r) => r.reservaRecorrenteId !== atual.reservaRecorrenteId)) {
        throw new RegraRecusada("A série mudou enquanto a tela estava aberta. Atualize a tela e tente de novo.")
      }
      await tx.update(schema.reserva).set({ autorizacaoArquivo: caminho }).where(inArray(schema.reserva.id, ids))
      return { ids, antigos: travadas.map((r) => r.autorizacaoArquivo) }
    },
    {
      detalhe:
        escopo === "data"
          ? `${acao} reserva de ${emBr(atual.data)}`
          : `${acao} série em ${alvos.length} ${alvos.length === 1 ? "data" : "datas"}`,
    },
  )
}

/** Anexa o documento de autorização à reserva da data ou à série de hoje em diante (RF081). */
export const anexarArquivo = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: d.anexarArquivo,
  async executar(ctx, { reservaId, arquivo, escopo }): Promise<d.AnexoGravado> {
    const bytes = await bytesDoArquivo(arquivo)
    const formato = formatoDoAnexo(bytes)
    if (!formato) {
      const mensagem = "O arquivo não é PDF, PNG nem JPG. Envie o documento de autorização num desses formatos."
      throw new EntradaInvalida({ arquivo: [mensagem] }, mensagem)
    }
    // Confere a reserva antes de gravar o arquivo, para não deixar arquivo à toa.
    const atual = await lerLinhaDaReserva(ctx.db, reservaId)
    exigirQueSePossaMudar(atual)

    const caminho = `reservas/${randomUUID()}.${formato}`
    const arquivos = arquivosDo(ctx)
    await arquivos.gravar(caminho, bytes)
    let resultado: Awaited<ReturnType<typeof trocarAnexo>>
    try {
      resultado = await trocarAnexo(ctx, atual, escopo, caminho, "Autorização anexada à")
    } catch (erro) {
      // A recusa é o que importa à tela; o arquivo novo que sobrar só vai para o log.
      await arquivos.apagar(caminho).catch((falha: unknown) => console.error(`Anexo sem reserva não foi apagado: ${caminho}`, falha))
      throw erro
    }
    await apagarSemUso(ctx, resultado.antigos)
    return { reservaIds: resultado.ids, tipo: d.TIPOS_DE_ANEXO[formato], tamanho: bytes.byteLength }
  },
})

/** Tira o anexo da reserva da data ou da série de hoje em diante. */
export const removerAnexo = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: d.removerAnexo,
  async executar(ctx, { reservaId, escopo }): Promise<{ reservaIds: number[] }> {
    const atual = await lerLinhaDaReserva(ctx.db, reservaId)
    if (atual.autorizacaoArquivo === null && escopo === "data") throw new RegraRecusada("A reserva não tem anexo.")
    const { ids, antigos } = await trocarAnexo(ctx, atual, escopo, null, "Autorização retirada da")
    await apagarSemUso(ctx, antigos)
    return { reservaIds: ids }
  },
})

/** O documento de autorização da reserva, para baixar (RF081). */
export const lerAnexo = consulta({
  area: "disponibilidade_e_reservas",
  entrada: d.lerAnexo,
  async executar(ctx, { reservaId }): Promise<d.ArquivoGerado> {
    const { autorizacaoArquivo: caminho } = await lerLinhaDaReserva(ctx.db, reservaId)
    if (caminho === null) throw new NaoEncontrado("A reserva não tem anexo.")
    const conteudo = await arquivosDo(ctx).ler(caminho)
    if (conteudo === null) throw new NaoEncontrado("O arquivo do anexo não foi encontrado no servidor. Anexe o documento de novo.")
    const formato = formatoDoCaminho(caminho)
    return { nome: `autorizacao_reserva_${reservaId}.${formato}`, tipo: d.TIPOS_DE_ANEXO[formato] ?? "application/octet-stream", conteudo }
  },
})


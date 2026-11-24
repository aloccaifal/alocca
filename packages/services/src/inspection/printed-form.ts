/**
 * Formulário de vistoria para impressão (UC26; RF016): por bloco, com as
 * salas ativas por andar, os itens do catálogo que estão no formulário e os
 * valores da última vistoria concluída de cada sala (RN09).
 */
import { type Executor, schema } from "@aloca/database"
import { documentos as d } from "@aloca/contracts"
import { htmlDoFormulario, nomeDoFormulario } from "@aloca/documents"
import { and, asc, desc, eq, inArray } from "drizzle-orm"

import { hoje } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { pdfDe } from "../files/files"
import { consulta } from "../operation"
import { lerSemestre } from "../allocation/periods"
import { lerSalas } from "../registry/rooms-read"

/** O formulário de vistoria do bloco, em PDF, para preencher à mão (RF016). */
export const gerarFormularioDeVistoria = consulta({
  area: "vistoria",
  entrada: d.gerarFormularioDeVistoria,
  async executar(ctx, pedido): Promise<d.ArquivoGerado> {
    const formulario = await montarFormulario(ctx.db, pedido)
    return pdfDe(ctx, nomeDoFormulario(formulario), htmlDoFormulario(formulario))
  },
})

/** O formulário do bloco, sem gerar o PDF. */
export async function montarFormulario(db: Executor, { semestreId, blocoId }: { semestreId: number; blocoId: number }): Promise<d.FormularioImpresso> {
  const semestre = await lerSemestre(db, semestreId)
  const [bloco] = await db.select({ sigla: schema.bloco.sigla, nome: schema.bloco.nome }).from(schema.bloco).where(eq(schema.bloco.id, blocoId))
  if (!bloco) throw new NaoEncontrado("Bloco não encontrado. Atualize a tela e tente de novo.")
  const salas = (await lerSalas(db, { blocoId }))
    .filter((s) => s.situacao !== "desativada")
    .sort((a, b) => a.andar - b.andar || a.codigo.localeCompare(b.codigo))
  if (!salas.length) throw new RegraRecusada(`O ${bloco.nome} não tem salas ativas para vistoriar.`)

  const { vistoria, itemVistoria, itemVistoriado, semestre: s } = schema
  const [itens, concluidas] = await Promise.all([
    db
      .select({ id: itemVistoria.id, nome: itemVistoria.nome })
      .from(itemVistoria)
      .where(eq(itemVistoria.noFormulario, true))
      .orderBy(asc(itemVistoria.ordem)),
    db
      .select({
        id: vistoria.id,
        salaId: vistoria.salaId,
        semestre: s.codigo,
        data: vistoria.data,
        cadeirasPresentes: vistoria.cadeirasPresentes,
        cadeirasComProblema: vistoria.cadeirasComProblema,
      })
      .from(vistoria)
      .innerJoin(s, eq(s.id, vistoria.semestreId))
      .where(and(inArray(vistoria.salaId, salas.map((x) => x.id)), eq(vistoria.situacao, "concluida")))
      .orderBy(desc(vistoria.concluidaEm), desc(vistoria.id)),
  ])
  // A primeira de cada sala é a mais recente.
  const ultima = new Map<number, (typeof concluidas)[number]>()
  for (const v of concluidas) if (!ultima.has(v.salaId)) ultima.set(v.salaId, v)
  const vistoriaIds = [...ultima.values()].map((v) => v.id)
  const contados = vistoriaIds.length
    ? await db
        .select({
          vistoriaId: itemVistoriado.vistoriaId,
          itemId: itemVistoriado.itemVistoriaId,
          totalPresente: itemVistoriado.totalPresente,
          comProblema: itemVistoriado.comProblema,
        })
        .from(itemVistoriado)
        .where(inArray(itemVistoriado.vistoriaId, vistoriaIds))
    : []

  const andares: d.FormularioImpresso["andares"] = []
  for (const sala of salas) {
    const anterior = ultima.get(sala.id) ?? null
    const doAndar = andares.at(-1)?.andar === sala.andar ? andares.at(-1)! : andares[andares.push({ andar: sala.andar, salas: [] }) - 1]
    doAndar.salas.push({
      codigo: sala.codigo,
      tipo: sala.tipo,
      vistoriaAnterior: anterior && { semestre: anterior.semestre, data: anterior.data },
      cadeiras:
        anterior && anterior.cadeirasPresentes !== null
          ? { totalPresente: anterior.cadeirasPresentes, comProblema: anterior.cadeirasComProblema }
          : null,
      itens: itens.map((item) => {
        const contado = anterior && contados.find((c) => c.vistoriaId === anterior.id && c.itemId === item.id)
        return { nome: item.nome, anterior: contado ? { totalPresente: contado.totalPresente, comProblema: contado.comProblema } : null }
      }),
    })
  }

  return { bloco, semestre: semestre.codigo, itens: itens.map((i) => i.nome), andares, geradoEm: hoje() }
}

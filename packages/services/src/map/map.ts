/**
 * Mapa de salas, versões e divulgação (UC40 a UC42; RF062 a RF065; RN42).
 *
 * O sistema não envia o mapa: divulgar é registrar que o D.A.A o enviou à D.E
 * e às coordenações. A versão guarda a cópia do mapa daquele momento, e as
 * mudanças de cada versão são a diferença para a cópia da anterior.
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { type Lista, mapa as c } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { lerSemestre } from "../allocation/periods"
import { chaveDaCelula, compararCopias, copiaDoMapa, lerCopias, lerVersoes, type LinhaCompleta, montarMapa } from "./map-read"

/** Agrupa as linhas por bloco e andar, na ordem em que vêm (RF062). */
function agrupar(linhas: LinhaCompleta[]): c.BlocoDoMapa[] {
  const blocos: c.BlocoDoMapa[] = []
  for (const { bloco, andar, ...linha } of linhas) {
    let doBloco = blocos.at(-1)
    if (doBloco?.bloco.id !== bloco.id) {
      doBloco = { bloco, andares: [] }
      blocos.push(doBloco)
    }
    let doAndar = doBloco.andares.at(-1)
    if (doAndar?.andar !== andar) {
      doAndar = { andar, linhas: [] }
      doBloco.andares.push(doAndar)
    }
    doAndar.linhas.push(linha)
  }
  return blocos
}

/** A célula é do curso: a turma é dele ou a sala está destinada a ele. */
function doCurso(celula: c.CelulaDoMapa, cursoId: number) {
  return celula.turmas.some((t) => t.curso.id === cursoId) || celula.destinacao?.curso.id === cursoId
}

/**
 * O mapa do semestre por bloco e andar, com as turmas sem sala e as mudanças
 * desde a última divulgação (UC40, RN42). Os filtros valem para as linhas e as
 * turmas sem sala; as mudanças são sempre do mapa inteiro, que é o divulgado.
 */
export const mapaDoSemestre = consulta({
  area: "mapa_de_salas",
  entrada: c.mapaDoSemestre,
  async executar(ctx, { semestreId, blocoId, cursoId, turnoId }): Promise<c.MapaDoSemestre> {
    const mapa = await montarMapa(ctx.db, semestreId)
    if (turnoId !== undefined && !mapa.turnos.some((t) => t.id === turnoId)) throw new NaoEncontrado("Turno não encontrado.")

    const versoes = await lerVersoes(ctx.db, semestreId)
    const ultima = versoes.at(-1) ?? null
    const copia = ultima ? (await lerCopias(ctx.db, [ultima.id])).get(ultima.id)! : null
    const mudancas = copia && copia.size > 0 ? compararCopias(copia, copiaDoMapa(mapa)) : null
    const mudaram = new Set(mudancas?.map((m) => chaveDaCelula(m.sala.id, m.turno.id)))

    const linhas = mapa.linhas
      .filter((l) => blocoId === undefined || l.bloco.id === blocoId)
      .map((l) => ({
        ...l,
        celulas: l.celulas
          .filter((celula) => turnoId === undefined || celula.turno.id === turnoId)
          .map((celula) => ({ ...celula, mudou: mudaram.has(chaveDaCelula(l.sala.id, celula.turno.id)) })),
      }))
      .filter((l) => cursoId === undefined || l.celulas.some((celula) => doCurso(celula, cursoId)))

    return {
      semestre: { id: mapa.semestre.id, codigo: mapa.semestre.codigo, situacao: mapa.semestre.situacao },
      titulo: mapa.titulo,
      data: mapa.data,
      turnos: mapa.turnos.filter((t) => turnoId === undefined || t.id === turnoId),
      blocos: agrupar(linhas),
      turmasSemSala: mapa.turmasSemSala.filter(
        (t) => (turnoId === undefined || t.turno.id === turnoId) && (cursoId === undefined || t.curso.id === cursoId),
      ),
      situacao: !ultima ? "sem_versao" : mudancas === null ? "versao_sem_copia" : mudancas.length ? "com_mudancas" : "igual_a_ultima",
      ultimaVersao: ultima,
      mudancasDesdeADivulgacao: mudancas,
    }
  },
})

/** As versões do semestre, da mais recente à primeira, cada uma com as mudanças em relação à anterior. */
async function montarVersoes(db: Executor, semestreId: number): Promise<c.VersaoDoMapa[]> {
  const versoes = await lerVersoes(db, semestreId)
  const copias = await lerCopias(db, versoes.map((v) => v.id))
  const itens = versoes.map((versao, i): c.VersaoDoMapa => {
    const copia = copias.get(versao.id)!
    const anterior = i > 0 ? copias.get(versoes[i - 1].id)! : null
    // Sem a cópia desta versão, as mudanças não se calculam, nem na versão 1.
    const mudancas = copia.size === 0 ? null : anterior === null ? [] : anterior.size > 0 ? compararCopias(anterior, copia) : null
    return { ...versao, vigente: i === versoes.length - 1, mudancas }
  })
  return itens.reverse()
}

/** As versões do semestre, da mais recente à primeira, cada uma com as mudanças em relação à anterior (UC42). */
export const versoesDoMapa = consulta({
  area: "mapa_de_salas",
  entrada: c.versoesDoMapa,
  async executar(ctx, { semestreId }): Promise<Lista<c.VersaoDoMapa>> {
    await lerSemestre(ctx.db, semestreId)
    return { itens: await montarVersoes(ctx.db, semestreId) }
  },
})

/**
 * Registra a versão seguinte do mapa como divulgada, com a cópia do mapa
 * daquele momento, uma linha por sala e turno (UC41; RF065; RN42). Pode haver
 * pendências: as turmas sem sala aparecem no mapa como tal. O mapa igual à
 * última versão não tem o que divulgar.
 */
export const divulgarMapa = alteracao({
  area: "mapa_de_salas",
  entrada: c.divulgarMapa,
  async executar(ctx, { semestreId, observacao }): Promise<c.VersaoDoMapa> {
    const { codigo } = await lerSemestre(ctx.db, semestreId)
    // A versão sai de dentro da transação: se ler depois da gravação falhasse, a divulgação existiria
    // e quem chamou veria uma falha (e a nova tentativa seria recusada, porque o mapa já está igual).
    return comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        // Com o semestre travado, duas divulgações ao mesmo tempo passam em fila: a segunda
        // recebe o número seguinte, ou vê que o mapa já está igual. A unicidade de
        // semestre e número é a segunda barreira.
        const [semestre] = await tx.select().from(schema.semestre).where(eq(schema.semestre.id, semestreId)).for("update")
        if (semestre.situacao === "encerrado") throw new RegraRecusada(`O semestre ${semestre.codigo} já foi encerrado: o mapa dele não muda mais.`)

        const atual = copiaDoMapa(await montarMapa(tx, semestreId))
        if (atual.size === 0) throw new RegraRecusada("O mapa não tem salas: cadastre as salas antes de divulgar.")
        const ultima = (await lerVersoes(tx, semestreId)).at(-1)
        if (ultima) {
          const copia = (await lerCopias(tx, [ultima.id])).get(ultima.id)!
          if (copia.size > 0 && compararCopias(copia, atual).length === 0) {
            throw new RegraRecusada(`O mapa está igual à versão ${ultima.numero}: não há mudança para divulgar.`, { regra: "RN42" })
          }
        }

        const [nova] = await tx
          .insert(schema.versaoMapa)
          .values({ semestreId, numero: (ultima?.numero ?? 0) + 1, divulgadaPor: ctx.usuario.id, observacao })
          .returning({ id: schema.versaoMapa.id })
        await tx.insert(schema.versaoMapaItem).values(
          [...atual.values()].map((item) => ({ versaoMapaId: nova.id, salaId: item.sala.id, turnoId: item.turno.id, conteudo: item.conteudo })),
        )
        return (await montarVersoes(tx, semestreId)).find((v) => v.id === nova.id)!
      },
      { detalhe: `Divulgação do mapa de salas do ${codigo}` },
    )
  },
})

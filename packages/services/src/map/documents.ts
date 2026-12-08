/**
 * Documentos do Mapa de salas (UC40, UC43; RF062 a RF064, RF066; RNF006,
 * RNF009): a exportação do mapa em PDF, XLSX e CSV, e as placas das salas.
 *
 * O mapa exportado é o mesmo da tela (`mapaDoSemestre`), com os mesmos
 * filtros. A placa é a grade semanal da sala no dia do mapa, a mesma da
 * Agenda (`gradeDaSala`), com os docentes de cada aula e, na faixa livre, por
 * que a turma da sala não está nela (RF068).
 */
import { type Executor, schema } from "@aloca/database"
import { disponibilidade, documentos as d, mapa as m } from "@aloca/contracts"
import { htmlDasPlacas, htmlDoMapa, mapaEmCsv, mapaEmXlsx, nomeDasPlacas, nomeDoMapa } from "@aloca/documents"
import { asc, eq, inArray } from "drizzle-orm"

import { hoje, porNome } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { pdfDe } from "../files/files"
import { consulta } from "../operation"
import { lerSemestre } from "../allocation/periods"
import { gradesDasSalas } from "../availability/grid"
import { turnosDasFaixas } from "../availability/common"
import { lerSalas } from "../registry/rooms-read"
import { mapaDoSemestre } from "./map"
import { diaDoMapa, lerVersoes } from "./map-read"

async function nomeDoBloco(db: Executor, id: number) {
  const [bloco] = await db.select({ nome: schema.bloco.nome, sigla: schema.bloco.sigla }).from(schema.bloco).where(eq(schema.bloco.id, id))
  if (!bloco) throw new NaoEncontrado("Bloco não encontrado. Atualize a tela e tente de novo.")
  return bloco
}

async function nomeDoCurso(db: Executor, id: number) {
  const [curso] = await db.select({ nome: schema.curso.nome }).from(schema.curso).where(eq(schema.curso.id, id))
  if (!curso) throw new NaoEncontrado("Curso não encontrado. Atualize a tela e tente de novo.")
  return curso.nome
}

/**
 * O mapa do semestre, completo ou filtrado por bloco, curso ou turno, em PDF,
 * XLSX ou CSV UTF-8 (RF064, RNF009). O PDF segue o leiaute do documento do
 * D.A.A, por bloco e andar (RF062, RNF006).
 */
export const exportarMapa = consulta({
  area: "mapa_de_salas",
  entrada: d.exportarMapa,
  async executar(ctx, { formato, ...filtros }): Promise<d.ArquivoGerado> {
    const [bloco, curso] = await Promise.all([
      filtros.blocoId === undefined ? null : nomeDoBloco(ctx.db, filtros.blocoId),
      filtros.cursoId === undefined ? null : nomeDoCurso(ctx.db, filtros.cursoId),
    ])
    const mapa: m.MapaDoSemestre = await mapaDoSemestre(ctx, filtros)
    const turno = filtros.turnoId === undefined ? null : mapa.turnos[0].nome
    const dados: d.MapaParaExportar = { mapa, filtro: [bloco?.nome, curso, turno].filter(Boolean).join(" · "), geradoEm: hoje() }
    const nome = nomeDoMapa(dados, formato)

    if (formato === "xlsx") return { nome, tipo: d.TIPO_XLSX, conteudo: await mapaEmXlsx(dados) }
    if (formato === "csv") return { nome, tipo: d.TIPO_CSV, conteudo: mapaEmCsv(dados) }
    return pdfDe(ctx, nome, htmlDoMapa(dados))
  },
})

/** Os docentes de cada aula, em ordem de nome. */
async function docentesDasAulas(db: Executor, aulaIds: number[]) {
  const porAula = new Map<number, string[]>()
  if (!aulaIds.length) return porAula
  const { aula, disciplinaTurmaDocente: dtd, docente } = schema
  const linhas = await db
    .select({ aulaId: aula.id, nome: docente.nome })
    .from(aula)
    .innerJoin(dtd, eq(dtd.disciplinaTurmaId, aula.disciplinaTurmaId))
    .innerJoin(docente, eq(docente.id, dtd.docenteId))
    .where(inArray(aula.id, aulaIds))
    .orderBy(asc(docente.nome))
  for (const l of linhas) porAula.set(l.aulaId, [...(porAula.get(l.aulaId) ?? []), l.nome])
  return porAula
}

/**
 * As placas das salas (RF066): de uma sala, ou de todas as salas ativas (de um
 * bloco, se pedido), num PDF só, uma por página. A grade é a do dia do mapa,
 * como o mapa divulgado: as aulas com a sala que vale nesse dia (RN23) e os
 * usos fixos do turno.
 */
export const gerarPlacas = consulta({
  area: "mapa_de_salas",
  entrada: d.gerarPlacas,
  async executar(ctx, pedido): Promise<d.ArquivoGerado> {
    const { placas, nome } = await montarPlacas(ctx.db, pedido)
    return pdfDe(ctx, nome, htmlDasPlacas(placas))
  },
})

/** As placas pedidas, com o nome do arquivo, sem gerar o PDF. */
export async function montarPlacas(
  db: Executor,
  { semestreId, salaId, blocoId, soComUso }: { semestreId: number; salaId?: number; blocoId?: number; soComUso?: boolean },
): Promise<{ placas: d.PlacasParaImprimir; nome: string }> {
  const semestre = await lerSemestre(db, semestreId)
  const bloco = blocoId === undefined ? null : await nomeDoBloco(db, blocoId)

  let salas = await lerSalas(db, salaId === undefined ? { blocoId } : { ids: [salaId] })
  if (salaId !== undefined) {
    if (!salas.length) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
    if (salas[0].situacao === "desativada") throw new RegraRecusada(`A ${salas[0].codigo} está desativada: ela não tem placa.`)
  } else {
    salas = salas
      .filter((s) => s.situacao !== "desativada")
      .sort((a, b) => a.bloco.sigla.localeCompare(b.bloco.sigla) || a.andar - b.andar || a.codigo.localeCompare(b.codigo))
    if (!salas.length) throw new RegraRecusada(bloco ? `O ${bloco.nome} não tem salas ativas.` : "Não há salas ativas.")
  }

  const grade = await gradesDasSalas(db, semestre, diaDoMapa(semestre), salas.map((s) => s.id))
  if (soComUso && salaId === undefined) {
    salas = salas.filter((s) => grade.celulas.get(s.id)!.some((c) => c.usos.length > 0))
    if (!salas.length) throw new RegraRecusada("Nenhuma sala com aula ou uso fixo nesse escopo.")
  }
  const aulaIds = [...grade.celulas.values()].flatMap((celulas) => celulas.flatMap((c) => c.usos.flatMap((u) => (u.tipo === "aula" ? [u.aulaId] : []))))
  const [docentes, versoes] = await Promise.all([docentesDasAulas(db, [...new Set(aulaIds)]), lerVersoes(db, semestreId)])
  const turnos = turnosDasFaixas(grade.faixas)

  const placas = salas.map((sala): d.Placa => {
    const celulas = grade.celulas.get(sala.id)!
    const celulaEm = (dia: number, faixaId: number) => celulas.find((c) => c.dia === dia && c.faixaId === faixaId)!
    const livreEm = (dia: number, faixaId: number): d.LivreNaPlaca | null => {
      const celula = celulaEm(dia, faixaId)
      return celula.usos.length === 0 && celula.livrePor.length > 0 ? disponibilidade.marcaDaFaixaLivre(celula.livrePor[0]) : null
    }
    const usosEm = (dia: number, faixaId: number) =>
      celulaEm(dia, faixaId)
        .usos.map((u): d.UsoNaPlaca =>
          u.tipo === "aula"
            ? { tipo: "aula", disciplina: u.disciplina, docentes: docentes.get(u.aulaId) ?? [], turma: u.turma.nome }
            : { tipo: "uso_fixo", atividade: u.atividade },
        )
        .sort(porNome((u) => (u.tipo === "aula" ? u.turma : "")))
    return {
      sala: { codigo: sala.codigo, bloco: sala.bloco.nome, andar: sala.andar, tipo: sala.tipo, capacidade: sala.capacidade },
      semestre: semestre.codigo,
      dias: grade.dias,
      turnos: turnos.map((t) => ({
        nome: t.nome,
        faixas: t.faixas.map((f) => ({
          ordem: f.ordem,
          inicio: f.inicio,
          fim: f.fim,
          usos: grade.dias.map((dia) => usosEm(dia, f.id)),
          livres: grade.dias.map((dia) => livreEm(dia, f.id)),
        })),
      })),
    }
  })

  const nome = nomeDasPlacas({ semestre: semestre.codigo, sala: salaId === undefined ? undefined : salas[0].codigo, bloco: bloco?.sigla })
  return { placas: { placas, versaoDoMapa: versoes.at(-1)?.numero ?? null, geradasEm: hoje() }, nome }
}

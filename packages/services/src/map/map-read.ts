/**
 * Leitura do mapa de salas e das cópias das versões (RF062, RF063, RF065; RN42).
 *
 * O mapa é calculado a cada leitura, a partir da sala de referência das
 * turmas, dos usos fixos e das destinações do semestre. A divulgação guarda a
 * cópia do mapa, uma linha por sala e turno (B12), e a exportação (fase I) usa
 * o mesmo cálculo.
 */
import { type Executor, quantidadeConsideradaDasTurmas, schema } from "@aloca/database"
import type { mapa as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm"

import { emIso, hoje, porNome } from "../common"
import { lerSemestre, type Semestre } from "../allocation/periods"
import { lerSalas } from "../registry/rooms-read"

/**
 * O dia do mapa: hoje, dentro do semestre. Antes do início, o primeiro dia;
 * depois do fim, o último (sequência 06, "mapa atual").
 */
export function diaDoMapa(semestre: { inicio: string; fim: string }, agora = hoje()) {
  return agora < semestre.inicio ? semestre.inicio : agora > semestre.fim ? semestre.fim : agora
}

/** Uma linha do mapa, com o bloco e o andar para agrupar. */
export type LinhaCompleta = c.LinhaDoMapa & { bloco: c.BlocoDoMapa["bloco"]; andar: number }

/** O mapa do semestre inteiro, sem filtros: para a tela, a divulgação e a exportação. */
export interface MapaCompleto {
  semestre: Semestre
  titulo: string
  data: string
  turnos: { id: number; nome: string }[]
  /** Em ordem de bloco, andar e código. */
  linhas: LinhaCompleta[]
  turmasSemSala: c.MapaDoSemestre["turmasSemSala"]
}

/** O conteúdo de uma sala num turno, numa cópia do mapa. */
export interface ItemDaCopia {
  sala: { id: number; codigo: string }
  turno: { id: number; nome: string; ordem: number }
  conteudo: string
}

/** Uma cópia do mapa, pela chave `sala:turno`. */
export type Copia = Map<string, ItemDaCopia>

export const chaveDaCelula = (salaId: number, turnoId: number) => `${salaId}:${turnoId}`

/** "SALAS - TURMAS - 2026.1/2026.2": o ano letivo do técnico, se o semestre tiver, ou o semestre (RF062). */
async function tituloDoMapa(db: Executor, semestre: Semestre) {
  const { anoLetivoTecnico: ano, semestre: s } = schema
  const [par] = await db
    .select({ primeiroId: ano.primeiroSemestreId, segundoId: ano.segundoSemestreId })
    .from(ano)
    .where(or(eq(ano.primeiroSemestreId, semestre.id), eq(ano.segundoSemestreId, semestre.id)))
  if (!par) return `SALAS - TURMAS - ${semestre.codigo}`
  const codigos = await db.select({ id: s.id, codigo: s.codigo }).from(s).where(inArray(s.id, [par.primeiroId, par.segundoId]))
  const codigo = (id: number) => codigos.find((x) => x.id === id)!.codigo
  return `SALAS - TURMAS - ${codigo(par.primeiroId)}/${codigo(par.segundoId)}`
}

/** O texto da célula, como no documento do D.A.A (RF063). */
function conteudoDa(celula: Omit<c.CelulaDoMapa, "conteudo" | "mudou">): string {
  if (celula.tipo === "turma") return celula.turmas.map((t) => t.nome).join(" / ")
  if (celula.tipo === "uso_fixo") return celula.usoFixo!.atividade
  if (celula.tipo === "destinacao") return celula.destinacao!.curso.nome.toLocaleUpperCase("pt-BR")
  return celula.tipo === "laboratorio" ? "laboratório" : "livre"
}

/**
 * Monta o mapa do semestre no dia do mapa. A célula traz a turma que tem a
 * sala como sala de referência no turno; sem turma, o uso fixo; sem uso fixo,
 * o curso destinado (RF063, RN28). O laboratório sem turma é do horário
 * oficial.
 *
 * A sala desativada não aparece no mapa do semestre em preparação ou de
 * trabalho (RF005): ela só se desativa sem usos daqui para a frente
 * (`desativarSala`), então nada dela some sem aviso. No semestre encerrado, ela
 * continua no mapa quando teve uso nele, como nos documentos da época.
 */
export async function montarMapa(db: Executor, semestreId: number): Promise<MapaCompleto> {
  const semestre = await lerSemestre(db, semestreId)
  const data = diaDoMapa(semestre)
  const { turno, turma, turmaSalaReferencia: vigencia, curso, usoFixo, destinacao } = schema
  const cursoDaLinha = { id: curso.id, sigla: curso.sigla, nome: curso.nome }

  const [turnos, salas, turmas, usos, destinacoes, titulo] = await Promise.all([
    db.select({ id: turno.id, nome: turno.nome, ordem: turno.ordem }).from(turno).orderBy(asc(turno.ordem)),
    lerSalas(db),
    // A sala de referência que vale no dia, pela vigência: antes de uma troca, a antiga (RN23).
    db
      .select({
        id: turma.id,
        nome: turma.nome,
        turnoId: turma.turnoId,
        reoferta: turma.reoferta,
        curso: cursoDaLinha,
        salaId: vigencia.salaId,
      })
      .from(turma)
      .innerJoin(curso, eq(curso.id, turma.cursoId))
      .leftJoin(
        vigencia,
        and(eq(vigencia.turmaId, turma.id), lte(vigencia.vigenteDesde, data), or(isNull(vigencia.vigenteAte), gte(vigencia.vigenteAte, data))),
      )
      .where(eq(turma.semestreId, semestreId)),
    db
      .select({ id: usoFixo.id, salaId: usoFixo.salaId, turnoId: usoFixo.turnoId, atividade: usoFixo.atividade })
      .from(usoFixo)
      .where(eq(usoFixo.semestreId, semestreId)),
    db
      .select({ id: destinacao.id, salaId: destinacao.salaId, turnoId: destinacao.turnoId, curso: cursoDaLinha })
      .from(destinacao)
      .innerJoin(curso, eq(curso.id, destinacao.cursoId))
      .where(eq(destinacao.semestreId, semestreId)),
    tituloDoMapa(db, semestre),
  ])

  // Uma linha por turma, mesmo se duas vigências tocassem o dia.
  const unicas = [...new Map(turmas.map((t) => [t.id, t])).values()]
  const quantidades = unicas.length ? await quantidadeConsideradaDasTurmas(db, unicas.map((t) => t.id)) : []
  const quantidadeDe = new Map(quantidades.map((q) => [q.turmaId, q.quantidadeConsiderada]))
  const comConteudo = new Set([...unicas.flatMap((t) => (t.salaId ? [t.salaId] : [])), ...usos.map((u) => u.salaId), ...destinacoes.map((d) => d.salaId)])

  const linhas: LinhaCompleta[] = salas
    .filter((s) => s.situacao !== "desativada" || (semestre.situacao === "encerrado" && comConteudo.has(s.id)))
    .sort((a, b) => a.bloco.sigla.localeCompare(b.bloco.sigla) || a.andar - b.andar || a.codigo.localeCompare(b.codigo))
    .map((s) => ({
      bloco: s.bloco,
      andar: s.andar,
      sala: { id: s.id, codigo: s.codigo, tipo: s.tipo, capacidade: s.capacidade },
      celulas: turnos.map((t): c.CelulaDoMapa => {
        const daCelula = unicas
          .filter((x) => x.salaId === s.id && x.turnoId === t.id)
          .sort(porNome((x) => x.nome))
          .map((x): c.TurmaNoMapa => {
            const quantidade = quantidadeDe.get(x.id) ?? null
            return {
              id: x.id,
              nome: x.nome,
              curso: x.curso,
              quantidadeConsiderada: quantidade,
              acimaDaCapacidade: quantidade !== null && s.capacidade !== null && quantidade > s.capacidade,
            }
          })
        const uso = usos.find((u) => u.salaId === s.id && u.turnoId === t.id)
        const destinada = destinacoes.find((d) => d.salaId === s.id && d.turnoId === t.id)
        const tipo: c.TipoDeCelula = daCelula.length
          ? "turma"
          : uso
            ? "uso_fixo"
            : destinada
              ? "destinacao"
              : s.tipo === "laboratorio"
                ? "laboratorio"
                : "livre"
        const celula = {
          turno: { id: t.id, nome: t.nome },
          tipo,
          turmas: daCelula,
          usoFixo: uso ? { id: uso.id, atividade: uso.atividade } : null,
          destinacao: destinada ? { id: destinada.id, curso: destinada.curso } : null,
        }
        return { ...celula, conteudo: conteudoDa(celula), mudou: false }
      }),
    }))

  const turmasSemSala = unicas
    .filter((t) => t.salaId === null && !t.reoferta)
    .sort(porNome((t) => t.nome))
    .map((t) => {
      const doTurno = turnos.find((x) => x.id === t.turnoId)!
      return { id: t.id, nome: t.nome, curso: t.curso, turno: { id: doTurno.id, nome: doTurno.nome } }
    })

  return { semestre, titulo, data, turnos: turnos.map(({ id, nome }) => ({ id, nome })), linhas, turmasSemSala }
}

/** A cópia do mapa calculado, como a divulgação grava. */
export function copiaDoMapa(mapa: MapaCompleto): Copia {
  const ordem = new Map<number, number>()
  mapa.turnos.forEach((t, i) => ordem.set(t.id, i))
  const copia: Copia = new Map()
  for (const linha of mapa.linhas) {
    for (const celula of linha.celulas) {
      copia.set(chaveDaCelula(linha.sala.id, celula.turno.id), {
        sala: { id: linha.sala.id, codigo: linha.sala.codigo },
        turno: { ...celula.turno, ordem: ordem.get(celula.turno.id)! },
        conteudo: celula.conteudo,
      })
    }
  }
  return copia
}

/** As versões divulgadas do semestre, da primeira à mais recente. */
export async function lerVersoes(db: Executor, semestreId: number): Promise<c.VersaoResumida[]> {
  const { versaoMapa: v, usuario } = schema
  const linhas = await db
    .select({ id: v.id, numero: v.numero, divulgadaEm: v.divulgadaEm, observacao: v.observacao, porId: usuario.id, porNome: usuario.nome })
    .from(v)
    .innerJoin(usuario, eq(usuario.id, v.divulgadaPor))
    .where(eq(v.semestreId, semestreId))
    .orderBy(asc(v.numero))
  return linhas.map((l) => ({
    id: l.id,
    numero: l.numero,
    divulgadaEm: emIso(l.divulgadaEm)!,
    divulgadaPor: { id: l.porId, nome: l.porNome },
    observacao: l.observacao,
  }))
}

/** As cópias das versões pedidas. A versão gravada antes da cópia existir vem vazia. */
export async function lerCopias(db: Executor, versaoIds: readonly number[]): Promise<Map<number, Copia>> {
  const copias = new Map<number, Copia>(versaoIds.map((id) => [id, new Map()]))
  if (versaoIds.length === 0) return copias
  const { versaoMapaItem: item, sala, turno } = schema
  const linhas = await db
    .select({
      versaoId: item.versaoMapaId,
      salaId: sala.id,
      codigo: sala.codigo,
      turnoId: turno.id,
      turno: turno.nome,
      ordem: turno.ordem,
      conteudo: item.conteudo,
    })
    .from(item)
    .innerJoin(sala, eq(sala.id, item.salaId))
    .innerJoin(turno, eq(turno.id, item.turnoId))
    .where(inArray(item.versaoMapaId, [...versaoIds]))
  for (const l of linhas) {
    copias.get(l.versaoId)!.set(chaveDaCelula(l.salaId, l.turnoId), {
      sala: { id: l.salaId, codigo: l.codigo },
      turno: { id: l.turnoId, nome: l.turno, ordem: l.ordem },
      conteudo: l.conteudo,
    })
  }
  return copias
}

/** As células que mudaram de uma cópia para a outra, em ordem de sala e turno (RN42). */
export function compararCopias(antes: Copia, depois: Copia): c.MudancaDoMapa[] {
  const mudancas: { mudanca: c.MudancaDoMapa; ordem: number }[] = []
  for (const chave of new Set([...antes.keys(), ...depois.keys()])) {
    const a = antes.get(chave)
    const d = depois.get(chave)
    if (a?.conteudo === d?.conteudo) continue
    const item = (d ?? a)!
    mudancas.push({
      mudanca: {
        sala: item.sala,
        turno: { id: item.turno.id, nome: item.turno.nome },
        antes: a?.conteudo ?? null,
        depois: d?.conteudo ?? null,
      },
      ordem: item.turno.ordem,
    })
  }
  return mudancas
    .sort((x, y) => x.mudanca.sala.codigo.localeCompare(y.mudanca.sala.codigo) || x.ordem - y.ordem)
    .map((x) => x.mudanca)
}

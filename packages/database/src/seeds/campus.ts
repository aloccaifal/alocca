/**
 * Campus do protótipo: blocos, itens de vistoria, salas e indisponibilidades.
 * Serve à semente de demonstração e à semente só das salas. As vistorias
 * ficam na demonstração, porque cada uma pertence a um semestre.
 */
import { count } from "drizzle-orm"

import * as s from "../schema"
import { comAutor } from "../transaction"
import type { Executor, Transacao } from "../types"
import { dataIso } from "./demo"
import { SementeRecusada } from "./errors"
import type { DadosDoPrototipo } from "./prototype"
import { lerDadosDoPrototipo } from "./prototype"

/** Grava blocos, itens de vistoria, salas e indisponibilidades; devolve os ids por sigla, nome e código. */
export async function gravarCampus(tx: Transacao, D: DadosDoPrototipo) {
  const blocos = new Map<string, number>()
  for (const bloco of D.blocos) {
    const [novo] = await tx.insert(s.bloco).values({ sigla: bloco.id, nome: bloco.nome }).returning({ id: s.bloco.id })
    blocos.set(bloco.id, novo.id)
  }

  const itens = new Map<string, number>()
  const nomesDosItens = [
    ...D.itensVistoria,
    ...D.salas.flatMap((sala) => Object.keys(sala.itens).map((nome) => ({ nome, ativo: true }))),
  ]
  for (const item of nomesDosItens) {
    if (itens.has(item.nome)) continue
    const [novo] = await tx
      .insert(s.itemVistoria)
      .values({ nome: item.nome, noFormulario: item.ativo, ordem: itens.size + 1 })
      .returning({ id: s.itemVistoria.id })
    itens.set(item.nome, novo.id)
  }

  const salas = new Map<string, number>()
  for (const sala of D.salas) {
    const andar = sala.codigo.split("-")[1]
    const [nova] = await tx
      .insert(s.sala)
      .values({
        blocoId: blocos.get(sala.bloco)!,
        codigo: sala.codigo,
        andar: andar === "T" ? 0 : Number(andar),
        tipo: sala.tipo === "Laboratório" ? "laboratorio" : "convencional",
        nomeNoHorario: sala.lab ?? null,
        situacao: sala.situacao === "Desativada" ? "desativada" : "ativa",
      })
      .returning({ id: s.sala.id })
    salas.set(sala.codigo, nova.id)

    if (sala.indisponivel) {
      await tx.insert(s.indisponibilidadeSala).values({
        salaId: nova.id,
        de: dataIso(sala.indisponivel.de),
        ate: dataIso(sala.indisponivel.ate),
        motivo: sala.indisponivel.motivo,
      })
    }
  }

  return { blocos, itens, salas }
}

/**
 * Grava só o campus do protótipo (blocos, itens de vistoria e salas), sem
 * semestre nem turma. Recusa um banco que já tenha salas.
 */
export async function semearSalas(db: Executor, autorId: number, dados?: DadosDoPrototipo) {
  const D = dados ?? lerDadosDoPrototipo()
  const [{ salas }] = await db.select({ salas: count() }).from(s.sala)
  if (salas > 0) throw new SementeRecusada("O banco já tem salas. A semente de salas só roda num banco sem salas.")
  const campus = await comAutor(db, autorId, (tx) => gravarCampus(tx, D), { detalhe: "Semente de salas" })
  return { blocos: campus.blocos.size, salas: campus.salas.size }
}

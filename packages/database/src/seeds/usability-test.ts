/**
 * Semente do teste de usabilidade: o banco quase vazio em que o participante
 * importa o horário oficial de 2026 e faz as tarefas do teste (alocar, encaixar,
 * reservar e conferir o mapa). Só para o ambiente do teste, nunca para a
 * implantação no IFAL.
 *
 * Grava só o que é fixo, depois da semente de referência (`pnpm db:seed`):
 * - o campus do protótipo (blocos, itens de vistoria e salas) e os laboratórios
 *   que o PDF cita, pelo nome no horário (`usability-test-data.ts`);
 * - o semestre 2027.1, de trabalho e ainda por começar, com as faixas padrão: as
 *   mudanças valem desde o início dele, e a data da reserva fica no futuro (RN56);
 * - a vistoria concluída das salas nesse semestre, que dá a capacidade (RN09) e
 *   os itens com problema, como o projetor da BEDI-1-02;
 * - os cursos do PDF, as disciplinas fora da sala e os logins do teste.
 *
 * Turmas, disciplinas, aulas, alocações e reservas nascem da importação e das
 * telas, feitas pelo participante.
 */
import { count } from "drizzle-orm"

import { FUSO } from "../client"
import * as s from "../schema"
import { comAutor } from "../transaction"
import type { Executor, Transacao } from "../types"
import { incluirUsuario } from "../users"
import { gravarCampus } from "./campus"
import { SementeRecusada } from "./errors"
import { lerDadosDoPrototipo } from "./prototype"
import { gravarPapeisDeReferencia } from "./reference"
import {
  CURSOS_DO_TESTE,
  LABORATORIOS_DO_TESTE,
  type LoginDoTeste,
  SEMESTRE_DO_TESTE,
  USUARIOS_DO_TESTE,
} from "./usability-test-data"

export { CURSOS_DO_TESTE, LABORATORIOS_DO_TESTE, SEMESTRE_DO_TESTE, USUARIOS_DO_TESTE } from "./usability-test-data"

/** O papel dos logins do teste: o mesmo da equipe que aloca no D.A.A. */
const PAPEL_DO_TESTE = "alocação"

/** Os itens dos laboratórios novos, todos em condições de uso: [quantidade, em condições]. */
const ITENS_DO_LABORATORIO: Record<string, [number, boolean]> = {
  Projetor: [1, true],
  "Ar-condicionado": [2, true],
  "Quadro branco": [1, true],
  Tomadas: [10, true],
}

export interface OpcoesDoTeste {
  /** A senha de cada login do teste. */
  senhas: Readonly<Record<LoginDoTeste, string>>
  /** Dia da vistoria; sem ele, hoje no fuso do campus. */
  hoje?: string
}

export interface ResultadoDoTeste {
  blocos: number
  salas: number
  laboratorios: number
  vistorias: number
  cursos: number
  faixas: number
  usuarios: string[]
}

/**
 * Grava a base do teste. O autor é um usuário que já existe, normalmente o
 * administrador da semente de referência. Recusa um banco que já tenha salas ou
 * semestres, e um banco sem as faixas padrão (rode antes o `pnpm db:seed`).
 */
export async function semearTesteDeUsabilidade(db: Executor, autorId: number, opcoes: OpcoesDoTeste): Promise<ResultadoDoTeste> {
  const [{ semestres }] = await db.select({ semestres: count() }).from(s.semestre)
  const [{ salas }] = await db.select({ salas: count() }).from(s.sala)
  if (semestres > 0 || salas > 0) {
    throw new SementeRecusada("O banco já tem semestres ou salas. A semente do teste de usabilidade só roda num banco novo, logo depois do pnpm db:seed.")
  }
  const [{ faixas }] = await db.select({ faixas: count() }).from(s.faixaPadrao)
  if (faixas === 0) throw new SementeRecusada("Faltam as faixas de horário padrão. Rode antes o pnpm db:seed.")

  const hoje = opcoes.hoje ?? new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date())
  const gravado = await comAutor(db, autorId, (tx) => gravarBase(tx, hoje), { detalhe: "Semente do teste de usabilidade" })

  const papelId = gravado.papeis.get(PAPEL_DO_TESTE)
  if (papelId === undefined) throw new SementeRecusada(`O papel ${PAPEL_DO_TESTE} não existe. Rode antes o pnpm db:seed.`)
  for (const u of USUARIOS_DO_TESTE) {
    await incluirUsuario(db, autorId, { ...u, senha: opcoes.senhas[u.login], papelIds: [papelId] })
  }

  return { ...gravado.contagens, usuarios: USUARIOS_DO_TESTE.map((u) => u.login) }
}

async function gravarBase(tx: Transacao, hoje: string) {
  const papeis = await gravarPapeisDeReferencia(tx)

  // --- Campus: o do protótipo e os laboratórios do PDF ---------------------------
  const D = lerDadosDoPrototipo()
  const { blocos, itens, salas } = await gravarCampus(tx, D)
  for (const lab of LABORATORIOS_DO_TESTE) {
    const andar = lab.codigo.split("-")[1]
    const [nova] = await tx
      .insert(s.sala)
      .values({
        blocoId: blocos.get(lab.bloco)!,
        codigo: lab.codigo,
        andar: andar === "T" ? 0 : Number(andar),
        tipo: "laboratorio",
        nomeNoHorario: lab.nomeNoHorario,
        situacao: "ativa",
      })
      .returning({ id: s.sala.id })
    salas.set(lab.codigo, nova.id)
  }

  // --- Semestre de trabalho, com as faixas padrão --------------------------------
  const [semestre] = await tx
    .insert(s.semestre)
    .values({ codigo: SEMESTRE_DO_TESTE.codigo, inicio: SEMESTRE_DO_TESTE.inicio, fim: SEMESTRE_DO_TESTE.fim, situacao: "de_trabalho" })
    .returning({ id: s.semestre.id })
  const padrao = await tx.select().from(s.faixaPadrao)
  await tx
    .insert(s.faixaHorario)
    .values(padrao.map((f) => ({ semestreId: semestre.id, turnoId: f.turnoId, ordem: f.ordem, inicio: f.inicio, fim: f.fim })))

  // --- Vistoria concluída: as salas do protótipo que têm vistoria e os laboratórios novos ---
  const vistoriadas = [
    ...D.salas
      .filter((sala) => sala.vistoria && sala.cadeiras != null)
      .map((sala) => ({ codigo: sala.codigo, cadeiras: sala.cadeiras!, itens: sala.itens })),
    ...LABORATORIOS_DO_TESTE.map((lab) => ({ codigo: lab.codigo, cadeiras: lab.cadeiras, itens: ITENS_DO_LABORATORIO })),
  ]
  for (const sala of vistoriadas) {
    const [vistoria] = await tx
      .insert(s.vistoria)
      .values({
        salaId: salas.get(sala.codigo)!,
        semestreId: semestre.id,
        situacao: "concluida",
        data: hoje,
        cadeirasPresentes: sala.cadeiras,
        concluidaEm: new Date(),
      })
      .returning({ id: s.vistoria.id })
    await tx.insert(s.itemVistoriado).values(
      Object.entries(sala.itens).map(([nome, [quantidade, emCondicoes]]) => ({
        vistoriaId: vistoria.id,
        itemVistoriaId: itens.get(nome)!,
        totalPresente: quantidade,
        comProblema: emCondicoes ? 0 : quantidade,
        problema: emCondicoes ? null : "Não funciona.",
      })),
    )
  }

  // --- Cursos do PDF e disciplinas fora da sala ----------------------------------
  await tx.insert(s.curso).values(
    CURSOS_DO_TESTE.map((c) => ({
      sigla: c.sigla,
      nome: c.nome,
      nivel: c.nivel,
      blocoReferenciaId: c.bloco ? blocos.get(c.bloco)! : null,
    })),
  )
  if (D.disciplinasFora.length) {
    await tx.insert(s.disciplinaForaDaSala).values(D.disciplinasFora.map((nome) => ({ nome })))
  }

  return {
    papeis,
    contagens: {
      blocos: blocos.size,
      salas: salas.size,
      laboratorios: LABORATORIOS_DO_TESTE.length,
      vistorias: vistoriadas.length,
      cursos: CURSOS_DO_TESTE.length,
      faixas: padrao.length,
    },
  }
}

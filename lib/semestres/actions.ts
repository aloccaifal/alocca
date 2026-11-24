"use server"

import type { semestres } from "@aloca/contracts"
import {
  alterarSemestre,
  desfazerAnoLetivo,
  desmarcarDiaSemAula,
  excluirSemestre,
  formarAnoLetivo,
  herdarDoSemestreAnterior,
  incluirSemestre,
  listarSemestres,
  marcarDiaSemAula,
  NaoEncontrado,
  previaDaHeranca,
  reabrirSemestre,
  tornarSemestreDeTrabalho,
} from "@aloca/services"

import { cookies } from "next/headers"

import { COOKIE_DO_SEMESTRE } from "@/lib/server/contexto"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

/** Cria o semestre em preparação, com as faixas de horário do anterior (UC01). */
export async function incluirSemestreAction(pedido: semestres.IncluirSemestre): Promise<Resultado<semestres.SemestreDaLista>> {
  return executarAcao((ctx) => incluirSemestre(ctx, pedido))
}

export async function alterarSemestreAction(pedido: semestres.AlterarSemestre): Promise<Resultado<semestres.SemestreDaLista>> {
  return executarAcao((ctx) => alterarSemestre(ctx, pedido))
}

export async function excluirSemestreAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => excluirSemestre(ctx, { id }))
}

/** Junta os dois semestres no ano letivo do técnico (RN22). */
export async function formarAnoLetivoAction(pedido: { semestreId: number; outroSemestreId: number }): Promise<Resultado<semestres.SemestreDaLista>> {
  return executarAcao((ctx) => formarAnoLetivo(ctx, pedido))
}

export async function desfazerAnoLetivoAction(id: number): Promise<Resultado<semestres.SemestreDaLista>> {
  return executarAcao((ctx) => desfazerAnoLetivo(ctx, { id }))
}

/** O semestre em preparação vira o de trabalho, e o de trabalho atual é encerrado. */
export async function tornarSemestreDeTrabalhoAction(id: number): Promise<Resultado<semestres.SemestreDaLista>> {
  return executarAcao((ctx) => tornarSemestreDeTrabalho(ctx, { id }))
}

/** Desfaz o encerramento: o semestre volta a ser o de trabalho, e o atual volta à preparação (se é mais novo). */
export async function reabrirSemestreAction(id: number): Promise<Resultado<semestres.SemestreDaLista>> {
  return executarAcao((ctx) => reabrirSemestre(ctx, { id }))
}

/** O semestre do dia é o que tem a data entre o início e o fim (RN36). */
export async function marcarDiaSemAulaAction(pedido: semestres.MarcarDiaSemAula): Promise<Resultado<semestres.DiaSemAula>> {
  return executarAcao((ctx) => marcarDiaSemAula(ctx, pedido))
}

export async function desmarcarDiaSemAulaAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => desmarcarDiaSemAula(ctx, { id }))
}

/** O que o semestre anterior deixa herdar; é consulta, e a tela não se atualiza por causa dela (UC02). */
export async function previaDaHerancaAction(semestreId: number): Promise<Resultado<semestres.PreviaDaHeranca>> {
  return executarAcao((ctx) => previaDaHeranca(ctx, { semestreId }), () => {})
}

/** Grava os registros escolhidos na prévia (RF060, RF061). */
export async function herdarAction(pedido: semestres.Herdar): Promise<Resultado<semestres.ResultadoDaHeranca>> {
  return executarAcao((ctx) => herdarDoSemestreAnterior(ctx, pedido))
}

/**
 * O semestre que as telas de quem escolheu passam a mostrar e editar. A escolha é da pessoa (um cookie):
 * não muda o semestre de trabalho, que é de todos e se troca em Semestres.
 */
export async function escolherSemestreAction(id: number): Promise<Resultado<{ id: number; codigo: string }>> {
  return executarAcao(async (ctx) => {
    const { itens } = await listarSemestres(ctx, undefined)
    const semestre = itens.find((s) => s.id === id)
    if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
    ;(await cookies()).set(COOKIE_DO_SEMESTRE, String(semestre.id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 })
    return { id: semestre.id, codigo: semestre.codigo }
  })
}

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
  marcarDiaSemAula,
  previaDaHeranca,
  tornarSemestreDeTrabalho,
} from "@aloca/services"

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

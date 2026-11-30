"use server"

import type { cadastros, importacao, vistoria } from "@aloca/contracts"
import {
  alterarCurso,
  desativarCurso,
  devolverItemAoFormulario,
  importar,
  incluirCurso,
  incluirDisciplinaForaDaSala,
  incluirItemVistoria,
  previaDaImportacao,
  reativarCurso,
  removerDisciplinaForaDaSala,
  renomearItemVistoria,
  salvarFaixasPadrao,
  tirarItemDoFormulario,
} from "@aloca/services"

import { executarAcao, type Resultado } from "@/lib/server/resultado"

// Cursos (UC03) -------------------------------------------------------------

export async function incluirCursoAction(pedido: cadastros.IncluirCurso): Promise<Resultado<cadastros.CursoDaLista>> {
  return executarAcao((ctx) => incluirCurso(ctx, pedido))
}

export async function alterarCursoAction(pedido: cadastros.AlterarCurso): Promise<Resultado<cadastros.CursoDaLista>> {
  return executarAcao((ctx) => alterarCurso(ctx, pedido))
}

/** O serviço recusa o curso com turmas no semestre: a tela mostra o motivo. */
export async function desativarCursoAction(id: number): Promise<Resultado<cadastros.CursoDaLista>> {
  return executarAcao((ctx) => desativarCurso(ctx, { id }))
}

export async function reativarCursoAction(id: number): Promise<Resultado<cadastros.CursoDaLista>> {
  return executarAcao((ctx) => reativarCurso(ctx, { id }))
}

// Turnos e faixas de horário (UC04) -----------------------------------------

export async function salvarFaixasPadraoAction(pedido: cadastros.SalvarFaixasPadrao): Promise<Resultado<cadastros.TurnoComFaixas>> {
  return executarAcao((ctx) => salvarFaixasPadrao(ctx, pedido))
}

// Disciplinas fora da sala (UC05) -------------------------------------------

export async function incluirDisciplinaForaAction(nome: string): Promise<Resultado<cadastros.DisciplinaForaDaSala>> {
  return executarAcao((ctx) => incluirDisciplinaForaDaSala(ctx, { nome }))
}

export async function removerDisciplinaForaAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => removerDisciplinaForaDaSala(ctx, { id }))
}

// Catálogo de vistoria ------------------------------------------------------

export async function incluirItemVistoriaAction(nome: string): Promise<Resultado<vistoria.ItemDoCatalogo>> {
  return executarAcao((ctx) => incluirItemVistoria(ctx, { nome }))
}

export async function renomearItemVistoriaAction(pedido: { id: number; nome: string }): Promise<Resultado<vistoria.ItemDoCatalogo>> {
  return executarAcao((ctx) => renomearItemVistoria(ctx, pedido))
}

/** Sai do formulário sem apagar o que as vistorias anteriores contaram. */
export async function tirarItemDoFormularioAction(id: number): Promise<Resultado<vistoria.ItemDoCatalogo>> {
  return executarAcao((ctx) => tirarItemDoFormulario(ctx, { id }))
}

export async function devolverItemAoFormularioAction(id: number): Promise<Resultado<vistoria.ItemDoCatalogo>> {
  return executarAcao((ctx) => devolverItemAoFormulario(ctx, { id }))
}

// Importação por planilha modelo (UC46) -------------------------------------

/** O cadastro, o semestre (só dos cadastros do semestre) e o arquivo, como o formulário manda. */
function doFormulario(dados: FormData) {
  const semestre = dados.get("semestreId")
  return {
    cadastro: String(dados.get("cadastro")) as importacao.CadastroImportavel,
    ...(semestre ? { semestreId: Number(semestre) } : {}),
    arquivo: dados.get("arquivo") as File,
  }
}

/** Confere a planilha linha por linha, sem gravar; é consulta, e a tela não se atualiza por causa dela (RF089). */
export async function previaDaImportacaoAction(dados: FormData): Promise<Resultado<importacao.PreviaDaImportacao>> {
  return executarAcao((ctx) => previaDaImportacao(ctx, doFormulario(dados)), () => {})
}

/** Grava as linhas que a prévia mostrou sem problema e a pessoa confirmou (RN43). */
export async function importarAction(dados: FormData): Promise<Resultado<importacao.ResultadoDaImportacao>> {
  return executarAcao((ctx) =>
    importar(ctx, {
      ...doFormulario(dados),
      assinatura: String(dados.get("assinatura") ?? ""),
      linhas: dados.getAll("linha").map(Number),
    }),
  )
}

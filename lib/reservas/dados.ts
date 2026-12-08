import "server-only"

import type { cadastros, disponibilidade } from "@aloca/contracts"
import { detalharReserva, listarReservas, NaoEncontrado, SemPermissao } from "@aloca/services"

import { contextoDoUsuario, semestreDaTelaId } from "@/lib/server/contexto"
import { lerTurnosComFaixas } from "@/lib/turmas/dados"
import { lerCadastroDeSalas } from "@/lib/salas/dados"

const ID_MAXIMO = 2_147_483_647

/** As reservas do semestre da tela, com os filtros e a página pedidos (RF080). */
export async function lerReservas(
  filtros: Omit<disponibilidade.FiltrosDasReservas, "semestreId">,
): Promise<disponibilidade.ListaDeReservas> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDaTelaId(ctx)
  return listarReservas(ctx, { ...filtros, semestreId })
}

/**
 * O semestre da tela, para a importação das reservas recorrentes por planilha (RF095). Só quem altera as
 * reservas importa (RN45): para quem só consulta, `null`, e o botão não aparece.
 */
export async function lerImportacaoDeReservas(): Promise<{ semestreId: number } | null> {
  const ctx = await contextoDoUsuario()
  if (ctx.permissoes.disponibilidade_e_reservas !== "consultar_e_alterar") return null
  return { semestreId: await semestreDaTelaId(ctx) }
}

/** A reserva com as outras datas da série; `null` se não existe (ou se o id nem caberia no banco). */
export async function lerReserva(id: number): Promise<disponibilidade.ReservaDetalhada | null> {
  if (!Number.isInteger(id) || id < 1 || id > ID_MAXIMO) return null
  const ctx = await contextoDoUsuario()
  try {
    return await detalharReserva(ctx, { id })
  } catch (erro) {
    if (erro instanceof NaoEncontrado) return null
    throw erro
  }
}

/**
 * As salas ativas, para escolher onde reservar. São do cadastro, que é outra permissão: quem reserva sem
 * consultar os cadastros fica sem a lista, em vez de sem a tela.
 */
export async function lerSalasParaReservar(): Promise<{ id: number; codigo: string; capacidade: number | null; bloco: { id: number; sigla: string; nome: string } }[] | null> {
  try {
    const { salas } = await lerCadastroDeSalas()
    return salas.filter((s: cadastros.SalaDaLista) => s.situacao === "ativa").map(({ id, codigo, capacidade, bloco }) => ({ id, codigo, capacidade, bloco }))
  } catch (erro) {
    if (erro instanceof SemPermissao) return null
    throw erro
  }
}

/**
 * Os turnos para o formulário e o filtro de turno. Eles são dos cadastros: sem acesso a eles, a lista
 * de reservas continua e só falta o formulário de reserva nova (vazio, o botão fica desligado).
 */
export async function lerTurnosParaReservar(): Promise<cadastros.TurnoComFaixas[]> {
  try {
    return await lerTurnosComFaixas()
  } catch (erro) {
    if (erro instanceof SemPermissao) return []
    throw erro
  }
}

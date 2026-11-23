import "server-only"

import { SemPermissao } from "@aloca/services"

import type { OpcoesDoMapa } from "@/components/room-map/room-map-panel"
import { lerBlocosComSala } from "@/lib/salas/dados"
import { lerCursos, lerTurnos } from "@/lib/turmas/dados"

/**
 * Os blocos, os cursos e os turnos dos filtros do mapa. Os três vêm dos cadastros: quem vê o mapa
 * sem consultar os cadastros recebe `null`, e a tela mostra o mapa com os filtros indisponíveis.
 */
export async function lerOpcoesDoMapa(): Promise<OpcoesDoMapa | null> {
  try {
    const [blocos, cursos, turnos] = await Promise.all([lerBlocosComSala(), lerCursos(), lerTurnos()])
    return { blocos, cursos, turnos }
  } catch (erro) {
    if (erro instanceof SemPermissao) return null
    throw erro
  }
}

import "server-only"

import type { cadastros, vistoria } from "@aloca/contracts"
import { andamentoDaVistoria, formularioDaVistoria, listarBlocos, listarItensVistoria, listarSalas } from "@aloca/services"

import type { SalaDaVistoria } from "@/components/inspection/inspection-logic"
import { contextoDoUsuario, semestreDaTela } from "@/lib/server/contexto"

/**
 * As salas ativas com a vistoria do semestre da tela (UC25), os blocos e os itens do formulário, para a
 * lista e o formulário impresso.
 */
export async function lerVistoriasDoSemestre(): Promise<{
  semestre: string
  salas: SalaDaVistoria[]
  blocos: { id: number; sigla: string; nome: string }[]
  itens: vistoria.ItemDoCatalogo[]
  /** As salas ativas como o cadastro as tem, com o andar e o tipo, para o formulário impresso. */
  ativas: cadastros.SalaDaLista[]
}> {
  const ctx = await contextoDoUsuario()
  const semestre = await semestreDaTela(ctx)
  const [andamento, salas, blocos, itens] = await Promise.all([
    andamentoDaVistoria(ctx, { semestreId: semestre.id }),
    listarSalas(ctx, {}),
    listarBlocos(ctx, undefined),
    listarItensVistoria(ctx, undefined),
  ])
  const situacao = new Map(andamento.salas.map((s) => [s.salaId, s.situacao]))
  return {
    semestre: semestre.codigo,
    salas: salas.itens
      .filter((s: cadastros.SalaDaLista) => situacao.has(s.id))
      .map((s: cadastros.SalaDaLista) => ({
        id: s.id,
        codigo: s.codigo,
        bloco: s.bloco,
        capacidade: s.capacidade,
        defeitos: s.defeitos,
        ultimaVistoria: s.ultimaVistoria,
        situacao: situacao.get(s.id)!,
      })),
    blocos: blocos.itens.map(({ id, sigla, nome }) => ({ id, sigla, nome })),
    itens: itens.itens,
    ativas: salas.itens.filter((s: cadastros.SalaDaLista) => situacao.has(s.id)),
  }
}

/** A sala pelo código da URL e o formulário da vistoria dela no semestre da tela (UC24); nulo se a sala não existe. */
export async function lerFormularioDaSala(
  codigo: string,
): Promise<{ sala: cadastros.SalaDaLista; semestre: string; formulario: vistoria.FormularioDaVistoria; podeAlterar: boolean } | null> {
  const ctx = await contextoDoUsuario()
  const [semestre, salas] = await Promise.all([semestreDaTela(ctx), listarSalas(ctx, {})])
  const sala = salas.itens.find((s: cadastros.SalaDaLista) => s.codigo === codigo.toUpperCase())
  if (!sala) return null
  return {
    sala,
    semestre: semestre.codigo,
    formulario: await formularioDaVistoria(ctx, { salaId: sala.id, semestreId: semestre.id }),
    podeAlterar: ctx.permissoes.vistoria === "consultar_e_alterar",
  }
}

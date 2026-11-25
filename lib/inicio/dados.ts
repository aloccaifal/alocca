import "server-only"

import { andamentoDaVistoria, aulasSemSala, listarTurmas, listarVersoesDoHorario, NaoEncontrado, SemPermissao } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"
import { cache } from "react"

import type { PainelDaInicio } from "@/components/home/home-data"
import { lerMapa } from "@/lib/mapa/dados"
import { contextoDoUsuario, lerSemestreDaTela } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"

/**
 * Uma parte da Início. Sem permissão para a área, a parte fica de fora (`null`) sem alarde: o papel da
 * pessoa é que não a inclui. Um erro inesperado vai para o log e a parte também fica de fora.
 */
async function parte<T>(ler: () => Promise<T>): Promise<T | null> {
  try {
    return await ler()
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    if (!(erro instanceof SemPermissao)) paraResultado(erro)
    return null
  }
}

const VAZIO: Omit<PainelDaInicio, "aviso"> = { turmas: null, horario: null, vistoria: null, encaixes: null, mapa: null }

/**
 * Os números da Início, do semestre da tela: as turmas, a última versão do horário, o andamento da
 * vistoria, as aulas de encaixe e o mapa em relação à última versão divulgada. As partes são lidas juntas.
 */
export const lerPainelDaInicio = cache(async (): Promise<PainelDaInicio> => {
  let semestre: Awaited<ReturnType<typeof lerSemestreDaTela>>
  try {
    semestre = await lerSemestreDaTela()
  } catch (erro) {
    unstable_rethrow(erro)
    // Sem semestre de trabalho não há o que contar: a Início diz onde criar um.
    if (erro instanceof NaoEncontrado || erro instanceof SemPermissao) return { aviso: erro.message, ...VAZIO }
    return { aviso: paraResultado(erro).motivo, ...VAZIO }
  }
  const ctx = await contextoDoUsuario()
  const semestreId = semestre.id

  const [turmas, horario, vistoria, encaixes, mapa] = await Promise.all([
    parte(async () => {
      const { itens } = await listarTurmas(ctx, { semestreId })
      return {
        total: itens.length,
        comSala: itens.filter((t) => t.salaReferencia).length,
        acimaDaCapacidade: itens.filter((t) => t.situacao === "acima_da_capacidade").length,
        sobraDeCadeiras: itens.filter((t) => t.situacao === "sobra_de_cadeiras").length,
      }
    }),
    parte(async () => {
      // A lista vem da mais nova para a mais antiga.
      const [ultima] = await listarVersoesDoHorario(ctx, { semestre: semestre.codigo })
      return { ultima: ultima ? { numero: ultima.versionNumber, em: ultima.em } : null }
    }),
    parte(async () => {
      const { grupos } = await andamentoDaVistoria(ctx, { semestreId })
      return { feitas: grupos.todas - grupos.pendente, total: grupos.todas }
    }),
    parte(async () => {
      // As aulas da turma sem sala esperam a sala de referência, não um encaixe: ficam na etapa das turmas.
      const { itens } = await aulasSemSala(ctx, { semestreId, incluirEncaixadas: true })
      const doEncaixe = itens.filter((a) => a.motivo !== "turma_sem_sala")
      return { comSala: doEncaixe.filter((a) => a.encaixadaNa).length, total: doEncaixe.length }
    }),
    parte(async () => {
      const m = await lerMapa()
      return {
        ultimaVersao: m.ultimaVersao
          ? { numero: m.ultimaVersao.numero, divulgadaEm: m.ultimaVersao.divulgadaEm, divulgadaPor: m.ultimaVersao.divulgadaPor.nome }
          : null,
        mudancas:
          m.mudancasDesdeADivulgacao?.map((x) => ({ sala: x.sala.codigo, turno: x.turno.nome, antes: x.antes, depois: x.depois })) ?? null,
      }
    }),
  ])

  return { aviso: null, turmas, horario, vistoria, encaixes, mapa }
})

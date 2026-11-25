import type { Etapa, KpiComValor, PainelDaInicio } from "./home-data"
import { kpis } from "./home-data"

export function saudacaoPorHora(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia"
  if (hora >= 12 && hora < 18) return "Boa tarde"
  return "Boa noite"
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? ""
}

export function progressoPct(atual: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  const pct = Math.round((atual / total) * 100)
  return Math.min(100, Math.max(0, pct))
}

export function pluralMudancas(quantidade: number): string {
  return quantidade === 1 ? "1 mudança" : `${quantidade} mudanças`
}

/** "2026-03-02T12:00:00Z" para "02/03/2026", como no Mapa de salas. */
function emDia(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-")
  return `${dia}/${mes}/${ano}`
}

/**
 * Os indicadores com os números do banco. `totalDePendencias` vem da leitura das pendências (a mesma da
 * lista); nulo enquanto ela não chega ou quando falha. Sem nada a resolver, o indicador fica `ok`.
 */
export function kpisDaInicio(painel: PainelDaInicio | undefined, totalDePendencias: number | null): KpiComValor[] {
  const turmas = painel?.turmas ?? null
  return kpis.map((kpi): KpiComValor => {
    switch (kpi.id) {
      case "salas-referencia": {
        if (!turmas) return { ...kpi, valor: null }
        const tudo = turmas.comSala === turmas.total
        return { ...kpi, valor: turmas.comSala, sufixo: `de ${turmas.total}`, tom: tudo ? "ok" : kpi.tom }
      }
      case "pendencias":
        return { ...kpi, valor: totalDePendencias, tom: totalDePendencias === 0 ? "ok" : kpi.tom }
      case "acima-capacidade":
        if (!turmas) return { ...kpi, valor: null }
        return { ...kpi, valor: turmas.acimaDaCapacidade, tom: turmas.acimaDaCapacidade ? kpi.tom : "ok" }
      case "sobra-cadeiras":
        return { ...kpi, valor: turmas?.sobraDeCadeiras ?? null }
    }
  })
}

/** O texto da etapa que não deu para ler: a pessoa não consulta aquela área, ou o banco falhou. */
export const SEM_LEITURA = "—"

/** As etapas da preparação do semestre, na ordem em que o DAA as faz. */
export function etapasDaInicio(painel: PainelDaInicio): Etapa[] {
  const { horario, vistoria, turmas, encaixes } = painel
  return [
    {
      rotulo: "Horário oficial importado",
      ...(horario === null
        ? { valor: SEM_LEITURA }
        : horario.ultima
          ? { valor: `versão ${horario.ultima.numero} · ${emDia(horario.ultima.em)}`, concluida: true }
          : { valor: "Nenhuma versão importada" }),
    },
    {
      rotulo: "Vistoria das salas",
      ...(vistoria === null
        ? { valor: SEM_LEITURA }
        : { valor: `${vistoria.feitas} de ${vistoria.total} salas vistoriadas`, atual: vistoria.feitas, total: vistoria.total }),
    },
    {
      rotulo: "Turmas com sala de referência",
      ...(turmas === null
        ? { valor: SEM_LEITURA }
        : turmas.total === 0
          ? { valor: "Nenhuma turma no semestre" }
          : { valor: `${turmas.comSala} de ${turmas.total}`, atual: turmas.comSala, total: turmas.total }),
    },
    {
      rotulo: "Aulas de encaixe",
      ...(encaixes === null
        ? { valor: SEM_LEITURA }
        : encaixes.total === 0
          ? { valor: "Nenhuma aula para encaixar", concluida: true }
          : { valor: `${encaixes.comSala} de ${encaixes.total} com sala`, atual: encaixes.comSala, total: encaixes.total }),
    },
  ]
}

/** A linha do card do mapa sob o título. */
export function quandoFoiDivulgado(mapa: NonNullable<PainelDaInicio["mapa"]>): string {
  const v = mapa.ultimaVersao
  return v ? `Versão ${v.numero} divulgada em ${emDia(v.divulgadaEm)} por ${v.divulgadaPor}` : "Nenhuma versão divulgada ainda."
}

/** O conteúdo da célula na mudança: `null` é a sala que não estava (ou saiu) do mapa. */
export const conteudoDaMudanca = (texto: string | null) => texto ?? "fora do mapa"

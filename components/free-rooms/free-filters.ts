/**
 * A busca de salas livres mora na URL: a página lê `searchParams` e pergunta ao serviço, e a tela só
 * reescreve a URL. Funções puras, para o servidor e o cliente.
 */
import { dataValida } from "@/components/shared/data-valida"

export type BuscaDeSalas = {
  /** A data buscada, "2026-04-15"; sem ela a página usa hoje. */
  data?: string
  /** O turno pelo id do banco; sem ele, o primeiro. */
  turnoId?: number
  /** As faixas pela ordem dentro do turno (1 é a 1ª aula); sem elas, as duas primeiras. */
  faixas: number[]
  participantes?: number
  blocoId?: number
  itens: string[]
  /** A busca foi pedida (botão Buscar): só então a página consulta o serviço. */
  enviada?: boolean
}

type Busca = Record<string, string | string[] | undefined>

const primeiro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor)

function positivo(valor: string | string[] | undefined): number | undefined {
  const texto = primeiro(valor)
  if (!texto || !/^\d+$/.test(texto)) return undefined
  const n = Number(texto)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}


/** A busca da URL; o que não vale é ignorado, em vez de recusar a página. */
export function buscaDaUrl(busca: Busca): BuscaDeSalas {
  const data = primeiro(busca.data)
  const itensBrutos = busca.item === undefined ? [] : Array.isArray(busca.item) ? busca.item : [busca.item]
  const faixas = [
    ...new Set(
      (primeiro(busca.faixas) ?? "")
        .split(",")
        .map((f) => f.trim())
        .filter((f) => /^\d+$/.test(f))
        .map(Number)
        .filter((n) => n > 0 && n < 100),
    ),
  ].sort((a, b) => a - b)
  const turnoId = positivo(busca.turno)
  const participantes = positivo(busca.participantes)
  const blocoId = positivo(busca.bloco)
  return {
    ...(dataValida(data) ? { data } : {}),
    ...(turnoId === undefined ? {} : { turnoId }),
    faixas,
    ...(participantes === undefined ? {} : { participantes }),
    ...(blocoId === undefined ? {} : { blocoId }),
    itens: [...new Set(itensBrutos.map((i) => i.trim()).filter(Boolean))],
    ...(primeiro(busca.buscar) === "1" ? { enviada: true } : {}),
  }
}

/** A busca da URL para a busca, sem o `?`; vazia quando nada foi escolhido. */
export function urlDaBusca(busca: BuscaDeSalas): string {
  const url = new URLSearchParams()
  if (busca.data) url.set("data", busca.data)
  if (busca.turnoId !== undefined) url.set("turno", String(busca.turnoId))
  if (busca.faixas.length) url.set("faixas", busca.faixas.join(","))
  if (busca.participantes !== undefined) url.set("participantes", String(busca.participantes))
  if (busca.blocoId !== undefined) url.set("bloco", String(busca.blocoId))
  for (const item of busca.itens) url.append("item", item)
  if (busca.enviada) url.set("buscar", "1")
  return url.toString()
}

/** O link para reservar a sala achada: a tela de reservas abre a nova reserva já preenchida. */
export function linkDeReserva({ sala, data, turno, faixas }: { sala: string; data: string; turno: string; faixas: number[] }): string {
  return `/salas/reservas?${new URLSearchParams({ nova: "1", sala, data, turno, faixas: faixas.join(",") }).toString()}`
}

/**
 * O formulário de reserva, em funções puras: o que a tela monta a partir dos campos e do que o serviço
 * respondeu na prévia. As regras (RN31, RN39) são do serviço; aqui só se monta o pedido.
 */
import type { disponibilidade } from "@aloca/contracts"

export type ModoDeDatas = "uma_data" | "toda_semana" | "datas_avulsas"

export const ROTULO_DO_MODO: Record<ModoDeDatas, string> = {
  uma_data: "Uma data",
  toda_semana: "Toda semana",
  datas_avulsas: "Datas avulsas",
}

/** O que fazer numa data em que a sala já tem uso: tirar da reserva ou usar outra sala só nela (RF078). */
export type DecisaoDaData = "retirar" | number

export type CamposDaData = { modo: ModoDeDatas; data: string; ate: string; avulsas: string[] }

/** As datas pedidas no formato do serviço, ou `null` enquanto o formulário não está completo. */
export function quandoDoFormulario({ modo, data, ate, avulsas }: CamposDaData): disponibilidade.QuandoDaReserva | null {
  if (modo === "uma_data") return data ? { repeticao: "uma_data", data } : null
  if (modo === "toda_semana") return data && ate && ate >= data ? { repeticao: "toda_semana", de: data, ate } : null
  const datas = [...new Set([data, ...avulsas].filter(Boolean))]
  return datas.length >= 2 ? { repeticao: "datas_avulsas", datas } : null
}

/** Os ids das faixas marcadas, pela ordem dentro do turno. */
export function faixaIdsDe(turno: { faixas: { id: number; ordem: number }[] } | undefined, ordens: number[]): number[] {
  return turno ? turno.faixas.filter((f) => ordens.includes(f.ordem)).map((f) => f.id) : []
}

/** As decisões que valem: só as das datas com uso na prévia atual, e retirar por padrão. */
export function decisoesDaPrevia(previa: disponibilidade.PreviaDaReserva | null, escolhidas: Record<string, DecisaoDaData>): Record<string, DecisaoDaData> {
  const saida: Record<string, DecisaoDaData> = {}
  for (const d of previa?.datas ?? []) {
    if (d.livre) continue
    const escolha = escolhidas[d.data]
    saida[d.data] = escolha !== undefined && (escolha === "retirar" || d.outrasSalas.some((s) => s.id === escolha)) ? escolha : "retirar"
  }
  return saida
}

/** `retirar` e `outraSala` do pedido de registro, a partir das decisões. */
export function retiradasEOutrasSalas(decisoes: Record<string, DecisaoDaData>): { retirar: string[]; outraSala: { data: string; salaId: number }[] } {
  const retirar: string[] = []
  const outraSala: { data: string; salaId: number }[] = []
  for (const [data, decisao] of Object.entries(decisoes)) {
    if (decisao === "retirar") retirar.push(data)
    else outraSala.push({ data, salaId: decisao })
  }
  return { retirar: retirar.sort((a, b) => a.localeCompare(b)), outraSala: outraSala.sort((a, b) => a.data.localeCompare(b.data)) }
}

/** Dá para gravar: há data na sala (ou em outra, escolhida) e, se pede, a capacidade foi confirmada (RN39). */
export function podeGravar({
  previa,
  decisoes,
  confirmouCapacidade,
  apenasLivres,
}: {
  previa: disponibilidade.PreviaDaReserva | null
  decisoes: Record<string, DecisaoDaData>
  confirmouCapacidade: boolean
  /** Na alteração não há como tirar nem mudar de sala só uma data: todas precisam estar livres. */
  apenasLivres: boolean
}): boolean {
  if (!previa) return false
  const comUso = previa.datas.filter((d) => !d.livre)
  if (apenasLivres && comUso.length) return false
  const ficam = previa.datas.filter((d) => d.livre || decisoes[d.data] !== "retirar").length
  if (ficam === 0) return false
  return !(previa.precisaConfirmar || salasMenoresQueOsParticipantes(previa, decisoes).length) || confirmouCapacidade
}

/**
 * As outras salas escolhidas para uma data que têm menos cadeiras que os participantes: o registro confere
 * a capacidade de toda sala da reserva, e a prévia só confere a reservada (RN39).
 */
export function salasMenoresQueOsParticipantes(previa: disponibilidade.PreviaDaReserva, decisoes: Record<string, DecisaoDaData>): { codigo: string; capacidade: number }[] {
  const participantes = previa.capacidade.participantes
  if (participantes === null) return []
  const achadas = new Map<string, { codigo: string; capacidade: number }>()
  for (const d of previa.datas) {
    const escolha = decisoes[d.data]
    if (d.livre || escolha === undefined || escolha === "retirar") continue
    const sala = d.outrasSalas.find((s) => s.id === escolha)
    if (sala && sala.capacidade !== null && sala.capacidade < participantes) achadas.set(sala.codigo, { codigo: sala.codigo, capacidade: sala.capacidade })
  }
  return [...achadas.values()]
}

/** "1ª e 2ª aulas da manhã (07:00 às 08:40)" a partir das faixas que o serviço devolveu. */
export function rotuloDasFaixasResumidas(faixas: disponibilidade.FaixaResumida[]): string {
  if (!faixas.length) return "—"
  const ordenadas = [...faixas].sort((a, b) => a.inicio.localeCompare(b.inicio))
  const nomes = ordenadas.map((f) => `${f.ordem}ª`)
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0]
  return `${lista} ${nomes.length > 1 ? "aulas" : "aula"} da ${ordenadas[0].turno.toLowerCase()} (${ordenadas[0].inicio} às ${ordenadas.at(-1)!.fim})`
}

import type { cadastros } from "@aloca/contracts"

import type { Sala } from "../allocation/rooms-data"

/** O mesmo rótulo de andar que a tela já usa: "Térreo" ou "2º andar". */
function rotuloDoAndar(andar: number): string {
  return andar === 0 ? "Térreo" : `${andar}º andar`
}

/** A sala do banco no formato que a tela de cadastro usa. Itens e medição vêm do detalhe, não da lista. */
export function salaDaTela(s: cadastros.SalaDaLista): Sala & { id: number } {
  return {
    id: s.id,
    codigo: s.codigo,
    bloco: s.bloco.sigla,
    andar: rotuloDoAndar(s.andar),
    tipo: s.tipo === "laboratorio" ? "Laboratório" : "Sala convencional",
    cadeiras: s.capacidade,
    situacao: s.situacao === "desativada" ? "Desativada" : "Ativa",
    // A lista só traz os defeitos da última vistoria: entram como itens com defeito. Os itens que
    // funcionam não vêm aqui (ver `Itens registrados` no detalhe).
    itens: Object.fromEntries(s.defeitos.map((item) => [item, false])),
    vistoria: s.ultimaVistoria,
    indisponivel: s.indisponibilidade
      ? { de: s.indisponibilidade.de, ate: s.indisponibilidade.ate, motivo: s.indisponibilidade.motivo }
      : null,
    lab: s.nomeNoHorario,
    medicao: {},
    observacoes: "",
  }
}

/** Sigla do bloco para o nome dele. */
export function blocosDaTela(blocos: cadastros.BlocoDaLista[]): Record<string, string> {
  return Object.fromEntries(blocos.map((b) => [b.sigla, b.nome]))
}

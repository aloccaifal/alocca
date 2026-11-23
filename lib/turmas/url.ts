// Funções puras: servem tanto para servidor quanto para componentes de cliente.

type TurmaUrl = { id: number; nome: string }

export type ResultadoRota = { tipo: "ok" } | { tipo: "redirect"; para: string } | { tipo: "404" }

export function slugDaTurma(nome: string): string {
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function hrefDaTurma(t: TurmaUrl, sub?: "alocar"): string {
  const base = `/alocacao/turmas/${t.id}-${slugDaTurma(t.nome)}`
  return sub ? `${base}/${sub}` : base
}

// O id do banco decide; o slug existe só para leitura.
export function idDaRota(param: string): number | null {
  const prefixo = param.split("-")[0]
  if (!/^\d+$/.test(prefixo)) return null
  const id = Number(prefixo)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function resolverRota(param: string, turma: TurmaUrl | null): ResultadoRota {
  if (!turma) return { tipo: "404" }
  const canonico = hrefDaTurma(turma)
  if (param === canonico.slice(canonico.lastIndexOf("/") + 1)) return { tipo: "ok" }
  return { tipo: "redirect", para: canonico }
}

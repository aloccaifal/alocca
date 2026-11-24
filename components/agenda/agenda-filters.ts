/**
 * A agenda mora na URL: a página lê `searchParams`, pergunta ao serviço e a tela só reescreve a URL.
 * Funções puras, para o servidor e o cliente.
 */
import { dataValida } from "@/components/shared/data-valida";

export type ModoDaAgenda = "dia" | "semana";

export type FiltrosDaAgenda = {
  modo: ModoDaAgenda;
  /** Sem data, a página usa hoje. */
  data?: string;
  /** O turno da visão do dia; sem ele, o primeiro. */
  turnoId?: number;
  blocoId?: number;
  turmaId?: number;
  /** A sala da visão da semana; sem ela, a primeira. */
  salaId?: number;
};

type Busca = Record<string, string | string[] | undefined>;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function positivo(v: string | string[] | undefined): number | undefined {
  const t = primeiro(v);
  if (!t || !/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

export function filtrosDaUrl(busca: Busca): FiltrosDaAgenda {
  const data = primeiro(busca.data);
  const turnoId = positivo(busca.turno);
  const blocoId = positivo(busca.bloco);
  const turmaId = positivo(busca.turma);
  const salaId = positivo(busca.sala);
  return {
    modo: primeiro(busca.modo) === "semana" ? "semana" : "dia",
    ...(dataValida(data) ? { data } : {}),
    ...(turnoId === undefined ? {} : { turnoId }),
    ...(blocoId === undefined ? {} : { blocoId }),
    ...(turmaId === undefined ? {} : { turmaId }),
    ...(salaId === undefined ? {} : { salaId }),
  };
}

/** Os filtros para a URL, sem o `?`: só o que foge do padrão. */
export function urlDosFiltros(f: FiltrosDaAgenda): string {
  const url = new URLSearchParams();
  if (f.modo === "semana") url.set("modo", "semana");
  if (f.data) url.set("data", f.data);
  if (f.turnoId !== undefined) url.set("turno", String(f.turnoId));
  if (f.blocoId !== undefined) url.set("bloco", String(f.blocoId));
  if (f.turmaId !== undefined) url.set("turma", String(f.turmaId));
  if (f.salaId !== undefined) url.set("sala", String(f.salaId));
  return url.toString();
}

/** Segunda-feira da semana da data, sem passar por fuso. */
export function segundaDaSemana(data: string): string {
  const d = new Date(`${data}T00:00:00Z`);
  const dia = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - (dia - 1));
  return d.toISOString().slice(0, 10);
}

export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Segunda a sexta da semana da data. */
export function diasDaSemana(data: string): string[] {
  const segunda = segundaDaSemana(data);
  return [0, 1, 2, 3, 4].map((i) => somarDias(segunda, i));
}

/** O dia útil anterior ou seguinte (sábado e domingo ficam de fora); `passo` em dias, de 1 ou 7. */
export function diaUtilVizinho(data: string, passo: number): string {
  let d = somarDias(data, passo);
  if (Math.abs(passo) === 1) {
    while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = somarDias(d, passo);
  }
  return d;
}

/**
 * Faixas de horário padrão da instituição (Manhã, Tarde e Noite), gravadas pela
 * semente de referência. Cada semestre novo copia o padrão.
 *
 * Só inclui as faixas que faltam: a que já existe fica como está, porque a
 * tela de faixas pode ter mudado o horário dela.
 */
import { faixaPadrao } from "../schema"
import type { Transacao } from "../types"

type Faixas = readonly (readonly [inicio: string, fim: string])[]

/** As faixas de cada turno, pelo id do turno (1 Manhã, 2 Tarde, 3 Noite), na ordem das aulas. */
export const FAIXAS_PADRAO: Readonly<Record<1 | 2 | 3, Faixas>> = {
  1: [
    ["07:00", "07:50"],
    ["07:50", "08:40"],
    ["08:40", "09:30"],
    ["09:50", "10:40"],
    ["10:40", "11:30"],
    ["11:30", "12:20"],
  ],
  2: [
    ["13:00", "13:50"],
    ["13:50", "14:40"],
    ["14:40", "15:30"],
    ["15:50", "16:40"],
    ["16:40", "17:30"],
    ["17:30", "18:20"],
  ],
  3: [
    ["18:50", "19:40"],
    ["19:40", "20:30"],
    ["20:40", "21:30"],
    ["21:30", "22:20"],
  ],
}

/** Inclui as faixas padrão que faltam. Roda numa transação com autor (`comAutor`). Devolve quantas incluiu. */
export async function gravarFaixasPadrao(tx: Transacao): Promise<number> {
  const linhas = Object.entries(FAIXAS_PADRAO).flatMap(([turnoId, faixas]) =>
    faixas.map(([inicio, fim], i) => ({ turnoId: Number(turnoId), ordem: i + 1, inicio, fim })),
  )
  const incluidas = await tx.insert(faixaPadrao).values(linhas).onConflictDoNothing().returning({ id: faixaPadrao.id })
  return incluidas.length
}

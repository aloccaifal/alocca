import { banco } from "@aloca/database"
import type { horario } from "@aloca/contracts"
import { criarContexto, importarHorarioOficial, lerHorarioOficial, listarVersoesDoHorario } from "@aloca/services"

/**
 * O horário oficial no serviço, para a rota `api/horario-oficial/versao`. As telas não importam o
 * banco (eslint, arquitetura A2): a rota chama estas funções, que montam o contexto de quem pediu.
 */
export async function saveImport(userId: number, payload: horario.ImportacaoDoHorario) {
  return importarHorarioOficial(await criarContexto(banco(), userId), payload)
}

export async function latestSchedule(semester: string, userId: number) {
  const ctx = await criarContexto(banco(), userId)
  const [schedule, versions] = await Promise.all([
    lerHorarioOficial(ctx, { semestre: semester }),
    listarVersoesDoHorario(ctx, { semestre: semester }),
  ])
  return { schedule, versions }
}

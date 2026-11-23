import { banco } from "@aloca/database"
import { lerHorarioOficial, listarVersoesDoHorario, registrarImportacaoOficial } from "@aloca/database/horario"

/**
 * O horário oficial no banco, para a rota `api/horario-oficial/versao`. As telas não importam o
 * banco (eslint, arquitetura A2); até existir o serviço do horário em `@aloca/services`, o acesso
 * fica aqui em `lib/`, ao lado da sessão.
 */
export function gravarImportacao(
  usuarioId: number,
  payload: Parameters<typeof registrarImportacaoOficial>[2],
) {
  return registrarImportacaoOficial(banco(), usuarioId, payload)
}

export async function horarioMaisRecente(semestre: Parameters<typeof lerHorarioOficial>[1]) {
  const [horario, versoes] = await Promise.all([
    lerHorarioOficial(banco(), semestre),
    listarVersoesDoHorario(banco(), semestre),
  ])
  return { horario, versoes }
}

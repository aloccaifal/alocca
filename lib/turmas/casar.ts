import { chaveDoNome, codigoDaTurma } from "./nome"

export type TurmaParaCasar = { id: number; nome: string };

export const MOTIVO_NAO_ENCONTRADA = "Turma não encontrada no semestre.";
export const MOTIVO_AMBIGUA = "Turma ambígua: informe o turno (ex.: 211C Manhã).";

export type LinhaCasada<L> = L &
  ({ turmaId: number; motivo?: undefined } | { turmaId?: undefined; motivo: string });

/**
 * Acha a turma do semestre de cada linha pelo texto, sem diferenciar caixa nem acento. Aceita
 * o nome com o turno ("211C Manhã") ou só o código ("211C"); o código que existe em mais de
 * um turno é ambíguo e a linha é recusada.
 */
export function casarTurmas<L extends { turma: string }>(linhas: L[], turmas: TurmaParaCasar[]): LinhaCasada<L>[] {
  const porNome = new Map<string, number[]>();
  const porCodigo = new Map<string, number[]>();
  for (const t of turmas) {
    for (const [mapa, chave] of [
      [porNome, chaveDoNome(t.nome)],
      [porCodigo, chaveDoNome(codigoDaTurma(t.nome))],
    ] as const) {
      mapa.set(chave, [...(mapa.get(chave) ?? []), t.id]);
    }
  }

  return linhas.map((linha) => {
    const chave = chaveDoNome(linha.turma);
    const achadas = porNome.get(chave)?.length === 1 ? porNome.get(chave)! : (porCodigo.get(chave) ?? []);
    // O casamento é daqui: o turmaId e o motivo que a linha traz não valem (a Server Action
    // recebe a linha do navegador, e um turmaId de fora gravaria a estimativa em outra turma).
    const resto = { ...linha } as L & { turmaId?: number; motivo?: string };
    delete resto.turmaId;
    delete resto.motivo;
    if (achadas.length === 1) return { ...resto, turmaId: achadas[0], motivo: undefined };
    return { ...resto, turmaId: undefined, motivo: achadas.length > 1 ? MOTIVO_AMBIGUA : MOTIVO_NAO_ENCONTRADA };
  });
}

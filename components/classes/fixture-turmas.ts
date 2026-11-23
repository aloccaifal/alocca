import type { alocacao, cadastros } from "@aloca/contracts"

const turnos = { Manhã: 1, Tarde: 2, Noite: 3 } as const

/** Uma turma da lista como o serviço a devolve; o teste muda só o que importa. */
export function turmaDaLista(
  parcial: Partial<alocacao.TurmaDaLista> & { id: number; nome: string },
): alocacao.TurmaDaLista {
  return {
    curso: { id: 1, sigla: "DS", nome: "Desenvolvimento de Sistemas" },
    turno: { id: turnos.Manhã, nome: "Manhã" },
    origemCadastro: "horario_oficial",
    deIngresso: false,
    reoferta: false,
    estimativaAlunos: null,
    quantidadeConsiderada: null,
    salaReferencia: null,
    situacao: "sem_sala",
    aulasSemSala: 0,
    ...parcial,
  }
}

export function turnoDe(nome: keyof typeof turnos) {
  return { id: turnos[nome], nome }
}

/** Dez turmas e mais algumas: o bastante para paginar, filtrar e ordenar. */
export function turmasDeExemplo(): alocacao.TurmaDaLista[] {
  const sala = (codigo: string, capacidade: number) => ({ id: 100 + capacidade, codigo, capacidade })
  const quimica = { id: 2, sigla: "QUI", nome: "Química" }
  const lista = [
    turmaDaLista({ id: 1, nome: "911C Manhã", deIngresso: true, quantidadeConsiderada: 40, aulasSemSala: 3 }),
    turmaDaLista({
      id: 2,
      nome: "211C Manhã",
      quantidadeConsiderada: 30,
      salaReferencia: sala("BPRI-1-04", 35),
      situacao: "alocada",
    }),
    turmaDaLista({
      id: 3,
      nome: "721C Tarde",
      curso: quimica,
      turno: turnoDe("Tarde"),
      quantidadeConsiderada: 22,
      salaReferencia: sala("BPRI-1-05", 25),
      situacao: "alocada",
    }),
    turmaDaLista({
      id: 4,
      nome: "1º P de Gestão de Turismo Noite",
      curso: { id: 3, sigla: "GT", nome: "Gestão de Turismo" },
      turno: turnoDe("Noite"),
      deIngresso: true,
      situacao: "sem_sala",
    }),
    turmaDaLista({
      id: 5,
      nome: "411C Manhã",
      quantidadeConsiderada: 45,
      salaReferencia: sala("BPRI-1-06", 40),
      situacao: "acima_da_capacidade",
    }),
  ]
  for (let i = 0; i < 8; i++) {
    lista.push(
      turmaDaLista({
        id: 10 + i,
        nome: `5${i}1C Tarde`,
        curso: quimica,
        turno: turnoDe("Tarde"),
        quantidadeConsiderada: 20 + i,
        salaReferencia: sala(`BSEG-0-0${i}`, 30),
        situacao: "alocada",
      }),
    )
  }
  return lista
}

/** Seis faixas da manhã, como o turno as devolve. */
export const faixasDaManha: cadastros.FaixaDoTurno[] = [
  { id: 41, ordem: 1, inicio: "07:00", fim: "07:50" },
  { id: 42, ordem: 2, inicio: "07:50", fim: "08:40" },
  { id: 43, ordem: 3, inicio: "08:40", fim: "09:30" },
  { id: 44, ordem: 4, inicio: "09:50", fim: "10:40" },
  { id: 45, ordem: 5, inicio: "10:40", fim: "11:30" },
  { id: 46, ordem: 6, inicio: "11:30", fim: "12:20" },
]

/** Seis faixas da tarde. */
export const faixasDaTarde: cadastros.FaixaDoTurno[] = [
  { id: 51, ordem: 1, inicio: "13:00", fim: "13:50" },
  { id: 52, ordem: 2, inicio: "13:50", fim: "14:40" },
  { id: 53, ordem: 3, inicio: "14:40", fim: "15:30" },
  { id: 54, ordem: 4, inicio: "15:50", fim: "16:40" },
  { id: 55, ordem: 5, inicio: "16:40", fim: "17:30" },
  { id: 56, ordem: 6, inicio: "17:30", fim: "18:20" },
]

/** Os turnos do semestre com as faixas, como a página os lê. */
export const turnosComFaixas: cadastros.TurnoComFaixas[] = [
  { id: 1, nome: "Manhã", faixas: faixasDaManha },
  { id: 2, nome: "Tarde", faixas: faixasDaTarde },
]

/** Uma aula da turma nas faixas da manhã de `ordens`; na sala de referência, salvo `extra`. */
export function aulaDaTurma(
  id: number,
  diaSemana: number,
  ordens: number[],
  extra: Partial<alocacao.AulaDaTurma> = {},
): alocacao.AulaDaTurma {
  return {
    id,
    diaSemana,
    faixas: ordens.map((ordem) => {
      const faixa = faixasDaManha[ordem - 1]
      return { id: faixa.id, ordem, turno: "Manhã", inicio: faixa.inicio, fim: faixa.fim }
    }),
    laboratorioNoHorario: null,
    foraDaSala: null,
    sala: { id: 1, codigo: "BPRI-1-24", origem: "sala_referencia" },
    vigenteDesde: "2026-02-01",
    vigenteAte: null,
    ...extra,
  }
}

/**
 * A 211C da manhã como o serviço a detalha: Biologia na sala da turma, Programação no
 * laboratório, Educação Física fora da sala e Física sem sala. O teste muda só o que importa.
 */
export function turmaDetalhada(parcial: Partial<alocacao.TurmaDetalhada> = {}): alocacao.TurmaDetalhada {
  return {
    id: 12,
    nome: "211C Manhã",
    curso: { id: 1, sigla: "DS", nome: "Desenvolvimento de Sistemas" },
    turno: turnoDe("Manhã"),
    origemCadastro: "horario_oficial",
    deIngresso: false,
    reoferta: false,
    estimativaAlunos: 35,
    quantidadeConsiderada: 35,
    salaReferencia: { id: 1, codigo: "BPRI-1-24", capacidade: 40 },
    situacao: "alocada",
    aulasSemSala: 1,
    semestre: { id: 1, codigo: "2026.1" },
    vagasOfertadas: null,
    turmaOrigem: null,
    aprovadosTurmaOrigem: null,
    repetentesNoAno: null,
    estimativaAlteradaEm: null,
    disciplinas: [
      { id: 10, disciplina: { id: 1, nome: "Biologia" }, docentes: ["Ana Lima"], quantidadeAlunos: null, aulas: [aulaDaTurma(100, 1, [1, 2])] },
      {
        id: 11,
        disciplina: { id: 2, nome: "Programação Web" },
        docentes: ["Caio Reis"],
        quantidadeAlunos: null,
        aulas: [aulaDaTurma(101, 2, [1, 2], { foraDaSala: "laboratorio", sala: { id: 2, codigo: "LAB-INF-1", origem: "horario_oficial" } })],
      },
      {
        id: 12,
        disciplina: { id: 3, nome: "Educação Física" },
        docentes: [],
        quantidadeAlunos: null,
        aulas: [aulaDaTurma(102, 3, [5, 6], { foraDaSala: "disciplina_fora_da_sala", sala: null })],
      },
      { id: 13, disciplina: { id: 4, nome: "Física" }, docentes: ["Davi Souza"], quantidadeAlunos: null, aulas: [aulaDaTurma(103, 4, [2], { sala: null })] },
    ],
    ...parcial,
  }
}

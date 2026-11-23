import type { alocacao } from "@aloca/contracts"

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

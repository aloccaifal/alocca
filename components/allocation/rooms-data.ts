export type SituacaoSala = "Ativa" | "Desativada"
export type TipoSala = "Sala convencional" | "Laboratório"

export type Sala = {
  codigo: string

  bloco: string
  andar: string
  tipo: TipoSala

  cadeiras: number | null
  situacao: SituacaoSala

  itens: Record<string, boolean>

  vistoria: string | null

  indisponivel: { de: string; ate: string; motivo: string } | null

  lab: string | null

  medicao: Record<string, MedicaoItem>

  observacoes: string
}

export type MedicaoItem = {
  total: number
  problema: number
  naoVerificado: number
  observacao: string
}

export const blocos: Record<string, string> = {
  BPRI: "Bloco Principal",
  BINF: "Bloco de Informática",
  BQUI: "Bloco de Química",
  BEDI: "Bloco de Edificações",
  BELE: "Bloco de Eletrotécnica",
}

export const itensVistoria = [
  "Projetor",
  "Ar-condicionado",
  "Quadro branco",
  "Tomadas",
  "Ventilador",
  "Computador do docente",
]

type SalaNova = {
  tipo?: TipoSala
  situacao?: SituacaoSala
  itens?: Record<string, boolean>
  vistoria?: string | null
  indisponivel?: { de: string; ate: string; motivo: string } | null
  lab?: string | null
}

function sala(codigo: string, cadeiras: number | null, extra: SalaNova): Sala {
  const [bloco, andar] = codigo.split("-")
  return {
    codigo,
    bloco,
    andar: andar === "T" ? "Térreo" : `${andar}º andar`,
    tipo: extra.tipo ?? "Sala convencional",
    cadeiras,
    situacao: extra.situacao ?? "Ativa",
    itens: extra.itens ?? DEFAULT_ITENS,
    vistoria: extra.vistoria === undefined ? "02/03/2026" : extra.vistoria,
    indisponivel: extra.indisponivel ?? null,
    lab: extra.lab ?? null,

    medicao: Object.fromEntries(
      Object.entries(extra.itens ?? DEFAULT_ITENS).map(([nome, funciona]) => [
        nome,
        {
          total: QUANTIDADE_PADRAO_DO_ITEM[nome] ?? 1,
          problema: funciona ? 0 : (QUANTIDADE_PADRAO_DO_ITEM[nome] ?? 1),
          naoVerificado: 0,
          observacao: "",
        },
      ]),
    ),
    observacoes: "",
  }
}

const QUANTIDADE_PADRAO_DO_ITEM: Record<string, number> = {
  Projetor: 1,
  "Ar-condicionado": 2,
  "Quadro branco": 1,
  Tomadas: 6,
}

const DEFAULT_ITENS: Record<string, boolean> = {
  Projetor: true,
  "Ar-condicionado": true,
  "Quadro branco": true,
  Tomadas: true,
}

const comDefeito = (nome: string) => ({ [nome]: false })

export const salas: Sala[] = [
  sala("BPRI-1-03", 40, { vistoria: null }),
  sala("BPRI-1-04", 40, {}),
  sala("BPRI-1-07", 30, { itens: { Projetor: true, "Ar-condicionado": false, "Quadro branco": true, Tomadas: true } }),
  sala("BPRI-1-11", 40, {}),
  sala("BPRI-1-17", 40, {}),
  sala("BPRI-1-21", 30, { vistoria: "03/03/2026" }),
  sala("BPRI-1-24", 40, {}),
  sala("BPRI-2-05", 45, {}),
  sala("BPRI-2-11", 40, {}),
  sala("BPRI-2-17", 40, { vistoria: null }),
  sala("BPRI-2-20", 42, {}),
  sala("BPRI-T-01", 35, { situacao: "Desativada" }),
  sala("BPRI-T-05", 50, {}),
  sala("BINF-T-02", 40, {}),
  sala("BINF-1-02", 40, { tipo: "Laboratório", lab: "LAB. 1-02 (40)" }),
  sala("BINF-1-03", 30, { tipo: "Laboratório", lab: "LAB 1-03 (30)" }),
  sala("BINF-1-04", 30, { tipo: "Laboratório", lab: "LAB. 1-04 (30)" }),
  sala("BINF-1-05", 40, {}),
  sala("BINF-1-07", 30, {}),
  sala("BQUI-1-08", null, { vistoria: null }),
  sala("BQUI-1-13", 42, {}),
  sala("BQUI-2-04", 36, {}),
  sala("BEDI-T-06", 36, {}),
  sala("BEDI-1-02", 40, { itens: { ...comDefeito("Projetor"), "Ar-condicionado": true, "Quadro branco": true, Tomadas: true } }),
  sala("BELE-1-02", 40, { indisponivel: { de: "2026-04-06", ate: "2026-04-17", motivo: "Pintura" } }),
  sala("BELE-T-04", 40, {}),
]

export const salasPorCodigo = new Map(salas.map((s) => [s.codigo, s]))

export const usosFixos: { sala: string; turno: string; atividade: string }[] = [
  { sala: "BPRI-1-21", turno: "Manhã", atividade: "Sala de projetos e monitoria" },
  { sala: "BPRI-1-21", turno: "Tarde", atividade: "Sala de projetos e monitoria" },
  { sala: "BPRI-T-05", turno: "Noite", atividade: "Ensaios do coral do campus" },
  { sala: "BINF-1-07", turno: "Tarde", atividade: "Projeto de extensão em robótica" },
  { sala: "BPRI-T-05", turno: "Manhã", atividade: "Núcleo de Estudos Afro-Brasileiros e Indígenas" },
  { sala: "BELE-T-04", turno: "Noite", atividade: "Curso de extensão em instalações elétricas" },
  { sala: "BEDI-1-02", turno: "Noite", atividade: "Pré-vestibular comunitário" },
]

export const destinacoes: { sala: string; turno: string; curso: string }[] = [
  { sala: "BINF-T-02", turno: "Noite", curso: "Sistemas para Internet" },
  { sala: "BINF-1-05", turno: "Noite", curso: "Sistemas para Internet" },
  { sala: "BPRI-1-03", turno: "Noite", curso: "Letras" },
  { sala: "BQUI-1-13", turno: "Tarde", curso: "Química" },
  { sala: "BEDI-T-06", turno: "Tarde", curso: "Edificações" },
  { sala: "BPRI-2-20", turno: "Noite", curso: "Matemática" },
  { sala: "BELE-1-02", turno: "Manhã", curso: "Eletrotécnica" },
]

export const explicacoesAlocacao = {
  sugestao:
    "Sugestões são salas ativas, convencionais, livres nas faixas da turma e sem uso fixo, destinação a outro curso ou indisponibilidade no turno.",
  usoFixo:
    "Uso fixo é a atividade que ocupa a sala no turno, toda semana, fora das aulas — projeto de extensão, coral, monitoria.",
  destinacao:
    "Destinação é a sala prometida a um curso para seus laboratórios e práticas. Outra turma pode usar a sala, mas ela não sai como sugestão.",
  quantidade:
    "Quantidade de alunos usada para conferir se a sala comporta a turma: a estimativa da turma, ou a maior quantidade entre as disciplinas, quando registrada.",
  acima:
    "A quantidade de alunos considerada é maior que a capacidade da sala. A escolha é permitida, mas só é gravada com confirmação — e a turma vira pendência.",
  sobra:
    "A quantidade de alunos considerada fica abaixo do limite da sobra de cadeiras, um percentual da capacidade da sala que muda em Turmas: sobram cadeiras que fariam falta a turmas maiores. Não impede a alocação, só sinaliza.",
  nenhumUso: "Não há reservas, exceções nem encaixes registrados nas duas salas a partir dessa data.",
  ordenacao: [
    "Livre em todas as faixas de horário da turma",
    "No bloco de referência do curso",
    "Com cadeiras para a quantidade de alunos considerada",
  ],
}

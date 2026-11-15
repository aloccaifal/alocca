import { porCurso } from "../classes/detail-data"
import { itensVistoria } from "../allocation/rooms-data"

export type NivelCurso = "Técnico integrado" | "Subsequente" | "PROEJA" | "Superior"

export type Curso = {
  sigla: string
  nome: string
  nivel: NivelCurso

  bloco: string | null

  inativo: boolean
}

export type ItemVistoria = {
  nome: string

  ativo: boolean
}

const NIVEL_DO_CURSO: Record<string, NivelCurso> = {
  "Desenvolvimento de Sistemas": "Técnico integrado",
  Edificações: "Técnico integrado",
  Eletrotécnica: "Técnico integrado",
  Química: "Técnico integrado",
  "Engenharia Civil": "Superior",
  "Gestão de Turismo": "Superior",
  Letras: "Superior",
}

const SIGLA_DO_CURSO: Record<string, string> = {
  "Desenvolvimento de Sistemas": "DS",
  Edificações: "EDI",
  Eletrotécnica: "ELE",
  Química: "QUI",
  "Engenharia Civil": "ECV",
  "Gestão de Turismo": "TUR",
  Letras: "LET",
}

export const cursosCadastro: Curso[] = Object.keys(SIGLA_DO_CURSO).map((nome) => ({
  sigla: SIGLA_DO_CURSO[nome],
  nome,
  nivel: NIVEL_DO_CURSO[nome],
  bloco: porCurso[nome]?.blocoCodigo ?? null,
  inativo: false,
}))

export const catalogoInicial: ItemVistoria[] = itensVistoria.map((nome) => ({
  nome,
  ativo: true,
}))

export const disciplinasForaIniciais = ["Educação Física", "Arte", "Estudo das Artes"]

export const explicacoesCadastro = {
  cursos:
    "O bloco de referência pesa na ordem das sugestões de sala: a sala do bloco do curso vem antes das outras.",
  salas:
    "O código não muda: ele identifica a sala no mapa, nas grades e nas planilhas. O que se altera aqui é tipo e nome no horário oficial.",
  blocos:
    "A sigla abre o código de cada sala do bloco. Bloco com sala cadastrada não se exclui — o que deixa de existir é a sala.",
  faixas:
    "As faixas do semestre de trabalho não mudam, para não desalinhar as aulas e as reservas já registradas. A edição vale para o semestre em preparação.",
  catalogo:
    "Tirar um item do formulário não apaga as vistorias em que ele foi conferido; ele só deixa de ser perguntado na próxima.",
  fora:
    "Disciplina fora da sala não toma a sala de referência da turma: a faixa fica livre para outra turma usar.",
  salaNova: "As cadeiras não entram no cadastro: a capacidade da sala vem da primeira vistoria.",
  indisponibilidade:
    "Obra, manutenção ou outro motivo. Nos dias da janela a sala sai das buscas, das sugestões e não aceita reserva.",
}

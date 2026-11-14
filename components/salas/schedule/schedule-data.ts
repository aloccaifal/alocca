import type { MudancaHorario } from "../classes/store"

/**
 * O que já foi importado neste semestre e o que a última versão do horário mudou.
 * Os arquivos e as mudanças são os do protótipo: são o histórico que a tela mostra
 * antes de qualquer importação desta sessão.
 */

export type ImporteHorario = {
  arquivo: string
  cursoTurno: string
  em: string
  por: string
  versao: number
}

export const importacoesHorario: ImporteHorario[] = [
  { arquivo: "horario_DS_manha_v2.pdf", cursoTurno: "Desenvolvimento de Sistemas · manhã", em: "03/03/2026", por: "Marina Costa", versao: 2 },
  { arquivo: "horario_LET_noite.pdf", cursoTurno: "Letras · noite", em: "06/02/2026", por: "Marina Costa", versao: 1 },
  { arquivo: "horario_EDI_manha.pdf", cursoTurno: "Edificações · manhã", em: "05/02/2026", por: "Paulo Henrique Lima", versao: 1 },
]

export type VersaoHorario = {
  versao: number
  em: string
  por: string
  incluidas: number
  alteradas: number
  removidas: number
  mudancas: MudancaHorario[]
}

/** A versão 2 do horário de Desenvolvimento de Sistemas, como o protótipo a recebeu. */
export const versaoHorarioDivulgada: VersaoHorario = {
  versao: 2,
  em: "03/03/2026",
  por: "Marina Costa",
  incluidas: 18,
  alteradas: 31,
  removidas: 6,
  mudancas: [
    { tipo: "Em conflito", turma: "912C", disc: "Física", antes: "ter · 2ª aula da manhã", depois: "qua · 2ª aula da manhã" },
    { tipo: "Alterada", turma: "211C", disc: "Desenho Técnico", antes: "docente Marta Aguiar", depois: "docente Jorge Brito" },
    { tipo: "Alterada", turma: "921C", disc: "Banco de Dados", antes: "LAB. 1-04 (30)", depois: "LAB. 1-02 (40)" },
    { tipo: "Incluída", turma: "1º P de Gestão de Turismo", disc: "Introdução ao Turismo", antes: "não existia", depois: "qui · 1ª e 2ª aulas da noite" },
    { tipo: "Removida", turma: "8º P de Letras", disc: "Seminário de Pesquisa", antes: "sex · 3ª e 4ª aulas da noite", depois: "removida" },
    { tipo: "Alterada", turma: "912C", disc: "Matemática", antes: "docente Sílvia Moura", depois: "docente Marcos Vale" },
    { tipo: "Alterada", turma: "913C", disc: "Língua Portuguesa", antes: "seg · 1ª e 2ª aulas da manhã", depois: "seg · 3ª e 4ª aulas da manhã" },
    { tipo: "Incluída", turma: "911C", disc: "Projeto Integrador", antes: "não existia", depois: "qui · 1ª e 2ª aulas da tarde" },
    { tipo: "Alterada", turma: "911C", disc: "Língua Inglesa", antes: "docente Paula Reis", depois: "docente Beatriz Nunes" },
    { tipo: "Removida", turma: "912C", disc: "Sociologia", antes: "qui · 2ª aula da manhã", depois: "removida" },
    { tipo: "Incluída", turma: "913C", disc: "Banco de Dados", antes: "não existia", depois: "sex · 5ª e 6ª aulas da manhã" },
  ],
}

export const explicacoesHorario = {
  tela:
    "O horário publicado pela coordenação é o que define a grade de cada turma. A importação lê turma, disciplina, docente, dia e faixa de horário e escreve na grade — nada entra antes da conferência.",
  laboratorios:
    "O horário traz o laboratório como texto. Aqui a planilha pede o código da sala cadastrada; nome que não bate com nenhuma sala fica como problema na prévia, para ser corrigido antes de gravar.",
  mudancas:
    "A lista compara o que a planilha escreveu com a grade que estava valendo. Aula nova, aula que mudou de disciplina ou docente, e aula que passou a dividir sala com outra turma.",
  turmaNova:
    "Turma que ainda não existe entra sem estimativa de alunos. A estimativa é uma pendência à parte, e inventar zero escondia o trabalho.",
}

export const tiposMudanca = ["Em conflito", "Alterada", "Incluída", "Removida"] as const
export type TipoMudanca = (typeof tiposMudanca)[number]

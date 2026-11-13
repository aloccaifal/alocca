/**
 * Matéria-prima da tela de detalhe da turma (Figma 111:2).
 *
 * O protótipo desenha UMA turma (912C) com grade, docentes e origem. As outras
 * vinte não têm frame. Em vez de deixar a tela metade vazia, a grade nasce de um
 * template por turno — o mesmo desenho de 30 horários que o protótipo mostra —
 * onde o que muda por curso é a disciplina profissional e o laboratório dela.
 * Tudo aqui é fixture declarada: trocar pelo horário oficial importado é
 * substituir este arquivo, não a tela.
 */

import type { Turno } from "./turmas-data"

export const dias = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"] as const
export type Dia = (typeof dias)[number]

export type AulaNoTurno = { periodo: number; horario: string }

/**
 * Horários por turno. Manhã é a do protótipo (1ª · 7h00 … 6ª · 11h30); tarde e
 * noite seguem o mesmo intervalo de 50 min com o recreio no lugar da 4ª aula.
 */
export const horariosPorTurno: Record<Turno, AulaNoTurno[]> = {
  Manhã: [
    { periodo: 1, horario: "7h00" },
    { periodo: 2, horario: "7h50" },
    { periodo: 3, horario: "8h40" },
    { periodo: 4, horario: "9h50" },
    { periodo: 5, horario: "10h40" },
    { periodo: 6, horario: "11h30" },
  ],
  Tarde: [
    { periodo: 1, horario: "13h30" },
    { periodo: 2, horario: "14h20" },
    { periodo: 3, horario: "15h10" },
    { periodo: 4, horario: "16h20" },
    { periodo: 5, horario: "17h10" },
    { periodo: 6, horario: "18h00" },
  ],
  Noite: [
    { periodo: 1, horario: "18h30" },
    { periodo: 2, horario: "19h20" },
    { periodo: 3, horario: "20h10" },
    { periodo: 4, horario: "21h00" },
    { periodo: 5, horario: "21h50" },
    { periodo: 6, horario: "22h40" },
  ],
}

/**
 * Grade do turno em tokens, [dia][aula]. `PROFISSIONAL` é a disciplina do curso
 * no laboratório dele; `FORA` acontece fora da sala; `VAGA` é horário livre — a
 * 912C do protótipo tem exatamente um, na quinta 6ª, e dá as 29 aulas da semana
 * que a própria tela mostra.
 */
export const gradeModelo: Record<Turno, ("PROFISSIONAL" | "FORA" | "VAGA" | string)[][]> = {
  Manhã: [
    ["Biologia", "Biologia", "Língua Inglesa", "Língua Inglesa", "PROFISSIONAL", "PROFISSIONAL"],
    ["Sociologia", "Sociologia", "Língua Portuguesa", "Língua Portuguesa", "Biologia", "Biologia"],
    ["Língua Portuguesa", "Língua Portuguesa", "História", "História", "PROFISSIONAL", "PROFISSIONAL"],
    ["Biologia", "Biologia", "PROFISSIONAL", "PROFISSIONAL", "Biologia", "VAGA"],
    ["FORA", "FORA", "Química", "Química", "PROFISSIONAL", "PROFISSIONAL"],
  ],
  Tarde: [
    ["Língua Portuguesa", "Língua Portuguesa", "Biologia", "Biologia", "PROFISSIONAL", "PROFISSIONAL"],
    ["História", "História", "Língua Inglesa", "Língua Inglesa", "Biologia", "Biologia"],
    ["Biologia", "Biologia", "PROFISSIONAL", "PROFISSIONAL", "Sociologia", "Sociologia"],
    ["Língua Inglesa", "Língua Inglesa", "Biologia", "Biologia", "PROFISSIONAL", "VAGA"],
    ["FORA", "FORA", "Química", "Química", "PROFISSIONAL", "PROFISSIONAL"],
  ],
  Noite: [
    ["Língua Portuguesa", "Língua Portuguesa", "História", "História", "PROFISSIONAL", "PROFISSIONAL"],
    ["Sociologia", "Sociologia", "Biologia", "Biologia", "PROFISSIONAL", "PROFISSIONAL"],
    ["Biologia", "Biologia", "Língua Inglesa", "Língua Inglesa", "PROFISSIONAL", "VAGA"],
    ["História", "História", "PROFISSIONAL", "PROFISSIONAL", "Língua Portuguesa", "Língua Portuguesa"],
    ["FORA", "FORA", "Biologia", "Biologia", "PROFISSIONAL", "PROFISSIONAL"],
  ],
}

/**
 * O que varia por curso: a disciplina profissional, o laboratório, o bloco
 * mostrado na tela e o prefixo da sala que conta como "bloco de referência"
 * na hora de sugerir sala.
 */
export const porCurso: Record<
  string,
  { profissional: string; laboratorio: string; bloco: string; blocoCodigo: string }
> = {
  // Os três primeiros vêm do protótipo: Programação Web em BINF-1-02 e o bloco
  // de Informática são da 912C (111:2).
  "Desenvolvimento de Sistemas": {
    profissional: "Programação Web",
    laboratorio: "BINF-1-02",
    bloco: "Bloco de Informática",
    blocoCodigo: "BINF",
  },
  Edificações: {
    profissional: "Desenho Técnico",
    laboratorio: "BEDI-1-01",
    bloco: "Bloco de Edificações",
    blocoCodigo: "BEDI",
  },
  Eletrotécnica: {
    profissional: "Instalações Elétricas",
    laboratorio: "BELT-1-01",
    bloco: "Bloco de Eletrotécnica",
    blocoCodigo: "BELE",
  },
  Química: {
    profissional: "Química Orgânica",
    laboratorio: "BQUI-1-01",
    bloco: "Bloco de Química",
    blocoCodigo: "BQUI",
  },
  "Engenharia Civil": {
    profissional: "Estruturas",
    laboratorio: "BENG-1-01",
    bloco: "Bloco de Engenharia Civil",
    blocoCodigo: "BPRI",
  },
  "Gestão de Turismo": {
    profissional: "Marketing Turístico",
    laboratorio: "BGES-1-01",
    bloco: "Bloco de Gestão",
    blocoCodigo: "BPRI",
  },
  Letras: {
    profissional: "Linguística Aplicada",
    laboratorio: "BLET-1-01",
    bloco: "Bloco de Letras",
    blocoCodigo: "BPRI",
  },
}

/** Fallback para curso que aparecer sem cadastro aqui. */
export const cursoPadrao = {
  profissional: "Projeto Integrador",
  laboratorio: "BPRI-1-24",
  bloco: "Bloco principal",
  blocoCodigo: "BPRI",
}

export const disciplinaForaDaSala = "Educação Física"

/** Docente por disciplina — os nomes são os que o protótipo escreve em 111:2. */
export const docentePorDisciplina: Record<string, string> = {
  Biologia: "Tânia Rocha",
  Sociologia: "Sílvia Moura",
  "Língua Portuguesa": "Otávio Prado",
  "Língua Inglesa": "Beatriz Nunes",
  História: "Igor Fontes",
  Química: "André Pacheco",
  "Educação Física": "Rafael Soares",
  "Programação Web": "Paula Reis",
  "Desenho Técnico": "Cláudio Bastos",
  "Instalações Elétricas": "Wagner Brito",
  "Química Orgânica": "André Pacheco",
  Estruturas: "Renata Vilas",
  "Marketing Turístico": "Elisa Côrtes",
  "Linguística Aplicada": "Marta Figueiredo",
  "Projeto Integrador": "Paula Reis",
}

/**
 * O que o protótipo mostra para a 912C e não dá para as outras: turma de origem
 * e a data da última alteração na estimativa. Ausente = a tela não inventa.
 */
export const extrasPorTurma: Record<
  string,
  { turmaOrigem?: string; estimativaAlteradaEm?: string }
> = {
  "912c-manha": {
    turmaOrigem: "911C (ano letivo 2025.1/2025.2) · 30 aprovados + 5 retidos",
    estimativaAlteradaEm: "10/02/2026",
  },
}

export const explicacaoDetalheTurma =
  "A sala de referência é da turma: as aulas herdam essa sala, exceto laboratório e disciplina fora da sala, que têm sala própria."

export const explicacaoEstimativa =
  "Contagem que a secretaria trouxe da chamada, com a data em que foi alterada. Antes dela, o que existe é a estimativa de ingresso."

/**
 * Por que cada ação da tela ainda não faz nada. Escrever em turma, grade e
 * alocação depende de rotas e serviços que não existem; o texto vai para o
 * tooltip do botão desativado em vez de um clique que finge ter dado certo.
 */
export const motivosAcao = {
  historico:
    "O histórico de versões do mapa ainda não existe; a tela mostra a versão atual.",
  alterarDados:
    "Alterar curso, turno ou nível é cadastro de turma, que ainda não tem rota.",
  excluir:
    "Excluir turma depende do histórico e das aulas vinculadas; ainda não há serviço para isso.",
  trocarSala:
    "Definir a sala de referência grava alocação e reescreve o mapa — ainda não há rota para isso.",
  editarEstimativa:
    "Escrever a estimativa de alunos vem da chamada do SISU; ainda não há rota para isso.",
  incluirAula:
    "Incluir aula é editar o horário oficial da turma; ainda não há rota para isso.",
  encaixar:
    "Encaixes é a tela que dá sala a esta aula; ela ainda não existe no sistema.",
  ajustarSala:
    "Ajustar a sala de uma disciplina muda só aquela aula; ainda não há rota para isso.",
  alterarDisciplina:
    "Trocar docente, sala ou carga horária é edição de horário; ainda não há rota para isso.",
}

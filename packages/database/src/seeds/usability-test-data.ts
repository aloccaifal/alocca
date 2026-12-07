/**
 * Dados da semente do teste de usabilidade (`usability-test.ts`), sem acesso ao
 * banco, para os testes do leitor do PDF também usarem.
 *
 * O teste parte do horário oficial real de 2026 (`HORÁRIO_2026.1_2026.2_CURSOS.pdf`,
 * 185 páginas, que não está no repositório). Os cursos e os laboratórios abaixo
 * são os que esse PDF cita, com o nome que a importação casa:
 *
 * - curso técnico e superior: o nome como o título da página escreve, sem o código
 *   da turma ou o período ("DESENVOLVIMENTO DE SISTEMAS-911C", "ALIMENTOS - 1º Período");
 * - subsequente, PROEJA e licenciatura: o nome com a palavra do nível, como o título
 *   ("SUBSEQUENTE EM QUÍMICA", "LICENCIATURA EM FÍSICA"). "LIC. EM CIÊNCIAS BIOLÓGICAS"
 *   casa pelo nome sem o nível, e "MATEMÁTICA - REOFERTA", com a licenciatura;
 * - "Licenciatura em Letras/ Português" fica com o espaço depois da barra, como o PDF.
 *
 * Só um curso não casa: o PDF escreve "SUBSEQUENTE EM ELETROTÉNICA", sem o C. A
 * tela de importação sugere o "Subsequente em Eletrotécnica" para o participante
 * confirmar, como aconteceria com o PDF de verdade.
 */
import type { NivelEnsino } from "../schema"

export interface CursoDoTeste {
  sigla: string
  nome: string
  nivel: NivelEnsino
  /** Sigla do bloco de referência, entre os blocos do protótipo. */
  bloco: string | null
}

export const CURSOS_DO_TESTE: readonly CursoDoTeste[] = [
  { sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "tecnico_integrado", bloco: "BINF" },
  { sigla: "EDI", nome: "Edificações", nivel: "tecnico_integrado", bloco: "BEDI" },
  { sigla: "ELE", nome: "Eletrotécnica", nivel: "tecnico_integrado", bloco: "BELE" },
  { sigla: "ELO", nome: "Eletrônica", nivel: "tecnico_integrado", bloco: "BELE" },
  { sigla: "EST", nome: "Estradas", nivel: "tecnico_integrado", bloco: "BEDI" },
  { sigla: "MEC", nome: "Mecânica", nivel: "tecnico_integrado", bloco: null },
  { sigla: "QUI", nome: "Química", nivel: "tecnico_integrado", bloco: "BQUI" },
  { sigla: "SEG", nome: "Segurança do Trabalho", nivel: "tecnico_integrado", bloco: null },
  { sigla: "SELE", nome: "Subsequente em Eletrotécnica", nivel: "subsequente", bloco: "BELE" },
  { sigla: "SMEC", nome: "Subsequente em Mecânica", nivel: "subsequente", bloco: null },
  { sigla: "SQUI", nome: "Subsequente em Química", nivel: "subsequente", bloco: "BQUI" },
  { sigla: "ART", nome: "PROEJA em Artesanato", nivel: "proeja", bloco: "BPRI" },
  { sigla: "ALI", nome: "Alimentos", nivel: "superior", bloco: "BQUI" },
  { sigla: "DINT", nome: "Design de Interiores", nivel: "superior", bloco: "BPRI" },
  { sigla: "ECV", nome: "Engenharia Civil", nivel: "superior", bloco: "BEDI" },
  { sigla: "TUR", nome: "Gestão de Turismo", nivel: "superior", bloco: "BPRI" },
  { sigla: "HOT", nome: "Hotelaria", nivel: "superior", bloco: "BPRI" },
  { sigla: "BSI", nome: "Sistemas de Informação", nivel: "superior", bloco: "BINF" },
  { sigla: "LBIO", nome: "Licenciatura em Ciências Biológicas", nivel: "superior", bloco: "BPRI" },
  { sigla: "LFIS", nome: "Licenciatura em Física", nivel: "superior", bloco: "BPRI" },
  { sigla: "LLET", nome: "Licenciatura em Letras/ Português", nivel: "superior", bloco: "BPRI" },
  { sigla: "LMAT", nome: "Licenciatura em Matemática", nivel: "superior", bloco: "BPRI" },
  { sigla: "LQUI", nome: "Licenciatura em Química", nivel: "superior", bloco: "BQUI" },
]

export interface LaboratorioDoTeste {
  codigo: string
  bloco: string
  /** O nome do laboratório como o PDF escreve: a importação procura a sala por ele, sem diferença de caixa. */
  nomeNoHorario: string
  cadeiras: number
}

/**
 * Os laboratórios do PDF que o campus do protótipo não tem. O protótipo já traz
 * `LAB. 1-02 (40)`, `LAB 1-03 (30)` e `LAB. 1-04 (30)` (BINF-1-02 a BINF-1-04).
 * Os códigos e as cadeiras são fictícios, como o resto do campus do protótipo.
 */
export const LABORATORIOS_DO_TESTE: readonly LaboratorioDoTeste[] = [
  { codigo: "BINF-1-08", bloco: "BINF", nomeNoHorario: "LAB. 1-08 (20)", cadeiras: 20 },
  { codigo: "BINF-1-09", bloco: "BINF", nomeNoHorario: "LAB. 1-09 (20)", cadeiras: 20 },
  { codigo: "BINF-1-10", bloco: "BINF", nomeNoHorario: "LAB. 1-10 (20)", cadeiras: 20 },
  { codigo: "BEDI-T-03", bloco: "BEDI", nomeNoHorario: "LAB T- 03", cadeiras: 30 },
  { codigo: "BEDI-1-11", bloco: "BEDI", nomeNoHorario: "LAB. CAD 1", cadeiras: 30 },
  { codigo: "BEDI-1-12", bloco: "BEDI", nomeNoHorario: "LAB. CAD 2", cadeiras: 30 },
  { codigo: "BEDI-1-13", bloco: "BEDI", nomeNoHorario: "LAB. CAD 3", cadeiras: 30 },
  { codigo: "BEDI-1-21", bloco: "BEDI", nomeNoHorario: "LAB. DESENHO 1", cadeiras: 30 },
  { codigo: "BEDI-1-22", bloco: "BEDI", nomeNoHorario: "LAB. DESENHO 2", cadeiras: 30 },
  { codigo: "BEDI-2-01", bloco: "BEDI", nomeNoHorario: "LaBIM I", cadeiras: 30 },
  { codigo: "BEDI-2-02", bloco: "BEDI", nomeNoHorario: "LaBIM II", cadeiras: 30 },
  { codigo: "BELE-1-05", bloco: "BELE", nomeNoHorario: "LAB AC. ELÉTRICOS", cadeiras: 25 },
  { codigo: "BELE-1-06", bloco: "BELE", nomeNoHorario: "LAB DE AUTOMAÇÃO", cadeiras: 25 },
  { codigo: "BELE-2-01", bloco: "BELE", nomeNoHorario: "LAB DE ELETRONICA DIGITAL", cadeiras: 25 },
  { codigo: "BELE-2-02", bloco: "BELE", nomeNoHorario: "LAB DE SISTEMAS DIGITAIS PROGRAMAVEIS", cadeiras: 25 },
  { codigo: "BELE-2-03", bloco: "BELE", nomeNoHorario: "LAB MULTIDISCIPLINA R - ELETRONICA", cadeiras: 25 },
  { codigo: "BELE-2-04", bloco: "BELE", nomeNoHorario: "Lab de Eletrônica Analógia e Circuitos Elétricos", cadeiras: 25 },
  { codigo: "BELE-T-01", bloco: "BELE", nomeNoHorario: "LABORATÓRIO DE ELETRICIDADE", cadeiras: 30 },
  { codigo: "BELE-T-02", bloco: "BELE", nomeNoHorario: "LABORATÓRIO DE INSTALAÇÕES ELÉTRICAS", cadeiras: 30 },
]

/** O semestre em que o participante importa o horário: de trabalho e ainda por começar, para as datas das tarefas ficarem no futuro. */
export const SEMESTRE_DO_TESTE = { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" } as const

/** Os logins do teste, com o papel alocação. As senhas vêm de fora (o script gera e mostra uma vez). */
export const USUARIOS_DO_TESTE = [
  { nome: "Participante do teste", login: "participante1", email: "participante1@example.com" },
  { nome: "Piloto do teste", login: "piloto", email: "piloto@example.com" },
] as const

export type LoginDoTeste = (typeof USUARIOS_DO_TESTE)[number]["login"]

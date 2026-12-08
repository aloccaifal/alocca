/**
 * Contratos da importação por planilha modelo (UC46; RF088 a RF096, RF123;
 * RN43, RN44; RNF007, RNF009; DIR02).
 *
 * Cada cadastro tem a sua planilha modelo, com a aba Instruções e a aba Dados
 * (os títulos das colunas na linha 1 e uma linha de exemplo). A importação lê
 * XLSX ou CSV em UTF-8, mostra a prévia linha por linha e só grava as linhas
 * confirmadas, pelas mesmas regras da tela. Uma linha cuja chave já existe
 * atualiza o registro, sem duplicar (RN44).
 *
 * A vistoria (RF092) ocupa várias linhas, uma por sala e item, como no
 * formulário impresso: a linha Cadeiras e uma linha por item de vistoria. As
 * linhas da mesma sala formam a vistoria dela no semestre.
 *
 * A reserva recorrente (RF095) é uma linha por série: a mesma sala, no mesmo
 * dia da semana e nas mesmas aulas, toda semana entre duas datas do semestre.
 * As datas em que a sala já tem uso ficam de fora e aparecem na prévia (RF078).
 *
 * As colunas ficam aqui, e não no serviço: o diálogo de importação as mostra
 * antes do envio, e o serviço lê a planilha por elas.
 */
import { z } from "zod"

import type { Area } from "./access"
import { id } from "./common"

/** Os cadastros que se importam por planilha, como aparecem no endereço da tela. */
export const CADASTROS_IMPORTAVEIS = [
  "salas",
  "cursos",
  "itens-vistoria",
  "vistorias",
  "disciplinas-fora-da-sala",
  "dias-sem-aula",
  "usos-fixos",
  "reservas-recorrentes",
  "usuarios",
] as const
export type CadastroImportavel = (typeof CADASTROS_IMPORTAVEIS)[number]
export const cadastroImportavel = z.enum(CADASTROS_IMPORTAVEIS)

/** Cada importação fica na área do seu cadastro: quem importa precisa poder alterá-la (RN45). */
export const AREA_DO_CADASTRO: Readonly<Record<CadastroImportavel, Area>> = {
  salas: "cadastros",
  cursos: "cadastros",
  "itens-vistoria": "vistoria",
  vistorias: "vistoria",
  "disciplinas-fora-da-sala": "cadastros",
  "dias-sem-aula": "semestres",
  "usos-fixos": "alocacao",
  "reservas-recorrentes": "disponibilidade_e_reservas",
  usuarios: "administracao",
}

export const ROTULO_DO_CADASTRO: Readonly<Record<CadastroImportavel, string>> = {
  salas: "Blocos e salas",
  cursos: "Cursos",
  "itens-vistoria": "Catálogo de vistoria",
  vistorias: "Vistorias",
  "disciplinas-fora-da-sala": "Disciplinas fora da sala",
  "dias-sem-aula": "Dias sem aula",
  "usos-fixos": "Usos fixos e destinações",
  "reservas-recorrentes": "Reservas recorrentes",
  usuarios: "Usuários",
}

/** Os cadastros que são de um semestre: a importação pede qual. */
export const CADASTROS_DO_SEMESTRE: ReadonlySet<CadastroImportavel> = new Set([
  "vistorias",
  "dias-sem-aula",
  "usos-fixos",
  "reservas-recorrentes",
])

/** O nome da linha das cadeiras na planilha de vistorias, como no formulário impresso. */
export const LINHA_DAS_CADEIRAS = "Cadeiras"

export interface ColunaDaPlanilha {
  /** Como o valor da coluna aparece na prévia (`valores`). */
  chave: string
  /** O título na linha 1 da aba Dados. A leitura não diferencia acento, maiúsculas nem o `*`. */
  titulo: string
  obrigatoria: boolean
  instrucao: string
  /** O valor da linha de exemplo (RF088). */
  exemplo: string
}

const coluna = (chave: string, titulo: string, obrigatoria: boolean, instrucao: string, exemplo = ""): ColunaDaPlanilha => ({
  chave,
  titulo,
  obrigatoria,
  instrucao,
  exemplo,
})

/** As colunas de cada planilha modelo, na ordem da aba Dados. */
export const COLUNAS_DA_PLANILHA: Readonly<Record<CadastroImportavel, readonly ColunaDaPlanilha[]>> = {
  salas: [
    coluna("codigo", "Código da sala", true, "BLOCO-ANDAR-NÚMERO, com T no térreo.", "BPRI-1-03"),
    coluna("siglaDoBloco", "Sigla do bloco", true, "A mesma do início do código.", "BPRI"),
    coluna("nomeDoBloco", "Nome do bloco", false, "Obrigatório só quando o bloco ainda não existe: ele é criado com a sigla e este nome.", "Bloco Principal"),
    coluna("tipo", "Tipo", true, "Sala convencional ou Laboratório.", "Sala convencional"),
    coluna("nomeNoHorario", "Nome no horário oficial", false, "Só para laboratório: o nome que aparece no PDF do horário, como LAB. 1-02 (40). Vazio mantém o atual."),
    coluna("situacao", "Situação", false, "Ativa ou Desativada. Vazio: Ativa.", "Ativa"),
  ],
  cursos: [
    coluna("sigla", "Sigla", true, "Código curto do curso, de 2 a 8 letras ou números.", "DS"),
    coluna("nome", "Nome", true, "Nome do curso, como no horário oficial.", "Desenvolvimento de Sistemas"),
    coluna("nivel", "Nível de ensino", true, "Técnico integrado, Subsequente, PROEJA ou Superior.", "Técnico integrado"),
    coluna("blocoDeReferencia", "Bloco de referência", false, "Sigla do bloco. Vazio: sem bloco de referência.", "BINF"),
  ],
  "itens-vistoria": [
    coluna("item", "Item de vistoria", true, "Nome do item conferido nas salas.", "Projetor"),
    coluna("situacao", "Situação", false, "No formulário ou Fora do formulário. Vazio: No formulário.", "No formulário"),
  ],
  vistorias: [
    coluna("sala", "Sala", true, "Código da sala ativa.", "BPRI-1-03"),
    coluna("item", "Item", true, `${LINHA_DAS_CADEIRAS}, ou o nome de um item de vistoria do formulário.`, LINHA_DAS_CADEIRAS),
    coluna("totalPresente", "Total presente", true, "Quantas unidades há na sala: número inteiro, 0 ou mais.", "40"),
    coluna("comProblema", "Com problema", false, "Unidades com problema. Vazio: 0.", "2"),
    coluna(
      "naoVerificado",
      "Não verificado",
      false,
      "Unidades que não deu para conferir. Vazio: 0. Com alguma, a vistoria da sala fica em rascunho.",
      "0",
    ),
    coluna(
      "problema",
      "Problema encontrado",
      false,
      "O que está com problema, quando há unidade com problema. Nas cadeiras, vai para as observações da vistoria.",
      "Duas cadeiras sem encosto",
    ),
  ],
  "disciplinas-fora-da-sala": [coluna("disciplina", "Disciplina", true, "Nome da disciplina, como no horário oficial.", "Educação Física")],
  "dias-sem-aula": [
    coluna("data", "Data", true, "dd/mm/aaaa, dentro do semestre.", "21/04/2026"),
    coluna("motivo", "Motivo", true, "Feriado, recesso ou outro motivo.", "Tiradentes"),
  ],
  "usos-fixos": [
    coluna("tipo", "Tipo", true, "Uso fixo ou Destinação.", "Uso fixo"),
    coluna("sala", "Sala", true, "Código da sala.", "BPRI-1-17"),
    coluna("turno", "Turno", true, "Manhã, Tarde ou Noite.", "Tarde"),
    coluna("atividade", "Atividade", false, "Obrigatória no uso fixo, como Monitoria de Matemática.", "Monitoria de Matemática"),
    coluna("curso", "Curso", false, "Obrigatório na destinação: sigla ou nome do curso."),
  ],
  "reservas-recorrentes": [
    coluna("sala", "Sala", true, "Código da sala ativa.", "BPRI-1-11"),
    coluna("dia", "Dia da semana", true, "Segunda a Sábado.", "Quarta"),
    coluna("turno", "Turno", true, "Manhã, Tarde ou Noite.", "Tarde"),
    coluna("aulas", "Aulas", true, "As faixas de horário do turno, pela ordem: 1, 1-2 ou 1;3.", "1-2"),
    coluna("de", "De", true, "Primeira data da série, dd/mm/aaaa, de hoje em diante e dentro do semestre.", "07/10/2026"),
    coluna("ate", "Até", true, "Última data da série, dd/mm/aaaa, dentro do semestre.", "16/12/2026"),
    coluna("responsavel", "Responsável", true, "A pessoa ou o setor que pediu a reserva.", "Coordenação de Informática"),
    coluna("vinculo", "Vínculo", true, "Vínculo do responsável, como docente ou setor do campus.", "setor do campus"),
    coluna("contato", "Contato", false, "Ramal ou e-mail institucional. Vazio: sem contato.", "2130"),
    coluna("finalidade", "Finalidade", true, "Aula extra, Reposição, Evento ou Outra.", "Evento"),
    coluna("participantes", "Participantes", true, "Quantidade prevista de participantes: número inteiro maior que zero.", "15"),
  ],
  usuarios: [
    coluna("nome", "Nome", true, "Nome completo.", "Paulo Henrique Lima"),
    coluna("login", "Usuário", true, "Login da conta, como nome.sobrenome.", "paulo.lima"),
    coluna("email", "E-mail", true, "E-mail institucional, para a conta (RNF015).", "paulo.lima@ifal.edu.br"),
    coluna("ramal", "Ramal", false, "Contato institucional. Vazio: sem ramal.", "2130"),
    coluna("papeis", "Papéis", true, "Um ou mais, separados por ponto e vírgula.", "alocação"),
    coluna("situacao", "Situação", false, "Ativo ou Inativo. Vazio: Ativo. Usuário inativo não entra no sistema (RN46).", "Ativo"),
  ],
}

/** Até 2 MB: uma planilha de salas ou de usuários tem poucos KB. */
export const TAMANHO_MAXIMO_DA_PLANILHA = 2 * 1024 * 1024
/** Linhas de dados por planilha. O campus tem cerca de 60 salas e 170 turmas. */
export const LINHAS_POR_PLANILHA = 2000

function tamanho(arquivo: File | Uint8Array) {
  return arquivo instanceof Uint8Array ? arquivo.byteLength : arquivo.size
}

/** O arquivo enviado: `File` no formulário e na ação de servidor, `Buffer` no servidor (S11). */
export const arquivo = z
  .custom<File | Uint8Array>(
    (valor) => valor instanceof Uint8Array || (typeof File !== "undefined" && valor instanceof File),
    "Envie a planilha em XLSX ou CSV.",
  )
  .refine((valor) => tamanho(valor) > 0, "A planilha está vazia.")
  .refine((valor) => tamanho(valor) <= TAMANHO_MAXIMO_DA_PLANILHA, "A planilha passa de 2 MB: divida em partes.")

const doCadastro = {
  cadastro: cadastroImportavel,
  /** O semestre dos dias sem aula e dos usos fixos. */
  semestreId: id.optional(),
}

function exigirSemestre(entrada: { cadastro: CadastroImportavel; semestreId?: number }, ctx: z.RefinementCtx) {
  if (CADASTROS_DO_SEMESTRE.has(entrada.cadastro) && entrada.semestreId === undefined) {
    ctx.addIssue({ code: "custom", message: "Escolha o semestre.", path: ["semestreId"] })
  }
}

export const planilhaModelo = z.object(doCadastro).superRefine(exigirSemestre)
export type PedidoDePlanilhaModelo = z.input<typeof planilhaModelo>

export const previaDaImportacao = z.object({ ...doCadastro, arquivo }).superRefine(exigirSemestre)
export type PedidoDePrevia = z.input<typeof previaDaImportacao>

export const importar = z
  .object({
    ...doCadastro,
    arquivo,
    /** A assinatura que a prévia deu: confirma que a planilha é a mesma que foi conferida. */
    assinatura: z.string().regex(/^[0-9a-f]{64}$/, "Valide a planilha antes de gravar."),
    /** As linhas que a prévia mostrou sem problema e a pessoa confirmou (RN43). */
    linhas: z
      .array(z.number().int().min(2))
      .min(1, "Nenhuma linha válida para gravar.")
      .transform((linhas) => [...new Set(linhas)]),
  })
  .superRefine(exigirSemestre)
export type Importar = z.input<typeof importar>

/** Documento gerado pelo serviço, como a planilha modelo (S11). */
export interface ArquivoGerado {
  nome: string
  /** O tipo de mídia, para o cabeçalho do download. */
  tipo: string
  conteudo: Buffer
}

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/** O que a linha faz no cadastro. */
export const ACOES_DA_LINHA = ["inclui", "atualiza", "sem_mudanca"] as const
export type AcaoDaLinha = (typeof ACOES_DA_LINHA)[number]

export const ROTULO_DA_ACAO_DA_LINHA: Readonly<Record<AcaoDaLinha, string>> = {
  inclui: "Será incluída",
  atualiza: "Atualiza",
  sem_mudanca: "Sem mudança",
}

export interface LinhaDaPrevia {
  /** O número da linha na planilha: a 2 é a primeira depois dos títulos. */
  linha: number
  /** O que veio em cada coluna, como texto, pela chave da coluna. */
  valores: Record<string, string>
  /** `null` quando a linha tem problema e não entra. */
  acao: AcaoDaLinha | null
  /** O que muda no registro, como "tipo: Sala convencional → Laboratório". */
  nota: string | null
  /** Por que a linha não entra (RF089). */
  problema: string | null
}

export interface PreviaDaImportacao {
  cadastro: CadastroImportavel
  titulo: string
  /** Vai de volta no `importar`, com as linhas confirmadas. */
  assinatura: string
  colunas: { chave: string; titulo: string }[]
  linhas: LinhaDaPrevia[]
  totais: Record<AcaoDaLinha | "com_problema", number>
}

export interface SenhaGerada {
  login: string
  nome: string
  /** Aparece uma vez só, para quem importou entregar à pessoa, que a troca no Perfil. */
  senha: string
}

export interface ResultadoDaImportacao {
  totais: Record<AcaoDaLinha, number>
  /** As linhas confirmadas que não puderam ser gravadas: o cadastro mudou depois da prévia. */
  recusadas: { linha: number; problema: string }[]
  /** Na importação de usuários, a senha de cada conta nova. */
  senhas: SenhaGerada[]
}

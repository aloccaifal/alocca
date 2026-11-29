/**
 * O histórico na língua da tela (RF124): o nome do campo, o valor legível e a identificação do
 * registro. O gatilho grava os nomes das colunas e os ids; sem esta tradução, a Administração via
 * "sala_id: vazio → 27" e "Sala 27" em vez de "Sala: vazio → BTST-T-01".
 */
import { type Executor, schema } from "@aloca/database"
import { alocacao } from "@aloca/contracts"
import { inArray } from "drizzle-orm"

/** As tabelas cujo id aparece nos campos ou como registro, e a coluna que as identifica na tela. */
const TABELAS = {
  sala: { tabela: schema.sala, nome: schema.sala.codigo },
  turno: { tabela: schema.turno, nome: schema.turno.nome },
  curso: { tabela: schema.curso, nome: schema.curso.sigla },
  bloco: { tabela: schema.bloco, nome: schema.bloco.sigla },
  semestre: { tabela: schema.semestre, nome: schema.semestre.codigo },
  turma: { tabela: schema.turma, nome: schema.turma.nome },
  usuario: { tabela: schema.usuario, nome: schema.usuario.nome },
  papel: { tabela: schema.papel, nome: schema.papel.nome },
  docente: { tabela: schema.docente, nome: schema.docente.nome },
  disciplina: { tabela: schema.disciplina, nome: schema.disciplina.nome },
} as const
type Tabela = keyof typeof TABELAS

/** A coluna que guarda o id de outra tabela. */
const REFERENCIA: Record<string, Tabela> = {
  sala_id: "sala",
  sala_referencia_id: "sala",
  turno_id: "turno",
  curso_id: "curso",
  bloco_id: "bloco",
  bloco_referencia_id: "bloco",
  semestre_id: "semestre",
  turma_id: "turma",
  turma_origem_id: "turma",
  usuario_id: "usuario",
  confirmada_por: "usuario",
  cancelada_por: "usuario",
  divulgada_por: "usuario",
  papel_id: "papel",
  docente_id: "docente",
  disciplina_id: "disciplina",
}

/** Os nomes que a regra genérica não acerta (acentos e expressões). */
const ROTULOS: Record<string, string> = {
  sala_referencia_id: "Sala de referência",
  bloco_referencia_id: "Bloco de referência",
  turma_origem_id: "Turma de origem",
  nome_no_horario: "Nome no horário",
  laboratorio_no_horario: "Laboratório no horário",
  dia_semana: "Dia da semana",
  vigente_desde: "Vale desde",
  vigente_ate: "Vale até",
  estimativa_alunos: "Estimativa de alunos",
  confirmada_por: "Confirmada por",
  cancelada_por: "Cancelada por",
  divulgada_por: "Divulgada por",
  faixa_horario_id: "Faixa de horário",
}

/** Palavras que perdem o acento no nome da coluna. */
const ACENTOS: Record<string, string> = {
  situacao: "situação",
  horario: "horário",
  numero: "número",
  nivel: "nível",
  observacoes: "observações",
  observacao: "observação",
  descricao: "descrição",
  ate: "até",
  referencia: "referência",
  alocacao: "alocação",
  destinacao: "destinação",
  versao: "versão",
  laboratorio: "laboratório",
  preparacao: "preparação",
  inicio: "início",
  periodo: "período",
  autorizacao: "autorização",
  ocorrencia: "ocorrência",
  conteudo: "conteúdo",
  responsavel: "responsável",
  vinculo: "vínculo",
  ultima: "última",
  area: "área",
  permissao: "permissão",
}

const comAcentos = (texto: string) =>
  texto
    .split(" ")
    .map((palavra) => ACENTOS[palavra] ?? palavra)
    .join(" ")

/** "nome_no_horario" vira "Nome no horário"; "sala_id", "Sala". */
export function rotuloDoCampo(campo: string): string {
  if (ROTULOS[campo]) return ROTULOS[campo]
  const texto = comAcentos(campo.replace(/_id$/, "").replaceAll("_", " "))
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Os valores dos enums que a tela escreve de outro jeito. */
const VALORES: Record<string, string> = {
  convencional: "sala convencional",
  de_trabalho: "de trabalho",
  sala_referencia: "sala de referência",
  ajuste_disciplina: "ajuste da disciplina",
  horario_oficial: "horário oficial",
  aula_extra: "aula extra",
}

/** As colunas de enum do schema: só nelas o valor é um código ("em_preparacao") a escrever como texto. */
const COLUNAS_DE_ENUM = new Set(["acao", "area", "situacao", "tipo", "finalidade", "formato", "nivel", "origem", "origem_cadastro"])

/** As colunas de data do schema: só nelas "2027-03-01" vira dd/mm/aaaa. */
const COLUNAS_DE_DATA = new Set(["data", "data_destino", "de", "ate", "inicio", "fim", "vigente_desde", "vigente_ate"])

/** O nome de cada id já lido, por tabela. */
export type Nomes = Map<Tabela, Map<number, string>>

/** O valor como a tela mostra: o id vira o nome, a data vira dd/mm/aaaa, o enum vira texto. */
export function textoDoValor(campo: string, v: unknown, nomes: Nomes): string {
  if (v === null || v === undefined || v === "") return "vazio"
  if (typeof v === "boolean") return v ? "sim" : "não"
  const tabela = REFERENCIA[campo]
  if (tabela && typeof v === "number") return nomes.get(tabela)?.get(v) ?? `${rotuloDoCampo(campo).toLowerCase()} ${v}`
  if (campo === "dia_semana" && typeof v === "number") return alocacao.ROTULO_DO_DIA[v] ?? String(v)
  if (typeof v === "string") {
    if (COLUNAS_DE_DATA.has(campo) && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split("-").reverse().join("/")
    // O texto livre (nome no horário, motivo, atividade) sai como foi escrito, mesmo com cara de data.
    if (!COLUNAS_DE_ENUM.has(campo)) return v
    return VALORES[v] ?? comAcentos(v.replaceAll("_", " "))
  }
  if (typeof v === "number") return String(v)
  return JSON.stringify(v)
}

/** A tabela do registro, quando o id dele é um número só e a tabela tem um nome na tela. */
function tabelaDoRegistro(entidade: string, registroId: string): Tabela | null {
  return entidade in TABELAS && /^\d+$/.test(registroId) ? (entidade as Tabela) : null
}

/** Como reconhecer o registro: "BTST-T-01", "211C Manhã"; sem nome conhecido, o id. */
export function identificacaoDoRegistro(entidade: string, registroId: string, nomes: Nomes): string {
  const tabela = tabelaDoRegistro(entidade, registroId)
  return (tabela && nomes.get(tabela)?.get(Number(registroId))) || registroId
}

/** Lê de uma vez os nomes de todos os ids que aparecem nas entradas: nos campos e como registro. */
export async function lerNomes(
  db: Executor,
  entradas: { entidade: string; registroId: string; antes: Record<string, unknown> | null; depois: Record<string, unknown> | null }[],
): Promise<Nomes> {
  const ids = new Map<Tabela, Set<number>>()
  const juntar = (tabela: Tabela, id: number) => ids.set(tabela, (ids.get(tabela) ?? new Set()).add(id))
  for (const e of entradas) {
    const tabela = tabelaDoRegistro(e.entidade, e.registroId)
    if (tabela) juntar(tabela, Number(e.registroId))
    for (const linha of [e.antes, e.depois]) {
      for (const [campo, v] of Object.entries(linha ?? {})) {
        if (REFERENCIA[campo] && typeof v === "number") juntar(REFERENCIA[campo], v)
      }
    }
  }
  const nomes: Nomes = new Map()
  await Promise.all(
    [...ids].map(async ([tabela, lista]) => {
      const { tabela: t, nome } = TABELAS[tabela]
      const linhas = await db.select({ id: t.id, nome }).from(t).where(inArray(t.id, [...lista]))
      nomes.set(tabela, new Map(linhas.map((l) => [l.id, String(l.nome)])))
    }),
  )
  return nomes
}

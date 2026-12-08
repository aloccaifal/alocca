/**
 * Importação das reservas recorrentes do semestre por planilha modelo (RF095,
 * RF077, RF078; RN11, RN12, RN31, RN39, RN56, RN58).
 *
 * Uma linha por série: a mesma sala, no mesmo dia da semana e nas mesmas
 * aulas (faixas de horário do turno), toda semana entre as datas De e Até.
 * É o formato do protótipo e da reserva "toda semana" da tela: quem pede a sala
 * para o semestre pede um dia e um horário, e não uma lista de datas.
 *
 * A linha passa pelas operações da tela, sem atalho no banco:
 * - `previaDaReserva` diz, em cada data, se a sala tem uso nas aulas (aula, uso
 *   fixo, reserva ou indisponibilidade, RN12, RN31). Essas datas ficam de fora
 *   da série e aparecem na nota da linha (RF078, RF095);
 * - `registrarReserva` grava a série com as datas que sobraram, conferindo de
 *   novo o conflito de cada data com a sala travada. Grava a série inteira ou
 *   nada: se uma data ganhou uso no meio do caminho, a linha não entra.
 *
 * Participantes acima das cadeiras da sala (RN39): a nota da linha avisa, e
 * gravar a linha, depois de ver a prévia, é a confirmação, como no protótipo.
 * Reimportar a mesma planilha não duplica: a série que já está nas reservas,
 * do mesmo responsável e finalidade, aparece como sem mudança.
 */
import { type Executor, schema } from "@aloca/database"
import type { disponibilidade } from "@aloca/contracts"
import { eq, inArray } from "drizzle-orm"

import { chaveDoNome, hoje, somarDias } from "../common"
import { type Importacao, problema, type SemestreDaImportacao } from "../imports/engine"
import { normalizarTitulo } from "../imports/spreadsheet"
import { dataDaCelula, opcao, texto } from "../imports/values"
import { previaDaReserva, registrarReserva } from "./bookings"
import { diaDaSemana, diaEMes, emBr, lerFaixas } from "./common"

const DIAS: Readonly<Record<string, number>> = {
  segunda: 1,
  "segunda-feira": 1,
  terca: 2,
  "terca-feira": 2,
  quarta: 3,
  "quarta-feira": 3,
  quinta: 4,
  "quinta-feira": 4,
  sexta: 5,
  "sexta-feira": 5,
  sabado: 6,
}
const NENHUM_DIA = ["", "Nenhuma segunda", "Nenhuma terça", "Nenhuma quarta", "Nenhuma quinta", "Nenhuma sexta", "Nenhum sábado"]

/** O maior número que o banco guarda numa coluna `integer`. */
const PARTICIPANTES_MAXIMO = 2_147_483_647

const FINALIDADES: Readonly<Record<string, disponibilidade.Finalidade>> = {
  "aula extra": "aula_extra",
  reposicao: "reposicao",
  evento: "evento",
  outra: "outra",
}

interface LinhaDaSerie {
  sala: string
  dia: number
  turno: string
  /** As ordens das faixas do turno, crescentes e sem repetição. */
  aulas: number[]
  de: string
  ate: string
  responsavel: string
  vinculo: string
  contato: string
  finalidade: disponibilidade.Finalidade
  participantes: number
}

/** "1", "1-2", "1;3", "1, 3", "1 e 3" ou "1ª e 2ª": as ordens das aulas, ou `null` se o texto não serve. */
export function ordensDasAulas(escrito: string): number[] | null {
  const limpo = escrito.toLowerCase().replace(/[ªº°]/g, "").replace(/\s+/g, "")
  if (!limpo) return null
  const ordens: number[] = []
  for (const parte of limpo.split(/[;,e]/)) {
    const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(parte)
    if (!m) return null
    const de = Number(m[1])
    const ate = Number(m[2] ?? m[1])
    if (de < 1 || ate < de) return null
    for (let o = de; o <= ate; o++) ordens.push(o)
  }
  return [...new Set(ordens)].sort((a, b) => a - b)
}

/** A data da coluna, ou o problema da linha. */
function dataDaColuna(valor: Parameters<typeof dataDaCelula>[0], coluna: string): string {
  const escrito = texto(valor)
  if (!escrito) problema(`Data ${coluna} não informada`)
  const data = dataDaCelula(valor)
  if (!data) problema(`Data ${coluna} inválida: ${escrito} (use dd/mm/aaaa)`)
  return data
}

/** As datas do dia da semana entre De e Até, a primeira e a última. */
function datasDaSerie(linha: LinhaDaSerie): { primeira: string; ultima: string } | null {
  let primeira = linha.de
  while (primeira <= linha.ate && diaDaSemana(primeira) !== linha.dia) primeira = somarDias(primeira, 1)
  if (primeira > linha.ate) return null
  let ultima = primeira
  while (somarDias(ultima, 7) <= linha.ate) ultima = somarDias(ultima, 7)
  return { primeira, ultima }
}

/** A sala, as faixas e as datas da série, conferidas no semestre da importação. */
async function pedidoDaLinha(db: Executor, linha: LinhaDaSerie, semestre: SemestreDaImportacao) {
  const [sala] = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, linha.sala))
  if (!sala) problema(`Sala ${linha.sala} não cadastrada`)
  const turnos = await db.select({ id: schema.turno.id, nome: schema.turno.nome }).from(schema.turno)
  const turno = turnos.find((t) => normalizarTitulo(t.nome) === normalizarTitulo(linha.turno))
  if (!turno) {
    const nomes = turnos.map((t) => t.nome)
    problema(`Turno inválido: ${linha.turno} (use ${nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} ou ${nomes.at(-1)}` : nomes[0]})`)
  }

  const faixas = await lerFaixas(db, { semestreId: semestre.id, turnoId: turno.id })
  const faixaIds = linha.aulas.map((o) => faixas.find((f) => f.ordem === o)?.id)
  if (faixaIds.some((id) => id === undefined)) {
    const turnoNoTexto = turno.nome.toLocaleLowerCase("pt-BR")
    problema(`Aulas fora das faixas de horário da ${turnoNoTexto} no semestre ${semestre.codigo}: a ${turnoNoTexto} tem ${faixas.length} aulas`)
  }

  if (linha.de > linha.ate) problema("A data De vem depois da data Até")
  if (linha.de < semestre.inicio || linha.ate > semestre.fim) {
    problema(`As datas ficam fora do semestre ${semestre.codigo} (${emBr(semestre.inicio)} a ${emBr(semestre.fim)})`)
  }
  const datas = datasDaSerie(linha)
  if (!datas) problema(`${NENHUM_DIA[linha.dia]} entre ${emBr(linha.de)} e ${emBr(linha.ate)}`)
  if (datas.primeira < hoje()) {
    problema(`A série começaria em ${emBr(datas.primeira)}, que já passou: as datas passadas são só para consulta (RN56). Comece a série de hoje em diante`)
  }
  return {
    salaId: sala.id,
    faixaIds: faixaIds as number[],
    quando: { repeticao: "toda_semana" as const, de: datas.primeira, ate: datas.ultima },
  }
}

/** As datas com uso, cada uma com o que a ocupa: "14/10 (911C · Física)". */
function datasComUso(datas: disponibilidade.DataDaPrevia[]) {
  return datas.map((d) => `${diaEMes(d.data)} (${[...new Set(d.conflitos.map((c) => c.descricao))].join(", ")})`).join(", ")
}

export const importacaoDeReservasRecorrentes: Importacao<LinhaDaSerie> = {
  cadastro: "reservas-recorrentes",
  arquivo: "modelo_reservas_recorrentes.xlsx",
  chave: null,
  instrucoes: (_ctx, semestre) => [
    `Uma linha por série: a mesma sala, no mesmo dia da semana e nas mesmas aulas, toda semana entre as datas De e Até, dentro do semestre ${semestre!.codigo} (${emBr(semestre!.inicio)} a ${emBr(semestre!.fim)}).`,
    "As datas da série em que a sala já tem uso nessas aulas (aula, uso fixo, reserva ou indisponibilidade) ficam de fora e aparecem na conferência (RF078). Os dias sem aula entram normalmente (RN58).",
    "Participantes acima das cadeiras da sala aparecem na conferência; gravar a linha confirma a reserva acima da capacidade (RN39).",
    "Datas passadas não recebem reserva (RN56). Reimportar a mesma série não a duplica: ela aparece como sem mudança.",
  ],
  campos: {
    salaId: "Sala",
    faixaIds: "Aulas",
    quando: "De",
    responsavelNome: "Responsável",
    responsavelVinculo: "Vínculo",
    responsavelContato: "Contato",
    finalidade: "Finalidade",
    participantesPrevistos: "Participantes",
  },

  ler(valores) {
    const sala = texto(valores.sala).toUpperCase()
    if (!sala) problema("Sala não informada")
    const dia = opcao(valores.dia, DIAS, undefined, (t) => `Dia inválido: ${t || "vazio"} (use Segunda a Sábado)`)
    const turno = texto(valores.turno)
    if (!turno) problema("Turno não informado")
    const escritas = texto(valores.aulas)
    const aulas = ordensDasAulas(escritas)
    if (!aulas) problema(`Aulas inválidas: ${escritas || "vazio"} (use 1, 1-2 ou 1;3)`)
    const de = dataDaColuna(valores.de, "De")
    const ate = dataDaColuna(valores.ate, "Até")
    const responsavel = texto(valores.responsavel)
    if (!responsavel) problema("Responsável não informado")
    const vinculo = texto(valores.vinculo)
    if (!vinculo) problema("Vínculo do responsável não informado")
    const finalidade = opcao(valores.finalidade, FINALIDADES, undefined, (t) => `Finalidade inválida: ${t || "vazio"} (use Aula extra, Reposição, Evento ou Outra)`)
    const escritos = texto(valores.participantes)
    if (!escritos) problema("Participantes não informado")
    const participantes = typeof valores.participantes === "number" ? valores.participantes : /^\d+$/.test(escritos) ? Number(escritos) : Number.NaN
    if (!Number.isInteger(participantes) || participantes < 1 || participantes > PARTICIPANTES_MAXIMO) {
      problema(`Participantes inválido: ${escritos} (use um número inteiro maior que zero)`)
    }
    return { sala, dia, turno, aulas, de, ate, responsavel, vinculo, contato: texto(valores.contato), finalidade, participantes }
  },

  repetida(valores) {
    const partes = [valores.sala, valores.dia, valores.turno, valores.aulas, valores.de, valores.ate].map((v) => normalizarTitulo(texto(v)))
    return partes.every(Boolean) ? { chave: partes.join("|"), mensagem: "Série repetida na planilha" } : null
  },

  async aplicar(ctx, linha, semestre) {
    const pedido = await pedidoDaLinha(ctx.db, linha, semestre!)
    const previa = await previaDaReserva(ctx, { ...pedido, participantesPrevistos: linha.participantes })
    const comUso = previa.datas.filter((d) => !d.livre)

    if (comUso.length === previa.datas.length) {
      // A série que já está nas reservas, do mesmo responsável e finalidade, nas mesmas aulas: sem mudança.
      const ids = [...new Set(comUso.flatMap((d) => d.conflitos.filter((c) => c.tipo === "reserva").map((c) => c.referenciaId)))]
      const reservas = ids.length
        ? await ctx.db
            .select({ id: schema.reserva.id, responsavel: schema.reserva.responsavelNome, finalidade: schema.reserva.finalidade })
            .from(schema.reserva)
            .where(inArray(schema.reserva.id, ids))
        : []
      const mesma = new Set(
        reservas.filter((r) => chaveDoNome(r.responsavel) === chaveDoNome(linha.responsavel) && r.finalidade === linha.finalidade).map((r) => r.id),
      )
      const jaReservada = (d: disponibilidade.DataDaPrevia) =>
        pedido.faixaIds.every((f) => d.conflitos.some((c) => c.faixa.id === f && c.tipo === "reserva" && mesma.has(c.referenciaId)))
      if (comUso.some(jaReservada)) return { acao: "sem_mudanca", nota: "A série já está nas reservas." }
      problema(
        `${comUso.length === 1 ? "A única data da série tem" : `Todas as ${comUso.length} datas da série têm`} uso nessas aulas: ${datasComUso(comUso)} (RN31)`,
      )
    }

    const gravadas = await registrarReserva(ctx, {
      ...pedido,
      retirar: comUso.map((d) => d.data),
      responsavelNome: linha.responsavel,
      responsavelVinculo: linha.vinculo,
      responsavelContato: linha.contato || null,
      finalidade: linha.finalidade,
      participantesPrevistos: linha.participantes,
      // A prévia da importação mostrou o aviso na linha; gravá-la é a confirmação (RN39).
      confirmarCapacidade: true,
    })

    const n = gravadas.reservas.length
    const notas = [gravadas.serie ? `${gravadas.serie.rotulo}: ${n} datas` : `Só em ${emBr(gravadas.reservas[0].data)}`]
    if (comUso.length) {
      notas.push(`${comUso.length === 1 ? "1 data com uso fica" : `${comUso.length} datas com uso ficam`} de fora: ${datasComUso(comUso)}`)
    }
    const { capacidade } = previa
    if (capacidade.situacao === "acima") {
      notas.push(
        `${capacidade.participantes} participantes para ${capacidade.capacidade} cadeiras na ${previa.sala.codigo}: gravar a linha confirma a reserva acima da capacidade (RN39)`,
      )
    }
    // Os outros avisos da prévia: a sala sem a capacidade da vistoria e os dias sem aula.
    notas.push(...previa.avisos.filter((a) => !a.includes("(RN39)")).map((a) => a.replace(/\.$/, "")))
    return { acao: "inclui", nota: notas.join("; ") }
  },
}

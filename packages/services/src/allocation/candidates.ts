/**
 * Avaliação das salas para uma turma ou uma aula: livre nas faixas, bloco,
 * capacidade, sobra, destinação, sala anterior, defeitos e impedimentos
 * (RF043 a RF047, RF052, RF053; RN26, RN28 a RN30). Só lê o banco (RN18).
 */
import { capacidadeDasSalas, defeitosDasSalas, type Executor, schema, type UsoDaSala, usosDaSala, usosDasSalas } from "@aloca/database"
import { alocacao as c } from "@aloca/contracts"
import { and, eq, gt, gte, inArray, lte } from "drizzle-orm"

/** "segunda-feira, 1ª e 2ª aulas da manhã" */
export function quandoDaAula(aula: Pick<c.AulaDaTurma, "diaSemana" | "faixas">): string {
  const ordens = aula.faixas.map((f) => `${f.ordem}ª`)
  const lista = ordens.length > 1 ? `${ordens.slice(0, -1).join(", ")} e ${ordens.at(-1)}` : (ordens[0] ?? "")
  const turno = aula.faixas[0]?.turno.toLowerCase() ?? ""
  return `${c.ROTULO_DO_DIA[aula.diaSemana]}, ${lista} ${ordens.length > 1 ? "aulas" : "aula"} da ${turno}`
}


/** Dia da semana de uma data `aaaa-mm-dd`: 1 é segunda, 7 é domingo. */
export function diaDaSemana(data: string) {
  const dia = new Date(`${data}T00:00:00Z`).getUTCDay()
  return dia === 0 ? 7 : dia
}

/** Uma aula semanal que precisa de sala no período. */
export interface AulaNoPeriodo {
  id: number
  diaSemana: number
  faixaIds: number[]
  de: string
  ate: string
}

/** Os usos que impedem a aula na sala, dentre os usos já lidos da sala (RN31). */
export function conflitosDaAula(usos: UsoDaSala[], aula: AulaNoPeriodo): UsoDaSala[] {
  const faixas = new Set(aula.faixaIds)
  return usos.filter(
    (u) =>
      u.data >= aula.de &&
      u.data <= aula.ate &&
      faixas.has(u.faixaHorarioId) &&
      diaDaSemana(u.data) === aula.diaSemana &&
      !(u.tipo === "aula" && u.referenciaId === aula.id),
  )
}

/** Os usos da sala no período de todas as aulas, numa consulta só. */
export async function usosParaAsAulas(db: Executor, salaId: number, aulas: AulaNoPeriodo[]) {
  if (aulas.length === 0) return []
  const de = aulas.reduce((m, a) => (a.de < m ? a.de : m), aulas[0].de)
  const ate = aulas.reduce((m, a) => (a.ate > m ? a.ate : m), aulas[0].ate)
  return de > ate ? [] : usosDaSala(db, salaId, de, ate)
}

/** Itens funcionando na vistoria que deu a capacidade de cada sala (RF045, RF070). */
export async function itensFuncionando(db: Executor, salaIds: number[]) {
  const capacidades = await capacidadeDasSalas(db, salaIds)
  const vistoriaIds = capacidades.flatMap((cap) => (cap.vistoriaId ? [cap.vistoriaId] : []))
  const porSala = new Map<number, Set<string>>()
  if (vistoriaIds.length === 0) return { capacidades, porSala }
  const linhas = await db
    .select({ vistoriaId: schema.itemVistoriado.vistoriaId, nome: schema.itemVistoria.nome })
    .from(schema.itemVistoriado)
    .innerJoin(schema.itemVistoria, eq(schema.itemVistoria.id, schema.itemVistoriado.itemVistoriaId))
    .where(
      and(
        inArray(schema.itemVistoriado.vistoriaId, vistoriaIds),
        gt(schema.itemVistoriado.totalPresente, 0),
        eq(schema.itemVistoriado.comProblema, 0),
      ),
    )
  for (const cap of capacidades) {
    porSala.set(cap.salaId, new Set(linhas.filter((l) => l.vistoriaId === cap.vistoriaId).map((l) => l.nome.toLowerCase())))
  }
  return { capacidades, porSala }
}

/** O motivo da posição quando o curso não tem bloco de referência: nenhuma sala é do bloco nem fora dele (RF007). */
export const SEM_BLOCO_DO_CURSO = "bloco de referência do curso não informado"

/** O aviso das sugestões quando o curso não tem bloco de referência (RF007). */
export function avisosDoCurso(curso: { nome: string; blocoReferenciaId: number | null }): string[] {
  if (curso.blocoReferenciaId !== null) return []
  return [
    `O curso ${curso.nome} não tem bloco de referência: a ordem das salas não considera o bloco. Informe o bloco de referência em Cadastros, na aba Cursos.`,
  ]
}

export interface PedidoDeAvaliacao {
  semestreId: number
  turnoId: number
  cursoId: number
  blocoReferenciaId: number | null
  quantidade: number | null
  /** As aulas, uma entrada por trecho; nas sugestões, a aula conta uma vez, pelo id. */
  aulas: AulaNoPeriodo[]
  /** O período das aulas, para conferir indisponibilidade. */
  periodo: { de: string; ate: string }
  filtros: { blocoId?: number; capacidadeMinima?: number; itens: string[] }
  /** Salas que não entram na lista, como a sala atual da turma. */
  exceto?: number[]
  /** Salas usadas antes pela turma ou pela turma de origem (RF047). */
  anteriores?: Set<number>
  /** Só salas convencionais, como nas sugestões da sala de referência. */
  soConvencionais?: boolean
  /** No encaixe, `livres` conta faixas; nas sugestões, aulas. */
  contarPor: "aula" | "faixa"
}

/**
 * Avalia as salas ativas e devolve as candidatas na ordem do protótipo: as que
 * podem ser sugeridas primeiro; depois, livre em todas as faixas, do bloco do
 * curso, com capacidade suficiente, sem sobra e com a capacidade mais perto da
 * quantidade (RN29).
 */
export async function avaliarSalas(db: Executor, pedido: PedidoDeAvaliacao): Promise<c.SalaCandidata[]> {
  const { sala, bloco } = schema
  const salas = (
    await db
      .select({ id: sala.id, codigo: sala.codigo, tipo: sala.tipo, blocoId: bloco.id, blocoSigla: bloco.sigla })
      .from(sala)
      .innerJoin(bloco, eq(bloco.id, sala.blocoId))
      .where(eq(sala.situacao, "ativa"))
  ).filter(
    (s) =>
      !(pedido.exceto ?? []).includes(s.id) &&
      (!pedido.soConvencionais || s.tipo === "convencional") &&
      (!pedido.filtros.blocoId || s.blocoId === pedido.filtros.blocoId),
  )
  if (salas.length === 0) return []
  const ids = salas.map((s) => s.id)

  const [{ capacidades, porSala: itens }, defeitos, [config], fixos, destinacoes, indisponiveis] = await Promise.all([
    itensFuncionando(db, ids),
    defeitosDasSalas(db, ids),
    db.select().from(schema.configuracao),
    db
      .select({ salaId: schema.usoFixo.salaId, atividade: schema.usoFixo.atividade })
      .from(schema.usoFixo)
      .where(and(eq(schema.usoFixo.semestreId, pedido.semestreId), eq(schema.usoFixo.turnoId, pedido.turnoId))),
    db
      .select({ salaId: schema.destinacao.salaId, cursoId: schema.destinacao.cursoId, curso: schema.curso.nome })
      .from(schema.destinacao)
      .innerJoin(schema.curso, eq(schema.curso.id, schema.destinacao.cursoId))
      .where(and(eq(schema.destinacao.semestreId, pedido.semestreId), eq(schema.destinacao.turnoId, pedido.turnoId))),
    db
      .select()
      .from(schema.indisponibilidadeSala)
      .where(and(lte(schema.indisponibilidadeSala.de, pedido.periodo.ate), gte(schema.indisponibilidadeSala.ate, pedido.periodo.de))),
  ])
  const limiteSobra = config?.limiteSobraCadeiras ?? 0.5
  const quantidade = pedido.quantidade
  const itensPedidos = pedido.filtros.itens.map((i) => i.toLowerCase())

  // Os usos de todas as salas no período das aulas, numa consulta só, e não uma por sala (RNF017).
  const periodo = pedido.aulas.length
    ? {
        de: pedido.aulas.reduce((m, a) => (a.de < m ? a.de : m), pedido.aulas[0].de),
        ate: pedido.aulas.reduce((m, a) => (a.ate > m ? a.ate : m), pedido.aulas[0].ate),
      }
    : null
  const usosPorSala = periodo && periodo.de <= periodo.ate ? await usosDasSalas(db, ids, periodo.de, periodo.ate) : new Map<number, UsoDaSala[]>()

  const candidatas: c.SalaCandidata[] = []
  for (const s of salas) {
    const capacidade = capacidades.find((cap) => cap.salaId === s.id)?.capacidade ?? null
    if (pedido.filtros.capacidadeMinima && (capacidade ?? 0) < pedido.filtros.capacidadeMinima) continue
    if (itensPedidos.some((item) => !itens.get(s.id)?.has(item))) continue

    const usos = usosPorSala.get(s.id) ?? []
    const conflitosPorAula = pedido.aulas.map((a) => conflitosDaAula(usos, a))
    // Uma aula pode vir em mais de um trecho, com o mesmo id: ela é livre se for livre em todos.
    const livrePorAula = new Map<number, boolean>()
    pedido.aulas.forEach((a, i) => livrePorAula.set(a.id, (livrePorAula.get(a.id) ?? true) && conflitosPorAula[i].length === 0))
    const total = pedido.contarPor === "aula" ? livrePorAula.size : pedido.aulas.reduce((t, a) => t + a.faixaIds.length, 0)
    const livres =
      pedido.contarPor === "aula"
        ? [...livrePorAula.values()].filter(Boolean).length
        : pedido.aulas.reduce((t, a, i) => t + a.faixaIds.filter((f) => !conflitosPorAula[i].some((u) => u.faixaHorarioId === f)).length, 0)

    const impedimentos: string[] = []
    const fixo = fixos.find((f) => f.salaId === s.id)
    if (fixo) impedimentos.push(`uso fixo no turno: ${fixo.atividade}`)
    const destinacao = destinacoes.find((d) => d.salaId === s.id)
    if (destinacao && destinacao.cursoId !== pedido.cursoId) impedimentos.push(`destinada a ${destinacao.curso}`)
    const indisponivel = indisponiveis.find((i) => i.salaId === s.id)
    if (indisponivel) {
      const br = (d: string) => d.split("-").reverse().join("/")
      impedimentos.push(`indisponível de ${br(indisponivel.de)} a ${br(indisponivel.ate)}`)
    }
    if (total > 0 && livres === 0) impedimentos.push("sem nenhuma faixa de horário livre")

    const doBloco = pedido.blocoReferenciaId === s.blocoId
    const cabe = capacidade !== null && quantidade !== null && capacidade >= quantidade
    const sobra = capacidade !== null && quantidade !== null && quantidade < limiteSobra * capacidade
    const destinada = Boolean(destinacao && destinacao.cursoId === pedido.cursoId)
    const anterior = pedido.anteriores?.has(s.id) ?? false

    const motivo = [
      livres === total ? "livre em todas as faixas" : `livre em ${livres} de ${total} ${pedido.contarPor === "aula" ? "aulas" : "faixas"}`,
      pedido.blocoReferenciaId === null ? SEM_BLOCO_DO_CURSO : doBloco ? "do bloco do curso" : "fora do bloco do curso",
      capacidade === null
        ? "capacidade desconhecida"
        : quantidade === null
          ? "quantidade de alunos desconhecida"
          : cabe
            ? `cabe ${quantidade} em ${capacidade} cadeiras`
            : `${quantidade} alunos para ${capacidade} cadeiras`,
      ...(sobra ? ["sobra de cadeiras"] : []),
      ...(destinada ? ["destinada ao curso"] : []),
      ...(anterior ? ["sala anterior"] : []),
    ]

    candidatas.push({
      sala: { id: s.id, codigo: s.codigo, bloco: { id: s.blocoId, sigla: s.blocoSigla }, tipo: s.tipo, capacidade },
      livres,
      total,
      doBloco,
      cabe,
      sobra,
      destinada,
      anterior,
      defeitos: defeitos.filter((d) => d.salaId === s.id).map((d) => d.item),
      impedimentos,
      motivo,
    })
  }

  const distancia = (x: c.SalaCandidata) => Math.abs((x.sala.capacidade ?? 99) - (quantidade ?? 0))
  return candidatas.sort(
    (a, b) =>
      Number(a.impedimentos.length > 0) - Number(b.impedimentos.length > 0) ||
      Number(b.livres === b.total) - Number(a.livres === a.total) ||
      Number(b.anterior) - Number(a.anterior) ||
      Number(b.destinada) - Number(a.destinada) ||
      Number(b.doBloco) - Number(a.doBloco) ||
      Number(b.cabe) - Number(a.cabe) ||
      Number(a.sobra) - Number(b.sobra) ||
      distancia(a) - distancia(b) ||
      a.sala.codigo.localeCompare(b.sala.codigo),
  )
}

/** A situação da capacidade para a quantidade, e se a gravação pede confirmação (RN25). */
export function capacidadeDaPrevia(quantidade: number | null, capacidade: number | null): { capacidade: c.CapacidadeNaPrevia; precisaConfirmar: boolean } {
  const situacao = quantidade === null || capacidade === null ? "desconhecida" : quantidade > capacidade ? "acima" : "cabe"
  return { capacidade: { quantidade, capacidade, situacao }, precisaConfirmar: situacao !== "cabe" }
}

export function mensagemDeCapacidade(cap: c.CapacidadeNaPrevia, codigo: string) {
  if (cap.quantidade === null) return `A quantidade de alunos é desconhecida. Confirme para gravar a ${codigo} mesmo assim.`
  if (cap.capacidade === null) return `A ${codigo} ainda não tem a capacidade da vistoria. Confirme para gravar mesmo assim.`
  return `São ${cap.quantidade} alunos para ${cap.capacidade} cadeiras na ${codigo}. Confirme para gravar acima da capacidade.`
}

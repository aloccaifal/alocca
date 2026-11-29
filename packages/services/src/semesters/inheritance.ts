/**
 * Herança do semestre anterior (UC02; RF060, RF061; decisão 9 do domínio).
 *
 * Nada entra sozinho: a prévia mostra registro por registro o que existe no
 * semestre anterior, e o que não pode entrar (sala desativada, sala
 * indisponível, sala já tomada) aparece com o motivo. Só o que foi escolhido e
 * continua valendo é gravado. A vistoria herdada entra como rascunho: só vale
 * depois de concluída (estados da vistoria).
 */
import {
  capacidadeDasSalas,
  comAutor,
  type Executor,
  quantidadeConsideradaDasTurmas,
  schema,
  type Transacao,
  travarSalas,
} from "@aloca/database"
import { semestres as c } from "@aloca/contracts"
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm"

import { RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { travarTurma } from "../allocation/classes"
import { gravarSala, lerSala } from "../allocation/reference-room"
import { lerSemestre } from "./semesters"

type Semestre = typeof schema.semestre.$inferSelect

/** Um registro herdável, com o que é preciso para gravá-lo no novo semestre. */
interface Candidato extends Omit<c.RegistroHerdavel, "aviso"> {
  aviso?: string | null
  /** A sala do registro, travada na gravação. */
  salaId: number
  /** Sala e turno que o registro ocupa, para o choque entre os escolhidos. */
  ocupa: string | null
  /** A turma do novo semestre que o registro muda, travada antes das salas. */
  turmaId?: number
  gravar: (tx: Transacao, destino: Semestre, usuarioId: number) => Promise<void>
}

const dataBr = (data: string | null) => (data ? data.split("-").reverse().join("/") : "data não informada")

/** Os semestres anteriores ao destino, do mais recente ao mais antigo. */
async function anterioresA(db: Executor, destino: Semestre) {
  const semestres = await db.select().from(schema.semestre)
  return semestres
    .filter((s) => c.indiceDoSemestre(s.codigo) < c.indiceDoSemestre(destino.codigo))
    .sort((a, b) => c.indiceDoSemestre(b.codigo) - c.indiceDoSemestre(a.codigo))
}

/** O semestre escolhido como origem, ou o imediatamente anterior ao destino. */
async function origemDe(db: Executor, destino: Semestre, origemId?: number) {
  const anteriores = await anterioresA(db, destino)
  if (origemId !== undefined) {
    const escolhida = anteriores.find((s) => s.id === origemId)
    if (!escolhida) throw new RegraRecusada(`A herança vem de um semestre anterior ao ${destino.codigo}.`)
    return { origem: escolhida, anteriores }
  }
  const origem = anteriores.find((s) => c.indiceDoSemestre(s.codigo) === c.indiceDoSemestre(destino.codigo) - 1)
  if (!origem) throw new RegraRecusada(`Não há semestre anterior ao ${destino.codigo} para herdar.`)
  return { origem, anteriores }
}

async function conferirDestino(db: Executor, semestreId: number) {
  const destino = await lerSemestre(db, semestreId)
  if (destino.situacao !== "em_preparacao") {
    throw new RegraRecusada(`Só o semestre em preparação recebe a herança; o ${destino.codigo} não está em preparação.`)
  }
  return destino
}

async function candidatos(db: Executor, origem: Semestre, destino: Semestre): Promise<Candidato[]> {
  const { sala, turno, usoFixo, destinacao, curso, vistoria, itemVistoriado, indisponibilidadeSala } = schema

  // Salas indisponíveis em algum dia do novo semestre.
  const indisponiveis = new Set(
    (
      await db
        .select({ salaId: indisponibilidadeSala.salaId })
        .from(indisponibilidadeSala)
        .where(and(lte(indisponibilidadeSala.de, destino.fim), gte(indisponibilidadeSala.ate, destino.inicio)))
    ).map((i) => i.salaId),
  )
  const motivoDaSala = (s: { id: number; situacao: string }) =>
    s.situacao !== "ativa"
      ? "Sala desativada ou ausente do cadastro."
      : indisponiveis.has(s.id)
        ? "Sala indisponível nas datas do novo semestre."
        : null

  const [fixos, fixosNoDestino, destinacoes, destinacoesNoDestino, vistorias, vistoriasNoDestino] = await Promise.all([
    db
      .select({ uso: usoFixo, sala: { id: sala.id, codigo: sala.codigo, situacao: sala.situacao }, turno: turno.nome })
      .from(usoFixo)
      .innerJoin(sala, eq(sala.id, usoFixo.salaId))
      .innerJoin(turno, eq(turno.id, usoFixo.turnoId))
      .where(eq(usoFixo.semestreId, origem.id)),
    db.select({ salaId: usoFixo.salaId, turnoId: usoFixo.turnoId }).from(usoFixo).where(eq(usoFixo.semestreId, destino.id)),
    db
      .select({
        destinacao,
        sala: { id: sala.id, codigo: sala.codigo, situacao: sala.situacao },
        turno: turno.nome,
        curso: { nome: curso.nome, situacao: curso.situacao },
      })
      .from(destinacao)
      .innerJoin(sala, eq(sala.id, destinacao.salaId))
      .innerJoin(turno, eq(turno.id, destinacao.turnoId))
      .innerJoin(curso, eq(curso.id, destinacao.cursoId))
      .where(eq(destinacao.semestreId, origem.id)),
    db
      .select({ salaId: destinacao.salaId, turnoId: destinacao.turnoId })
      .from(destinacao)
      .where(eq(destinacao.semestreId, destino.id)),
    db
      .select({ vistoria, sala: { id: sala.id, codigo: sala.codigo, situacao: sala.situacao } })
      .from(vistoria)
      .innerJoin(sala, eq(sala.id, vistoria.salaId))
      .where(and(eq(vistoria.semestreId, origem.id), eq(vistoria.situacao, "concluida"))),
    db.select({ salaId: vistoria.salaId }).from(vistoria).where(eq(vistoria.semestreId, destino.id)),
  ])
  const itensDasVistorias = vistorias.length
    ? await db
        .select()
        .from(itemVistoriado)
        .where(inArray(itemVistoriado.vistoriaId, vistorias.map((v) => v.vistoria.id)))
    : []

  // Uso fixo e destinação na mesma sala e turno disputam o lugar: o que o novo semestre
  // já tem bloqueia os dois grupos.
  const ocupadasNoDestino = new Map<string, string>([
    ...fixosNoDestino.map((f) => [`${f.salaId}|${f.turnoId}`, "A sala já tem uso fixo neste turno do novo semestre."] as const),
    ...destinacoesNoDestino.map((d) => [`${d.salaId}|${d.turnoId}`, "A sala já tem destinação neste turno do novo semestre."] as const),
  ])

  const lista: Candidato[] = []
  for (const { uso, sala: s, turno: nomeDoTurno } of fixos) {
    lista.push({
      chave: `uso_fixo:${uso.id}`,
      grupo: "usos_fixos",
      descricao: `${s.codigo} · ${nomeDoTurno} · ${uso.atividade}`,
      motivo: motivoDaSala(s) ?? ocupadasNoDestino.get(`${s.id}|${uso.turnoId}`) ?? null,
      salaId: s.id,
      ocupa: `${s.id}|${uso.turnoId}`,
      gravar: async (tx, novo) => {
        await tx.insert(usoFixo).values({ semestreId: novo.id, salaId: s.id, turnoId: uso.turnoId, atividade: uso.atividade })
      },
    })
  }
  for (const { destinacao: d, sala: s, turno: nomeDoTurno, curso: cursoDestinado } of destinacoes) {
    lista.push({
      chave: `destinacao:${d.id}`,
      grupo: "destinacoes",
      descricao: `${s.codigo} · ${nomeDoTurno} · ${cursoDestinado.nome}`,
      motivo:
        motivoDaSala(s) ??
        (cursoDestinado.situacao !== "ativo" ? "O curso está desativado." : (ocupadasNoDestino.get(`${s.id}|${d.turnoId}`) ?? null)),
      salaId: s.id,
      ocupa: `${s.id}|${d.turnoId}`,
      gravar: async (tx, novo) => {
        await tx.insert(destinacao).values({ semestreId: novo.id, salaId: s.id, turnoId: d.turnoId, cursoId: d.cursoId })
      },
    })
  }
  for (const { vistoria: v, sala: s } of vistorias) {
    const jaTem = vistoriasNoDestino.some((x) => x.salaId === s.id)
    const cadeiras = v.cadeirasEmCondicoes == null ? "cadeiras não informadas" : `${v.cadeirasEmCondicoes} cadeiras`
    lista.push({
      chave: `vistoria:${v.id}`,
      grupo: "vistorias",
      descricao: `${s.codigo} · ${cadeiras} · vistoria de ${dataBr(v.data)}`,
      motivo: s.situacao !== "ativa" ? "Sala desativada ou ausente do cadastro." : jaTem ? "A sala já tem vistoria no novo semestre." : null,
      salaId: s.id,
      ocupa: null,
      gravar: async (tx, novo) => {
        const [nova] = await tx
          .insert(vistoria)
          .values({
            salaId: s.id,
            semestreId: novo.id,
            situacao: "rascunho",
            cadeirasPresentes: v.cadeirasPresentes,
            cadeirasComProblema: v.cadeirasComProblema,
            cadeirasNaoVerificadas: v.cadeirasNaoVerificadas,
            observacoes: v.observacoes,
          })
          .returning({ id: vistoria.id })
        const itens = itensDasVistorias.filter((i) => i.vistoriaId === v.id)
        if (itens.length) {
          await tx.insert(itemVistoriado).values(
            itens.map((i) => ({
              vistoriaId: nova.id,
              itemVistoriaId: i.itemVistoriaId,
              totalPresente: i.totalPresente,
              comProblema: i.comProblema,
              naoVerificados: i.naoVerificados,
              problema: i.problema,
            })),
          )
        }
      },
    })
  }
  // Salas de referência do técnico integrado, só dentro do mesmo ano letivo (RN22):
  // a turma de mesmo nome do 2º semestre recebe a sala que tinha no 1º.
  const [ano] = await db
    .select()
    .from(schema.anoLetivoTecnico)
    .where(and(eq(schema.anoLetivoTecnico.primeiroSemestreId, origem.id), eq(schema.anoLetivoTecnico.segundoSemestreId, destino.id)))
  if (ano) {
    const { turma, curso } = schema
    const [daOrigem, doDestino, turnos] = await Promise.all([
      db
        .select({ turma, sala: { id: sala.id, codigo: sala.codigo, situacao: sala.situacao } })
        .from(turma)
        .innerJoin(curso, eq(curso.id, turma.cursoId))
        .innerJoin(sala, eq(sala.id, turma.salaReferenciaId))
        .where(and(eq(turma.semestreId, origem.id), eq(curso.nivel, "tecnico_integrado"))),
      db.select().from(turma).where(eq(turma.semestreId, destino.id)),
      db.select({ id: turno.id, nome: turno.nome }).from(turno),
    ])
    const [quantidades, capacidades] = await Promise.all([
      doDestino.length ? quantidadeConsideradaDasTurmas(db, doDestino.map((d) => d.id)) : Promise.resolve([]),
      daOrigem.length ? capacidadeDasSalas(db, daOrigem.map((o) => o.sala.id)) : Promise.resolve([]),
    ])
    for (const { turma: t, sala: s } of daOrigem) {
      const mesma = doDestino.find((d) => d.nome.toLowerCase() === t.nome.toLowerCase())
      // A sala fica ocupada no turno da turma do novo semestre, que pode não ser o do 1º.
      const turnoId = (mesma ?? t).turnoId
      const ocupa = `${s.id}|${turnoId}`
      const motivo =
        motivoDaSala(s) ??
        (!mesma
          ? "A turma ainda não está no novo semestre. Importe o horário antes."
          : mesma.salaReferenciaId
            ? "A turma já tem sala de referência no novo semestre."
            : (ocupadasNoDestino.get(ocupa) ?? null))
      lista.push({
        chave: `sala_referencia:${t.id}`,
        grupo: "salas_de_referencia",
        descricao: `${t.nome} · ${turnos.find((x) => x.id === turnoId)?.nome ?? ""} → ${s.codigo}`,
        motivo,
        aviso:
          mesma && !motivo
            ? avisoDeCapacidade(
                mesma.nome,
                s.codigo,
                quantidades.find((q) => q.turmaId === mesma.id)?.quantidadeConsiderada ?? null,
                capacidades.find((cap) => cap.salaId === s.id)?.capacidade ?? null,
              )
            : null,
        salaId: s.id,
        ocupa,
        turmaId: mesma?.id,
        gravar: async (tx, novo, usuarioId) => {
          if (!mesma) return
          await gravarSala(tx, mesma, novo, novo.inicio, await lerSala(tx, s.id), usuarioId)
        },
      })
    }
  }
  return lista
}

/**
 * O aviso de capacidade da sala herdada (RN25). A herança não pede a
 * confirmação à parte: o servidor escolhe o registro vendo o aviso na prévia.
 */
function avisoDeCapacidade(turma: string, codigo: string, quantidade: number | null, capacidade: number | null) {
  if (quantidade === null) return `A ${turma} ainda não tem quantidade de alunos: confira se ela cabe na ${codigo} (RN25).`
  if (capacidade === null) return `A ${codigo} ainda não tem a capacidade da vistoria (RN25).`
  return quantidade > capacidade ? `São ${quantidade} alunos da ${turma} para ${capacidade} cadeiras na ${codigo} (RN25).` : null
}

/**
 * A escolha confirma só o aviso que o servidor viu (RN25): o aviso novo ou
 * diferente, com a quantidade ou a capacidade de agora, deixa o registro de fora.
 */
function avisoNaoVisto(registro: Candidato, avisosVistos: Record<string, string>) {
  return registro.aviso && avisosVistos[registro.chave] !== registro.aviso
    ? `A prévia não mostrou este aviso: ${registro.aviso} A sala não entrou: aloque-a na turma pela alocação, se ainda valer.`
    : null
}

const semFuncoes = ({ chave, grupo, descricao, motivo, aviso }: Candidato): c.RegistroHerdavel => ({
  chave,
  grupo,
  descricao,
  motivo,
  aviso: aviso ?? null,
})

/** O que o semestre anterior tem para herdar, cada registro com o motivo de não poder entrar. */
export const previaDaHeranca = consulta({
  area: "semestres",
  entrada: c.previaDaHeranca,
  async executar(ctx, { semestreId, origemId }): Promise<c.PreviaDaHeranca> {
    const destino = await conferirDestino(ctx.db, semestreId)
    const { origem, anteriores } = await origemDe(ctx.db, destino, origemId)
    return {
      origem: { id: origem.id, codigo: origem.codigo },
      origens: anteriores.map((s) => ({ id: s.id, codigo: s.codigo })),
      destino: { id: destino.id, codigo: destino.codigo },
      registros: (await candidatos(ctx.db, origem, destino)).map(semFuncoes),
    }
  },
})

/**
 * Confirma a preparação: grava os registros escolhidos que continuam valendo e
 * marca a herança como aplicada. Dois escolhidos na mesma sala e turno: entra o
 * primeiro, o outro fica de fora com o motivo. O que já não pode entrar não toma
 * a sala e o turno de outro escolhido.
 */
export const herdarDoSemestreAnterior = alteracao({
  area: "semestres",
  entrada: c.herdar,
  async executar(ctx, { semestreId, origemId, escolhidos, avisosVistos }): Promise<c.ResultadoDaHeranca> {
    const destino = await conferirDestino(ctx.db, semestreId)
    if (destino.herancaAplicadaEm) throw new RegraRecusada("A preparação deste semestre já foi confirmada.")
    const { origem } = await origemDe(ctx.db, destino, origemId)
    const porChave = new Map((await candidatos(ctx.db, origem, destino)).map((r) => [r.chave, r]))

    const aceitos: Candidato[] = []
    const recusas: c.ResultadoDaHeranca["recusas"] = []
    const ocupadas = new Set<string>()
    for (const chave of new Set(escolhidos)) {
      const registro = porChave.get(chave)
      // O aviso não visto é conferido antes de o registro tomar a sala e o turno.
      const motivo = registro && (registro.motivo ?? avisoNaoVisto(registro, avisosVistos))
      if (!registro) {
        recusas.push({ descricao: chave, motivo: "O registro não está mais no semestre anterior." })
      } else if (motivo) {
        recusas.push({ descricao: registro.descricao, motivo })
      } else if (registro.ocupa && ocupadas.has(registro.ocupa)) {
        recusas.push({ descricao: registro.descricao, motivo: "A sala já tem outro uso escolhido neste turno." })
      } else {
        if (registro.ocupa) ocupadas.add(registro.ocupa)
        aceitos.push(registro)
      }
    }

    const gravadosNaTransacao = await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        // Marca primeiro, com a condição no próprio update: duas confirmações ao mesmo
        // tempo não gravam a herança duas vezes. A segunda não acha a linha e desfaz tudo.
        const marcados = await tx
          .update(schema.semestre)
          .set({ herancaAplicadaEm: new Date() })
          .where(
            and(
              eq(schema.semestre.id, destino.id),
              eq(schema.semestre.situacao, "em_preparacao"),
              isNull(schema.semestre.herancaAplicadaEm),
            ),
          )
          .returning()
        if (marcados.length === 0) throw new RegraRecusada("A preparação deste semestre já foi confirmada.")
        // O update travou a linha do semestre: daqui em diante, as datas dele não mudam.
        const [destinoAtual] = marcados

        // Confere de novo com as salas travadas e as datas atuais. Fica de fora, com o
        // motivo, o que mudou depois da prévia: a sala desativada ou indisponível, o
        // registro que saiu do semestre anterior e o aviso que o servidor não viu. O que
        // entra é gravado como está agora.
        // As turmas que recebem a sala de referência são travadas antes das salas, na
        // ordem das aulas e da alocação: duas gravações não esperam uma pela outra.
        for (const turmaId of [...new Set(aceitos.flatMap((a) => (a.turmaId ? [a.turmaId] : [])))].sort((a, b) => a - b)) {
          await travarTurma(tx, turmaId)
        }
        await travarSalas(tx, aceitos.map((a) => a.salaId))
        const agora = new Map((await candidatos(tx, origem, destinoAtual)).map((r) => [r.chave, r]))
        const gravados: Candidato[] = []
        for (const registro of aceitos) {
          const atual = agora.get(registro.chave)
          if (!atual) {
            recusas.push({ descricao: registro.descricao, motivo: "O registro não está mais no semestre anterior." })
            continue
          }
          if (atual.motivo) {
            recusas.push({ descricao: atual.descricao, motivo: atual.motivo })
            continue
          }
          // Só as salas e as turmas da prévia estão travadas e conferidas: o registro que passou a
          // usar outra sala, ou outra turma de mesmo nome, fica de fora, e o resto dos escolhidos
          // entra. A herança fica aplicada: o que ficou de fora é gravado à mão, se ainda valer.
          if (atual.salaId !== registro.salaId) {
            recusas.push({ descricao: atual.descricao, motivo: "A sala do registro mudou depois da prévia, e ele não entrou. Grave-o à mão, se ainda valer." })
            continue
          }
          if (atual.turmaId !== registro.turmaId) {
            recusas.push({
              descricao: atual.descricao,
              motivo: "A turma do novo semestre mudou depois da prévia, e a sala não entrou. Aloque a sala na turma pela alocação, se ainda valer.",
            })
            continue
          }
          // De novo com a turma e as salas travadas: o aviso pode ter mudado desde a conferência de cima.
          const naoVisto = avisoNaoVisto(atual, avisosVistos)
          if (naoVisto) {
            recusas.push({ descricao: atual.descricao, motivo: naoVisto })
            continue
          }
          await atual.gravar(tx, destinoAtual, ctx.usuario.id)
          gravados.push(atual)
        }
        return gravados
      },
      { detalhe: `Herança de ${origem.codigo}` },
    )

    const gravados = Object.fromEntries(c.GRUPOS_DA_HERANCA.map((g) => [g, gravadosNaTransacao.filter((a) => a.grupo === g).length]))
    return { gravados: gravados as c.ResultadoDaHeranca["gravados"], recusas }
  },
})


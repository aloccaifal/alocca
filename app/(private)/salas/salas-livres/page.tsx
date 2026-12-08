import type { cadastros, disponibilidade } from "@aloca/contracts"
import { SemPermissao } from "@aloca/services"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { buscaDaUrl, diaDaSemanaDe, periodoDaSemana } from "@/components/free-rooms/free-filters"
import { FreeRoomsPanel, type BuscaResolvida } from "@/components/free-rooms/free-rooms-panel"
import { dataDeAbertura, diaLetivo } from "@/components/calendar/calendar-logic"
import { InfoNote } from "@/components/shared/info-note"
import { Notice } from "@/components/shared/notice"
import { faixasDoTurno, lerSalasLivres } from "@/lib/livres/dados"
import { lerSemestreDaTela } from "@/lib/server/contexto"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"
import { lerBlocosComSala, lerItensDeVistoria } from "@/lib/salas/dados"
import { lerTurnosComFaixas } from "@/lib/turmas/dados"

export const metadata: Metadata = {
  title: "Salas livres",
}

type Busca = Record<string, string | string[] | undefined>

export default function FreeRoomsPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Salas livres
            <InfoNote assunto="sala livre" texto={explicacoesSalas.salaLivre} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Encontre uma sala para uma data, ou para um dia da semana em todas as datas de um
            período, e faixas de horário. Considera aulas, usos fixos, reservas, exceções e dias sem aula.
          </p>
        </div>
      </div>

      {/* O banco e o searchParams só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando a busca…</p>}>
        <Livres searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Livres({ searchParams }: { searchParams: Promise<Busca> }) {
  const url = buscaDaUrl(await searchParams)

  let turnos: cadastros.TurnoComFaixas[]
  let blocos: { id: number; sigla: string; nome: string }[]
  let itens: string[]
  let semestre: Awaited<ReturnType<typeof lerSemestreDaTela>>
  try {
    ;[turnos, blocos, itens, semestre] = await Promise.all([lerTurnosComFaixas(), lerBlocosComSala(), lerItensDeVistoria(), lerSemestreDaTela()])
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    const semCadastros = erro instanceof SemPermissao
    return (
      <Notice tom="critico" titulo={semCadastros ? "A busca precisa dos turnos e faixas de horário." : "Não deu para abrir a busca de salas livres."}>
        {paraResultado(erro).motivo}
      </Notice>
    )
  }
  if (!turnos.length) {
    return (
      <Notice tom="atencao" titulo="O semestre não tem turnos com faixas de horário.">
        Cadastre os turnos e as faixas de horário antes de procurar salas.
      </Notice>
    )
  }

  const { turno, ordens, faixaIds } = faixasDoTurno(turnos, url)
  // Fora do semestre de trabalho, a busca abre no dia letivo mais perto dele, e diz por quê.
  const abertura = dataDeAbertura(hoje(), semestre)
  const data = url.data ?? abertura.data
  // A busca por dia da semana (RF070) propõe o dia da data e o que resta do semestre.
  const periodo = periodoDaSemana(hoje(), semestre)
  const busca: BuscaResolvida = {
    ...url,
    data,
    diaSemana: url.diaSemana ?? Math.min(diaDaSemanaDe(data), 5),
    de: url.de ?? periodo.de,
    ate: url.ate ?? periodo.ate,
    turnoId: turno.id,
    faixas: ordens,
  }

  // Só a busca pedida (botão Buscar, marca na URL) vai ao serviço; fim de semana, período ao contrário e
  // busca sem faixa também não vão: a tela já diz o que fazer.
  const filtros = { faixaIds, cadeiras: busca.cadeiras, tipo: busca.tipo, blocoId: busca.blocoId, itens: busca.itens }
  const pedido =
    busca.modo === "semana"
      ? busca.de <= busca.ate
        ? { de: busca.de, ate: busca.ate, diaSemana: busca.diaSemana, ...filtros }
        : null
      : diaLetivo(busca.data)
        ? { data: busca.data, ...filtros }
        : null
  let resultado: disponibilidade.SalasLivres | null = null
  let erro: string | undefined
  if (url.enviada && pedido && faixaIds.length) {
    try {
      resultado = await lerSalasLivres(pedido)
    } catch (falha) {
      unstable_rethrow(falha)
      erro = paraResultado(falha).motivo
    }
  }

  return (
    <FreeRoomsPanel
      turnos={turnos}
      busca={busca}
      resultado={resultado}
      erro={erro}
      opcoes={{ blocos, itens }}
      aviso={url.data || busca.modo === "semana" ? undefined : (abertura.aviso ?? undefined)}
    />
  )
}

"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { cn } from "cn"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"

import { Cartao } from "@/components/salas/cartao"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  type ColunaOrdenavel,
  contarPorTipo,
  emOrdem,
  filtrarPorCursoETurno,
  filtrarPorTipo,
  faixaPaginacao,
  type FiltroNeutro,
  type Ordem,
  paginaDe,
  proximaOrdem,
  rotuloTotalPendencias,
  TODAS,
} from "./logic"
import {
  cursos,
  hrefTratar,
  pendencias,
  type TipoPendenciaId,
  rotuloDoTipo,
  tomDoTipo,
  tipos,
  turnos,
} from "./pendencias-data"

/**
 * Painel de pendências (Figma 170:2): chips por tipo, filtros de curso e turno,
 * tabela ordenável e paginação. Estado tudo local — não há URL de filtro ainda,
 * e `paginaDe` ajusta a página ao tamanho do conjunto em vez de um efeito que
 * corrige estado depois do render.
 */

/** Larguras da grade do protótipo: 259 / 455 / 214 / 92 / 107 de 1126. */
const colunas: {
  id: ColunaOrdenavel | null
  rotulo: string
  classe: string
}[] = [
  { id: "tipo", rotulo: "Tipo", classe: "w-[23%]" },
  { id: "turma", rotulo: "Turma e detalhe", classe: "w-[40%]" },
  { id: "curso", rotulo: "Curso", classe: "w-[19%]" },
  { id: "turno", rotulo: "Turno", classe: "w-[8%]" },
  { id: null, rotulo: "Ações", classe: "w-[10%]" },
]

const tamanhosPagina = [10, 25, 50]

const tomBadge: Record<"erro" | "alerta", string> = {
  erro: "bg-destructive text-white",
  alerta: "border-warning-border bg-warning-bg text-warning",
}

/** Badge do tipo na coluna Tipo: raio 6, 12px/600, sólido (erro) ou âmbar. */
function EtiquetaTipo({ tipo }: { tipo: TipoPendenciaId }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-md px-2 py-[3px] text-xs font-semibold",
        tomBadge[tomDoTipo(tipo)],
      )}
    >
      {rotuloDoTipo(tipo)}
    </Badge>
  )
}

export function PainelPendencias() {
  const [tipo, setTipo] = useState<TipoPendenciaId | FiltroNeutro>(TODAS)
  const [curso, setCurso] = useState<string>(TODAS)
  const [turno, setTurno] = useState<string>(TODAS)
  const [ordem, setOrdem] = useState<Ordem | null>(null)
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0])
  const [pagina, setPagina] = useState(1)

  /**
   * Curso e turno primeiro, e sem o chip: é o que faz o número de cada chip
   * dizer "quantas você veria se clicasse aqui", não o total eterno do semestre.
   */
  const porCursoEturno = useMemo(
    () => filtrarPorCursoETurno(pendencias, curso, turno),
    [curso, turno],
  )
  const contagens = useMemo(
    () => contarPorTipo(porCursoEturno),
    [porCursoEturno],
  )
  const filtradas = useMemo(
    () => emOrdem(filtrarPorTipo(porCursoEturno, tipo), ordem),
    [porCursoEturno, tipo, ordem],
  )
  const paginaResultado = paginaDe(filtradas, pagina, porPagina)
  const haFiltro = tipo !== TODAS || curso !== TODAS || turno !== TODAS

  const limpar = () => {
    setTipo(TODAS)
    setCurso(TODAS)
    setTurno(TODAS)
    setPagina(1)
  }

  const faixa = faixaPaginacao(paginaResultado)

  return (
    <Cartao>
      <div className="flex flex-col gap-4 px-6 pt-5 pb-4">
        <ToggleGroup
          type="single"
          value={tipo}
          onValueChange={(v) => {
            setTipo((v as TipoPendenciaId) || TODAS)
            setPagina(1)
          }}
          aria-label="Filtrar por tipo de pendência"
          /*
            spacing={0} — o default — faz o vendored jogar
            data-[spacing=0]:rounded-none nos itens, que é a regra do controle
            segmentado: cantos internos quadrados, externos em rounded-md. Ela
            tem um seletor de atributo a mais que .rounded-full, então ganha da
            pílula do protótipo por especificidade. Dar um espaçamento real tira
            o data-spacing="0" da frente e as pílulas acontecem sozinhas.
          */
          spacing={1.5}
          className="flex-wrap"
        >
          <ChipFiltro
            id={TODAS}
            rotulo="Todas"
            quantidade={porCursoEturno.length}
            ativo={tipo === TODAS}
          />
          {tipos.map((t) => (
            <ChipFiltro
              key={t.id}
              id={t.id}
              rotulo={t.rotulo}
              quantidade={contagens[t.id]}
              ponto={t.tom}
              ativo={tipo === t.id}
            />
          ))}
        </ToggleGroup>

        <div className="flex flex-wrap items-center gap-3">
          <FiltroOpcoes
            rotulo="Filtrar por curso"
            legenda="Todos os cursos"
            valor={curso}
            opcoes={cursos}
            onChange={(v) => {
              setCurso(v)
              setPagina(1)
            }}
          />

          <FiltroOpcoes
            rotulo="Filtrar por turno"
            legenda="Todos os turnos"
            valor={turno}
            opcoes={turnos}
            onChange={(v) => {
              setTurno(v)
              setPagina(1)
            }}
          />

          <span className="ml-auto text-[13px] text-muted-foreground">
            {rotuloTotalPendencias(filtradas.length)}
          </span>
        </div>
      </div>

      {/*
        Largura mínima, não grade fixa: com table-fixed as colunas espremem e o
        badge — que não quebra linha — sangra por cima do texto em tela estreita.
        Em auto layout as larguras de abaixo são desejo, e o wrapper do Table já
        tem overflow-x-auto: a tabela rola dentro do card, a página não.
      */}
      <Table className="min-w-[860px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {colunas.map((coluna) => (
              <TableHead
                key={coluna.rotulo}
                className={cn(coluna.classe, "px-3")}
                aria-sort={
                  coluna.id && ordem?.coluna === coluna.id
                    ? ordem.direcao === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                {coluna.id ? (
                  <button
                    type="button"
                    onClick={() => setOrdem(proximaOrdem(ordem, coluna.id!))}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {coluna.rotulo}
                    {ordem?.coluna === coluna.id ? (
                      ordem.direcao === "asc" ? (
                        <ArrowUp className="size-3.5" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3.5" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                    )}
                  </button>
                ) : (
                  <span className="sr-only">{coluna.rotulo}</span>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody>
          {paginaResultado.itens.map((p) => (
            <TableRow key={p.id} className="hover:bg-secondary/60">
              <TableCell className="px-3">
                <EtiquetaTipo tipo={p.tipo} />
              </TableCell>
              {/*
                A linha inteira não pode virar link: <tr> não aceita <a> por
                dentro. O alvo clicável é o nome da turma — que é o que a pessoa
                lê primeiro — e o "Resolver" da última coluna.
              */}
              <TableCell className="px-3 whitespace-normal">
                <Link
                  href={hrefTratar}
                  className="font-bold text-foreground hover:underline"
                >
                  {p.turma}
                </Link>
                <span className="block text-muted-foreground">{p.detalhe}</span>
              </TableCell>
              <TableCell className="px-3 whitespace-normal">
                {p.curso ?? <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="px-3 whitespace-normal">
                {p.turno}
              </TableCell>
              <TableCell className="px-3">
                <Button asChild variant="outline" size="sm">
                  <Link href={hrefTratar}>Resolver</Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}

          {paginaResultado.total === 0 ? (
            <TableRow>
              <TableCell colSpan={colunas.length} className="px-3 py-10 text-center">
                <p className="text-muted-foreground">
                  Nenhuma pendência com estes filtros.
                </p>
                {haFiltro ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={limpar}
                  >
                    Limpar filtros
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>

      <div className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-2 border-t px-4 py-2.5">
        <span className="text-[13px] text-muted-foreground">
          Linhas por página
        </span>
        <Select
          value={String(porPagina)}
          onValueChange={(v) => {
            setPorPagina(Number(v))
            setPagina(1)
          }}
        >
          <SelectTrigger
            size="sm"
            className="h-8 w-[61px] gap-1 rounded-lg bg-background px-2.5"
            aria-label="Linhas por página"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {tamanhosPagina.map((tamanho) => (
              <SelectItem key={tamanho} value={String(tamanho)}>
                {tamanho}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {faixa ? (
          <span className="text-[13px] text-muted-foreground tabular-nums">
            {faixa}
          </span>
        ) : null}

        <nav aria-label="Paginação" className="flex items-center gap-1.5">
          <BotaoPagina
            rotulo="Primeira página"
            para={1}
            desabilitada={paginaResultado.paginaAtual <= 1}
            onClick={setPagina}
          >
            <ChevronsLeft aria-hidden />
          </BotaoPagina>
          <BotaoPagina
            rotulo="Página anterior"
            para={paginaResultado.paginaAtual - 1}
            desabilitada={paginaResultado.paginaAtual <= 1}
            onClick={setPagina}
          >
            <ChevronLeft aria-hidden />
          </BotaoPagina>
          <BotaoPagina
            rotulo="Próxima página"
            para={paginaResultado.paginaAtual + 1}
            desabilitada={
              paginaResultado.paginaAtual >= paginaResultado.totalPaginas
            }
            onClick={setPagina}
          >
            <ChevronRight aria-hidden />
          </BotaoPagina>
          <BotaoPagina
            rotulo="Última página"
            para={paginaResultado.totalPaginas}
            desabilitada={
              paginaResultado.paginaAtual >= paginaResultado.totalPaginas
            }
            onClick={setPagina}
          >
            <ChevronsRight aria-hidden />
          </BotaoPagina>
        </nav>

        <span className="text-[13px] text-muted-foreground">
          Página {paginaResultado.paginaAtual} de {paginaResultado.totalPaginas}
        </span>
      </div>
    </Cartao>
  )
}

/**
 * Select de filtro com opção neutra. Curso e turno são o mesmo controle sobre
 * conjuntos diferentes — um componente a menos de diferença entre eles.
 */
function FiltroOpcoes({
  rotulo,
  legenda,
  valor,
  opcoes,
  onChange,
}: {
  /** Nome acessível do gatilho, ex.: "Filtrar por curso". */
  rotulo: string
  /** Rótulo da opção que desliga o filtro. */
  legenda: string
  valor: string
  opcoes: string[]
  onChange: (valor: string) => void
}) {
  return (
    <Select value={valor} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        className="h-9 w-auto gap-2 rounded-lg bg-background px-3"
        aria-label={rotulo}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={TODAS}>{legenda}</SelectItem>
        {opcoes.map((opcao) => (
          <SelectItem key={opcao} value={opcao}>
            {opcao}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Chip de filtro por tipo: pílula de 30px, ponto de cor quando o tipo tem tom,
 * contagem em pílula própria. O tipo é controlado, então o estado "on" do
 * ToggleGroupItem é sempre o item escolhido.
 */
function ChipFiltro({
  id,
  rotulo,
  quantidade,
  ponto,
  ativo,
}: {
  id: string
  rotulo: string
  quantidade: number
  /** `undefined` = "Todas", que não tem ponto de cor. */
  ponto?: "erro" | "alerta"
  ativo: boolean
}) {
  return (
    <ToggleGroupItem
      value={id}
      aria-label={`${rotulo} (${quantidade})`}
      className={cn(
        "h-auto gap-1.5 rounded-full py-[5px] pr-1.5 pl-3 text-sm font-semibold",
        // O vendored toggle pinta data-[state=on] com accent; aqui o escolhido
        // é o verde primário, e o não escolhido fica em secondary.
        "bg-secondary text-foreground hover:bg-accent",
        "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary",
      )}
    >
      {ponto ? (
        <span
          aria-hidden
          className={cn(
            "size-[7px] shrink-0 rounded-full",
            ponto === "erro" ? "bg-destructive" : "bg-warning-solid",
          )}
        />
      ) : null}
      <span>{rotulo}</span>
      <span
        className={cn(
          "rounded-full px-1.5 text-xs font-semibold tabular-nums",
          // Sobre o verde o número é branco sobre branco translúcido; sobre o
          // cinza, branco sólido — as duas leituras do protótipo.
          ativo ? "bg-white/20 text-white" : "bg-card text-muted-foreground",
        )}
      >
        {quantidade}
      </span>
    </ToggleGroupItem>
  )
}

function BotaoPagina({
  rotulo,
  para,
  desabilitada,
  onClick,
  children,
}: {
  rotulo: string
  para: number
  desabilitada: boolean
  onClick: (pagina: number) => void
  children: React.ReactNode
}) {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      disabled={desabilitada}
      aria-label={rotulo}
      onClick={() => onClick(para)}
      className="bg-background"
    >
      {children}
    </Button>
  )
}

"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Info,
  Search,
} from "lucide-react";
import { cn } from "cn";

import { SectionCard } from "@/components/salas/section-card";
import { FilterSelect } from "@/components/salas/filter-select";
import { Pagination } from "@/components/salas/pagination";
import { StatusChip } from "@/components/salas/status-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { TODAS } from "../filter-neutral";
import { faixaPaginacao, paginaDe } from "../pagination-logic";
import {
  type ColunaOrdenavel,
  emOrdem,
  filtrarTurmas,
  type Ordem,
  proximaOrdem,
  rotuloTotalTurmas,
} from "./logic";
import {
  cadeirasDaTurma,
  cursos,
  explicacaoQuantidade,
  rotuloSituacao,
  situacaoDaTurma,
  tomSituacao,
  type Situacao,
  type Turma,
  turnos,
} from "./classes-data";
import { useTurmas } from "./store";

/**
 * Painel de turmas (Figma 110:2): busca livre, filtros de curso/turno/situação,
 * tabela ordenável com colunas que se escondem, paginação. Estado tudo local —
 * não há URL de filtro nem preferência guardada, então esconder coluna volta ao
 * recarregar.
 */

type ColunaId = ColunaOrdenavel | "acoes";

/**
 * Cada coluna declara a própria célula. Não é capricho: com o seletor de
 * colunas, header e corpo precisam sumir juntos, e a única forma de garantir
 * isso é os dois nascerem da mesma lista.
 */
const colunas: {
  id: ColunaId;
  rotulo: string;
  /** `null` = não ordena (Ações). */
  ordenavel: ColunaOrdenavel | null;
  /** `false` = sempre visível; as demais entram em "Mostrar colunas". */
  opcional: boolean;
  /** Largura na proporção do protótipo (1126px de conteúdo). */
  classe: string;
  celula: (turma: Turma) => ReactNode;
}[] = [
  {
    id: "codigo",
    rotulo: "Turma",
    ordenavel: "codigo",
    opcional: false,
    classe: "w-[10.5%]",
    celula: (t) => (
      <>
        {/*
          O código é o link de verdade — o que o teclado alcança e o leitor de
          tela anuncia. A linha inteira também abre (ver TableRow), mas o link
          fica: trocar link por onClick é o que tira a tabela do teclado.
        */}
        <Link
          href={rotaDetalhe(t)}
          className="block font-bold text-foreground underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {t.codigo}
        </Link>
        {t.ingresso ? <StatusChip tom="info">ingresso</StatusChip> : null}
      </>
    ),
  },
  {
    id: "curso",
    rotulo: "Curso",
    ordenavel: "curso",
    opcional: true,
    classe: "w-[11%]",
    celula: (t) => (
      <>
        {t.curso}
        {t.nivel ? (
          <span className="block text-[13px] text-muted-foreground">
            {t.nivel}
          </span>
        ) : null}
      </>
    ),
  },
  {
    id: "turno",
    rotulo: "Turno",
    ordenavel: "turno",
    opcional: true,
    classe: "w-[8%]",
    celula: (t) => t.turno,
  },
  {
    id: "alunos",
    rotulo: "Quantidade de alunos considerada",
    ordenavel: "alunos",
    opcional: true,
    classe: "w-[26.5%]",
    celula: (t) => t.alunos ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "sala",
    rotulo: "Sala de referência",
    ordenavel: "sala",
    opcional: true,
    classe: "w-[15%]",
    celula: (t) =>
      t.sala ? (
        <span className="font-mono text-[13px]">{t.sala}</span>
      ) : (
        <span className="text-muted-foreground">sem sala</span>
      ),
  },
  {
    id: "cadeiras",
    rotulo: "Cadeiras",
    ordenavel: "cadeiras",
    opcional: true,
    classe: "w-[9.5%]",
    celula: (t) =>
      cadeirasDaTurma(t) ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "situacao",
    rotulo: "Situação",
    ordenavel: "situacao",
    opcional: true,
    classe: "w-[8.5%]",
    celula: (t) => {
      const situacao = situacaoDaTurma(t);
      return (
        <StatusChip tom={tomSituacao[situacao]}>{rotuloSituacao[situacao]}</StatusChip>
      );
    },
  },
  {
    id: "acoes",
    rotulo: "Ações",
    ordenavel: null,
    opcional: false,
    classe: "w-[11%]",
    celula: (t) => (
      /*
        Alocar e Trocar sala levam ao detalhe da turma, onde a sala de
        referência se define. O que a tela ainda não faz é gravar.
      */
      <Link
        href={rotaDetalhe(t)}
        className={buttonVariants({
          variant: situacaoDaTurma(t) === "sem-sala" ? "default" : "outline",
          size: "sm",
        })}
      >
        {situacaoDaTurma(t) === "sem-sala" ? "Alocar" : "Trocar sala"}
      </Link>
    ),
  },
];

/** Rota do detalhe — um ponto só para o link da lista e para qualquer outro. */
export function rotaDetalhe(turma: Turma) {
  return `/alocacao/turmas/${turma.id}`;
}

const tamanhosPagina = [10, 25, 50];

const situacoes = Object.keys(rotuloSituacao) as Situacao[];

export function ClassesPanel() {
  const router = useRouter();
  const turmas = useTurmas();
  const [termo, setTermo] = useState("");
  const [curso, setCurso] = useState<string>(TODAS);
  const [turno, setTurno] = useState<string>(TODAS);
  const [situacao, setSituacao] = useState<string>(TODAS);
  const [ordem, setOrdem] = useState<Ordem | null>(null);
  const [ocultas, setOcultas] = useState<Set<ColunaId>>(() => new Set());
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);

  const filtradas = useMemo(
    () =>
      filtrarTurmas(turmas, {
        termo,
        curso: curso as typeof TODAS,
        turno: turno as typeof TODAS,
        situacao: situacao as typeof TODAS,
      }),
    [turmas, termo, curso, turno, situacao],
  );
  const ordenadas = useMemo(
    () => emOrdem(filtradas, ordem),
    [filtradas, ordem],
  );
  const paginaResultado = paginaDe(ordenadas, pagina, porPagina);
  const faixa = faixaPaginacao(paginaResultado);

  const visiveis = colunas.filter((c) => !c.opcional || !ocultas.has(c.id));
  const haFiltro =
    termo !== "" || curso !== TODAS || turno !== TODAS || situacao !== TODAS;

  const limpar = () => {
    setTermo("");
    setCurso(TODAS);
    setTurno(TODAS);
    setSituacao(TODAS);
    setPagina(1);
  };

  const alternarColuna = (id: ColunaId, visivel: boolean) => {
    setOcultas((atual) => {
      const novo = new Set(atual);
      if (visivel) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  };

  return (
    // O painel desenha tooltips — o (i) da coluna, o motivo de cada ação — então
    // é ele quem provê o contexto. Depender de a página lembrar de embrulhar
    // seria um acoplamento invisível.
    <TooltipProvider delayDuration={200}>
      <SectionCard>
        <div className="flex flex-col gap-4 px-6 pt-5 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-[220px]">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={termo}
                onChange={(e) => {
                  setTermo(e.target.value);
                  setPagina(1);
                }}
                placeholder="Buscar turma, curso ou sala"
                aria-label="Buscar turma, curso ou sala"
                className="h-9 bg-secondary pr-2 pl-8"
              />
            </div>

            {/* Ordem dos filtros como no protótipo: turno antes de curso. */}
            <FilterSelect
              rotulo="Filtrar por turno"
              legenda="Todos os turnos"
              valor={turno}
              opcoes={turnos}
              onChange={(v) => {
                setTurno(v);
                setPagina(1);
              }}
            />
            <FilterSelect
              rotulo="Filtrar por curso"
              legenda="Todos os cursos"
              valor={curso}
              opcoes={cursos}
              onChange={(v) => {
                setCurso(v);
                setPagina(1);
              }}
            />
            <FilterSelect
              rotulo="Filtrar por situação"
              legenda="Todas as situações"
              valor={situacao}
              opcoes={situacoes}
              rotuloDe={(v) => rotuloSituacao[v as Situacao]}
              onChange={(v) => {
                setSituacao(v);
                setPagina(1);
              }}
            />

            <span className="ml-auto text-[13px] text-muted-foreground">
              {rotuloTotalTurmas(filtradas.length)}
            </span>
          </div>
        </div>

        {/*
          Largura mínima, não grade fixa: com table-fixed as colunas espremem e
          o badge de situação — que não quebra linha — sangra sobre o texto em
          tela estreita. O wrapper do Table já tem overflow-x-auto: a tabela rola
          dentro do card, a página não.
        */}
        <Table className="min-w-[900px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {visiveis.map((coluna) => (
                <TableHead
                  key={coluna.id}
                  className={cn(coluna.classe, "px-2.5 whitespace-normal")}
                  aria-sort={
                    coluna.ordenavel && ordem?.coluna === coluna.ordenavel
                      ? ordem.direcao === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  {coluna.ordenavel ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setOrdem(proximaOrdem(ordem, coluna.ordenavel!))
                        }
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {coluna.rotulo}
                        {ordem?.coluna === coluna.ordenavel ? (
                          ordem.direcao === "asc" ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowDown className="size-3.5" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown
                            className="size-3.5 opacity-40"
                            aria-hidden
                          />
                        )}
                      </button>
                      {coluna.id === "alunos" ? (
                        // O (i) fica ao lado do botão de ordenar, nunca dentro
                        // dele: botão dentro de botão é HTML inválido.
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label="O que é: quantidade de alunos considerada"
                              className="inline-grid size-4 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                            >
                              <Info className="size-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent
                            side="top"
                            className="max-w-64 text-[13px]"
                          >
                            {explicacaoQuantidade}
                          </TooltipContent>
                        </Tooltip>
                      ) : null}
                    </div>
                  ) : (
                    <span className="sr-only">{coluna.rotulo}</span>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {paginaResultado.itens.map((t) => (
              /*
                A linha inteira leva ao detalhe: quem olha a tabela não tem por
                que adivinhar que só o código responde. O link do código continua
                lá — é dele o papel para teclado e leitor de tela; a linha é
                atalho para quem clica.
              */
              <TableRow
                key={t.id}
                onClick={() => router.push(rotaDetalhe(t))}
                className="cursor-pointer hover:bg-secondary/60"
              >
                {visiveis.map((coluna) => (
                  <TableCell
                    key={coluna.id}
                    className={cn(coluna.classe, "px-2.5 whitespace-normal")}
                  >
                    {coluna.celula(t)}
                  </TableCell>
                ))}
              </TableRow>
            ))}

            {paginaResultado.total === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={visiveis.length}
                  className="px-3 py-10 text-center"
                >
                  <p className="text-muted-foreground">
                    Nenhuma turma com estes filtros.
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

        <Pagination
          porPagina={porPagina}
          opcoes={tamanhosPagina}
          onPorPagina={(n) => {
            setPorPagina(n);
            setPagina(1);
          }}
          onPagina={setPagina}
          paginaAtual={paginaResultado.paginaAtual}
          totalPaginas={paginaResultado.totalPaginas}
          faixa={faixa}
        >
          {/*
            O protótipo põe o seletor de colunas na ponta esquerda do rodapé.
            Turma fica fora da lista: é como se identifica a linha, escondê-la
            deixaria a tabela sem sujeito.
          */}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="bg-background">
                <Columns3 />
                Colunas
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[236px] p-2">
              <p className="px-2 py-1 text-sm font-semibold text-foreground">
                Mostrar colunas
              </p>
              <div className="mt-1 flex flex-col">
                {colunas
                  .filter((c) => c.opcional)
                  .map((c) => (
                    <Label
                      key={c.id}
                      htmlFor={`coluna-${c.id}`}
                      className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-normal text-foreground"
                    >
                      <Checkbox
                        id={`coluna-${c.id}`}
                        checked={!ocultas.has(c.id)}
                        onCheckedChange={(marcado) =>
                          alternarColuna(c.id, marcado === true)
                        }
                      />
                      {c.rotulo}
                    </Label>
                  ))}
              </div>
            </PopoverContent>
          </Popover>
        </Pagination>
      </SectionCard>
    </TooltipProvider>
  );
}

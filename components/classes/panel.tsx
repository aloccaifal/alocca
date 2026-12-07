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

import type { alocacao } from "@aloca/contracts";

import { hrefDaTurma } from "@/lib/turmas/url";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { FilterSelect } from "@/components/shared/filter-select";
import { Pagination } from "@/components/shared/pagination";
import { StatusChip } from "@/components/shared/status-chip";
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

import { TODAS } from "../shared/filter-neutral";
import { faixaPaginacao, paginaDe } from "../shared/pagination-logic";
import {
  codigoDaTurma,
  COM_SALA,
  type ColunaOrdenavel,
  emOrdem,
  filtrarTurmas,
  type Ordem,
  proximaOrdem,
  rotuloTotalTurmas,
  SITUACOES_DO_FILTRO,
  type SituacaoDoFiltro,
} from "./logic";
import {
  explicacaoQuantidade,
  ordemTurno,
  rotuloSituacao,
  tomSituacao,
  type Situacao,
} from "./classes-data";

type Turma = alocacao.TurmaDaLista;

/** O contrato fala em snake_case; a tela e os rótulos já existentes, em kebab-case. */
const situacaoDaTela: Record<alocacao.SituacaoDaTurma, Situacao> = {
  sem_sala: "sem-sala",
  sem_estimativa: "sem-estimativa",
  acima_da_capacidade: "acima-capacidade",
  sobra_de_cadeiras: "sobra-cadeiras",
  alocada: "alocada",
};

type ColunaId = ColunaOrdenavel | "acoes";

const colador = new Intl.Collator("pt-BR");

const colunas: {
  id: ColunaId;
  rotulo: string;
  ordenavel: ColunaOrdenavel | null;
  opcional: boolean;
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

        <Link
          href={hrefDaTurma(t)}
          className="block font-bold text-foreground underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {codigoDaTurma(t.nome)}
        </Link>
        {t.deIngresso ? <StatusChip tom="info">ingresso</StatusChip> : null}
        {t.origemCadastro === "manual" ? <StatusChip tom="neutro">incluída manualmente</StatusChip> : null}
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
        {t.curso.nome}
      </>
    ),
  },
  {
    id: "turno",
    rotulo: "Turno",
    ordenavel: "turno",
    opcional: true,
    classe: "w-[8%]",
    celula: (t) => t.turno.nome,
  },
  {
    id: "alunos",
    rotulo: "Quantidade de alunos considerada",
    ordenavel: "alunos",
    opcional: true,
    classe: "w-[26.5%]",
    celula: (t) => t.quantidadeConsiderada ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "sala",
    rotulo: "Sala de referência",
    ordenavel: "sala",
    opcional: true,
    classe: "w-[15%]",
    celula: (t) =>
      t.salaReferencia ? (
        <span className="font-mono text-[13px]">{t.salaReferencia.codigo}</span>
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
      t.salaReferencia?.capacidade ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "situacao",
    rotulo: "Situação",
    ordenavel: "situacao",
    opcional: true,
    classe: "w-[8.5%]",
    celula: (t) => {
      const situacao = situacaoDaTela[t.situacao];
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

      <Link
        href={hrefDaTurma(t, "alocar")}
        className={buttonVariants({
          variant: t.situacao === "sem_sala" ? "default" : "outline",
          size: "sm",
        })}
      >
        {t.situacao === "sem_sala" ? "Alocar" : "Trocar sala"}
      </Link>
    ),
  },
];

const tamanhosPagina = [10, 25, 50];

const rotuloDoFiltro = (v: SituacaoDoFiltro) =>
  v === COM_SALA ? "Com sala de referência" : rotuloSituacao[situacaoDaTela[v]];

export function ClassesPanel({
  turmas,
  erroDeLeitura,
  situacaoInicial,
}: {
  turmas: alocacao.TurmaDaLista[];
  /** Por que as turmas não vieram do banco; a tela mostra só isto. */
  erroDeLeitura?: string;
  /** A situação da URL: o número da Início abre a lista já filtrada (RF059). */
  situacaoInicial?: SituacaoDoFiltro;
}) {
  const router = useRouter();
  // Os filtros saem da lista viva: curso e turno importados não existem no seed, e um filtro que só
  // conhece o seed esconde justamente o que foi importado agora.
  const cursosFiltraveis = useMemo(
    () => [...new Set(turmas.map((t) => t.curso.nome))].sort((a, b) => colador.compare(a, b)),
    [turmas],
  );
  const turnosFiltraveis = useMemo(() => {
    const vistos = new Set(turmas.map((t) => t.turno.nome));
    return [
      ...ordemTurno.filter((t) => vistos.has(t)),
      ...[...vistos].filter((t) => !(ordemTurno as string[]).includes(t)).sort((a, b) => colador.compare(a, b)),
    ];
  }, [turmas]);
  const [termo, setTermo] = useState("");
  const [curso, setCurso] = useState<string>(TODAS);
  const [turno, setTurno] = useState<string>(TODAS);
  const [situacao, setSituacao] = useState<string>(situacaoInicial ?? TODAS);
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
        situacao: situacao as typeof TODAS | SituacaoDoFiltro,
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

  if (erroDeLeitura) {
    return (
      <Notice tom="critico" titulo="Não deu para ler as turmas.">
        {erroDeLeitura}
      </Notice>
    );
  }

  return (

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

            <FilterSelect
              rotulo="Filtrar por turno"
              legenda="Todos os turnos"
              valor={turno}
              opcoes={turnosFiltraveis}
              onChange={(v) => {
                setTurno(v);
                setPagina(1);
              }}
            />
            <FilterSelect
              rotulo="Filtrar por curso"
              legenda="Todos os cursos"
              valor={curso}
              opcoes={cursosFiltraveis}
              onChange={(v) => {
                setCurso(v);
                setPagina(1);
              }}
            />
            <FilterSelect
              rotulo="Filtrar por situação"
              legenda="Todas as situações"
              valor={situacao}
              opcoes={SITUACOES_DO_FILTRO}
              rotuloDe={(v) => rotuloDoFiltro(v as SituacaoDoFiltro)}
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

              <TableRow
                key={t.id}
                onClick={() => router.push(hrefDaTurma(t))}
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

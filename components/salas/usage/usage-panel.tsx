"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Armchair, ArrowDown, ArrowUp, Clock, Download, Users } from "lucide-react";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { MetricCard } from "@/components/salas/metric-card";
import { FilterSelect } from "@/components/salas/filter-select";
import { Pagination } from "@/components/salas/pagination";
import { Button } from "@/components/ui/button";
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
import { cn } from "cn";

import { useBlocos, useSalas } from "../registry/registry-store";
import { useTurmas } from "../classes/store";
import { quantidadeDaTurma } from "../classes/detail-logic";
import { useOcupacaoViva } from "../calendar/occupancy-sources";
import { faixaPaginacao, paginaDe } from "../pagination-logic";
import { explicacoesUso, rotuloTipoSala, tiposSala, type TipoSala } from "./usage-data";
import {
  LIMITE_SOBRA,
  SEMANA_DE_REFERENCIA,
  aproveitamentoMedio,
  cadeirasDaTurma,
  indicadoresDaSala,
  turmasAcimaDaCapacidade,
  turmasComSobra,
  usoMedio,
} from "./usage-logic";

const tamanhosPagina = [10, 25, 50];

type Coluna = "sala" | "cadeiras" | "uso" | "faixas" | "aprov";
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" };

function proximaOrdem(atual: Ordem | null, coluna: Coluna): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "desc" };
  if (atual.direcao === "desc") return { coluna, direcao: "asc" };
  return null;
}

/** O número como se lê na tela: 0,4 → "40%". */
export function porcentagem(valor: number): string {
  return `${Math.round(valor * 100)}%`
}

function BarraUso({ valor }: { valor: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-40 overflow-hidden rounded-full bg-secondary">
        <span
          className={cn(
            "block h-full rounded-full",
            valor < 0.35 ? "bg-warning-solid" : "bg-primary",
          )}
          style={{ width: `${Math.round(valor * 100)}%` }}
        />
      </span>
      <span className="w-10 text-right text-[12.5px] tabular-nums">
        {porcentagem(valor)}
      </span>
    </span>
  );
}

/**
 * Uso e aproveitamento: os números que mostram sala sobrando e turma em sala
 * pequena demais. Vêm da mesma semana típica que a Agenda mostra.
 */
export function UsagePanel() {
  const salas = useSalas();
  const blocos = useBlocos();
  const turmas = useTurmas();
  /* Assina as lojas de ocupação: o que uma delas escreve re-renderiza esta tela. */
  useOcupacaoViva();
  const [tipo, setTipo] = useState<TipoSala>("Sala convencional");
  const [bloco, setBloco] = useState("");
  const [ordem, setOrdem] = useState<Ordem | null>({ coluna: "uso", direcao: "desc" });
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);

  /*
   * Calculado a cada render, não memoizado: os indicadores vêm das lojas de
   * ocupação, que o cálculo lê por fora do closure. Memoizar deixaria a tela com
   * o número de antes de alguém reservar, encaixar ou dar uso fixo a uma sala.
   */
  const linhas = salas
    .filter(
      (s) => s.situacao === "Ativa" && s.tipo === tipo && (!bloco || s.bloco === bloco),
    )
    .map((sala) => ({ sala, ind: indicadoresDaSala(sala, SEMANA_DE_REFERENCIA, turmas) }));

  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    const valor = (l: (typeof linhas)[number]) =>
      ordem.coluna === "sala"
        ? l.sala.codigo
        : ordem.coluna === "cadeiras"
          ? (l.sala.cadeiras ?? -1)
          : ordem.coluna === "uso"
            ? l.ind.uso
            : ordem.coluna === "faixas"
              ? l.ind.comUso
              : (l.ind.aproveitamento ?? -1);
    return [...linhas].sort((a, b) => {
      const x = valor(a)
      const y = valor(b)
      if (typeof x === "string" || typeof y === "string")
        return String(x).localeCompare(String(y), "pt-BR") * sinal
      return (x - y) * sinal
    })
  }, [linhas, ordem]);

  const paginacao = paginaDe(ordenadas, pagina, porPagina);
  const uso = usoMedio(tipo, bloco, SEMANA_DE_REFERENCIA, turmas);
  const aproveitamento = aproveitamentoMedio(tipo, bloco, SEMANA_DE_REFERENCIA, turmas);
  const acima = turmasAcimaDaCapacidade(turmas);
  const sobra = turmasComSobra(turmas);

  const cabecalho = (coluna: Coluna, rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={
        ordem?.coluna === coluna
          ? ordem.direcao === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
      >
        {rotulo}
        {ordem?.coluna === coluna ? (
          ordem.direcao === "asc" ? (
            <ArrowUp className="size-3.5" aria-hidden />
          ) : (
            <ArrowDown className="size-3.5" aria-hidden />
          )
        ) : null}
      </button>
    </TableHead>
  );

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            valor={uso.salas ? porcentagem(uso.uso) : "—"}
            rotulo="taxa de uso média"
            assunto="taxa de uso"
            explicacao={explicacoesUso.taxaUso}
            icone={Clock}
          />
          <MetricCard
            valor={aproveitamento == null ? "—" : porcentagem(aproveitamento)}
            rotulo="aproveitamento da capacidade"
            assunto="aproveitamento da capacidade"
            explicacao={explicacoesUso.aproveitamento}
            icone={Armchair}
          />
          <MetricCard
            valor={acima.length}
            rotulo="turmas acima da capacidade"
            assunto="turmas acima da capacidade"
            explicacao={explicacoesUso.acima}
            icone={Users}
            tom={acima.length ? "alerta" : "neutro"}
            href="/alocacao/turmas"
          />
          <MetricCard
            valor={sobra.length}
            rotulo="turmas com sobra de cadeiras"
            assunto="sobra de cadeiras"
            explicacao={explicacoesUso.sobra}
            icone={Armchair}
            tom={sobra.length ? "atencao" : "neutro"}
          />
        </div>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <SectionCard>
            <SectionTitle
              titulo="Por sala"
              descricao={`Semana típica da sala, de segunda a sexta, nos três turnos. ${uso.salas} ${uso.salas === 1 ? "sala" : "salas"} no recorte.`}
              acao={
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex rounded-lg border border-border bg-secondary p-0.5"
                    role="group"
                    aria-label="Tipo de sala"
                  >
                    {tiposSala.map((opcao) => (
                      <button
                        key={opcao}
                        type="button"
                        aria-pressed={tipo === opcao}
                        onClick={() => {
                          setTipo(opcao);
                          setPagina(1);
                        }}
                        className={cn(
                          "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                          tipo === opcao
                            ? "bg-primary text-primary-foreground"
                            : "text-secondary-foreground hover:bg-secondary",
                        )}
                      >
                        {rotuloTipoSala[opcao]}
                      </button>
                    ))}
                  </div>
                  <FilterSelect
                    rotulo="Bloco"
                    legenda="Todos os blocos"
                    valor={bloco}
                    opcoes={Object.keys(blocos)}
                    rotuloDe={(sigla) => blocos[sigla]}
                    onChange={setBloco}
                  />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button type="button" variant="outline" aria-disabled>
                        <Download />
                        Exportar planilha
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-64 text-[13px]">
                      Ainda não existe exportação de planilha no sistema: sem o serviço
                      de arquivos, exportar fica desativado.
                    </TooltipContent>
                  </Tooltip>
                </div>
              }
            />

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {cabecalho("sala", "Sala")}
                    {cabecalho("cadeiras", "Cadeiras", "text-right")}
                    {cabecalho("uso", "Taxa de uso")}
                    {cabecalho("faixas", "Faixas com uso", "text-right")}
                    {cabecalho("aprov", "Aproveitamento", "text-right")}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginacao.itens.length ? (
                    paginacao.itens.map(({ sala, ind }) => (
                      <TableRow key={sala.codigo}>
                        <TableCell>
                          <b className="font-mono">{sala.codigo}</b>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {sala.cadeiras ?? "?"}
                        </TableCell>
                        <TableCell>
                          <BarraUso valor={ind.uso} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {ind.comUso} de {ind.total}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {ind.aproveitamento == null ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            porcentagem(ind.aproveitamento)
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center">
                        <div className="grid gap-1">
                          <b>Nenhuma sala</b>
                          <span className="text-sm text-muted-foreground">
                            Mude o tipo de sala ou o bloco.
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <Pagination
              porPagina={porPagina}
              opcoes={tamanhosPagina}
              onPorPagina={(n) => {
                setPorPagina(n);
                setPagina(1);
              }}
              onPagina={setPagina}
              paginaAtual={paginacao.paginaAtual}
              totalPaginas={paginacao.totalPaginas}
              faixa={faixaPaginacao(paginacao)}
            />
          </SectionCard>

          <SectionCard>
            <SectionTitle
              titulo="Turmas com sobra de cadeiras"
              descricao={`Quantidade de alunos considerada abaixo de ${porcentagem(LIMITE_SOBRA)} da capacidade.`}
              info={{ assunto: "sobra de cadeiras", texto: explicacoesUso.sobra }}
            />
            {sobra.length ? (
              <ul className="divide-y">
                {sobra.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <span className="grid">
                      <b>{t.codigo}</b>
                      <span className="text-[12px] text-muted-foreground">
                        {quantidadeDaTurma(t)} alunos na {t.sala} (
                        {cadeirasDaTurma(t)} cadeiras)
                      </span>
                    </span>
                    <Button size="xs" variant="outline" asChild>
                      <Link href={`/alocacao/turmas/${t.id}/alocar`}>Ver salas menores</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                Todas as turmas usam bem as salas.
              </p>
            )}
          </SectionCard>
        </div>
      </div>
    </TooltipProvider>
  );
}

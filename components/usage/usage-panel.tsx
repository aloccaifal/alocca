"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { disponibilidade } from "@aloca/contracts";
import { Armchair, ArrowDown, ArrowUp, Clock, Download, Users } from "lucide-react";

import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { MetricCard } from "@/components/shared/metric-card";
import { FilterSelect } from "@/components/shared/filter-select";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { hrefDaTurma } from "@/lib/turmas/url";
import { cn } from "cn";

import { codigoDaTurma } from "../classes/logic";
import { TODAS } from "../shared/filter-neutral";
import { faixaPaginacao, paginaDe } from "../shared/pagination-logic";
import { explicacoesUso } from "./usage-data";
import { baixarCsvDoUso, csvDoUso, nomeDoCsvDoUso } from "./usage-export";
import { buscaDosFiltros, type FiltrosDoUso, type TipoDeSalaNoUso } from "./usage-filters";

const TIPOS: { valor: TipoDeSalaNoUso; rotulo: string }[] = [
  { valor: "convencional", rotulo: "Salas convencionais" },
  { valor: "laboratorio", rotulo: "Laboratórios" },
];

const tamanhosPagina = [10, 25, 50];

type Coluna = "sala" | "cadeiras" | "uso" | "faixas" | "aprov";
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" };

function proximaOrdem(atual: Ordem | null, coluna: Coluna): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "desc" };
  if (atual.direcao === "desc") return { coluna, direcao: "asc" };
  return null;
}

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

export function UsagePanel({
  uso,
  filtros,
  opcoes,
  erroDeLeitura,
}: {
  /** O uso do semestre como o serviço o calcula; nulo quando a leitura falhou. */
  uso: disponibilidade.UsoDasSalas | null;
  filtros: FiltrosDoUso;
  opcoes: { blocos: { id: number; sigla: string; nome: string }[] };
  erroDeLeitura?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [atualizando, startTransition] = useTransition();
  const [ordem, setOrdem] = useState<Ordem | null>(null);
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);

  // Os filtros já pedidos, mesmo que a URL ainda não os tenha: as props só mudam ao terminar a navegação.
  const pedidos = useRef(filtros);
  useEffect(() => {
    pedidos.current = filtros;
  }, [filtros]);

  function ir(novos: FiltrosDoUso) {
    pedidos.current = novos;
    setPagina(1);
    const busca = buscaDosFiltros(novos);
    startTransition(() => router.replace(busca ? `${pathname}?${busca}` : pathname, { scroll: false }));
  }

  // Sem ler o banco, números zerados diriam que as salas não têm uso: só o motivo aparece.
  const salas = useMemo(() => uso?.salas ?? [], [uso]);
  const ordenadas = useMemo(() => {
    // Sem ordem escolhida, a do serviço: da maior para a menor taxa de uso.
    if (!ordem) return salas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    const valor = (l: (typeof salas)[number]) =>
      ordem.coluna === "sala"
        ? l.sala.codigo
        : ordem.coluna === "cadeiras"
          ? (l.sala.capacidade ?? -1)
          : ordem.coluna === "uso"
            ? l.indicadores.taxaDeUso
            : ordem.coluna === "faixas"
              ? l.indicadores.faixasComUso
              : (l.indicadores.aproveitamento ?? -1);
    return [...salas].sort((a, b) => {
      const x = valor(a);
      const y = valor(b);
      if (typeof x === "string" || typeof y === "string") return String(x).localeCompare(String(y), "pt-BR") * sinal;
      return (x - y) * sinal;
    });
  }, [salas, ordem]);

  const paginacao = paginaDe(ordenadas, pagina, porPagina);

  if (erroDeLeitura || !uso) {
    return (
      <Notice tom="critico" titulo="Não deu para ler o uso das salas.">
        {erroDeLeitura ?? "Tente de novo em instantes."}
      </Notice>
    );
  }

  const cabecalho = (coluna: Coluna, rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={ordem?.coluna === coluna ? (ordem.direcao === "asc" ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
      >
        {rotulo}
        {ordem?.coluna === coluna ? (
          ordem.direcao === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />
        ) : null}
      </button>
    </TableHead>
  );

  const sobra = uso.turmasComSobra;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            valor={uso.taxaDeUsoMedia === null ? "—" : porcentagem(uso.taxaDeUsoMedia)}
            rotulo="taxa de uso média"
            assunto="taxa de uso"
            explicacao={explicacoesUso.taxaUso}
            icone={Clock}
          />
          <MetricCard
            valor={uso.aproveitamento === null ? "—" : porcentagem(uso.aproveitamento)}
            rotulo="aproveitamento da capacidade"
            assunto="aproveitamento da capacidade"
            explicacao={explicacoesUso.aproveitamento}
            icone={Armchair}
          />
          <MetricCard
            valor={uso.turmasAcimaDaCapacidade}
            rotulo="turmas acima da capacidade"
            assunto="turmas acima da capacidade"
            explicacao={explicacoesUso.acima}
            icone={Users}
            tom={uso.turmasAcimaDaCapacidade ? "alerta" : "neutro"}
            href="/alocacao/turmas"
          />
          <MetricCard
            valor={sobra.length}
            rotulo="turmas com sobra de cadeiras"
            assunto="sobra de cadeiras"
            explicacao={explicacoesUso.sobra(porcentagem(uso.limiteSobraCadeiras))}
            icone={Armchair}
            tom={sobra.length ? "atencao" : "neutro"}
          />
        </div>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <SectionCard>
            <SectionTitle
              titulo="Por sala"
              descricao={`Semana típica da sala, de segunda a sexta, nos três turnos. ${salas.length} ${salas.length === 1 ? "sala" : "salas"} no recorte.`}
              acao={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label="Tipo de sala">
                    {TIPOS.map((opcao) => (
                      <button
                        key={opcao.valor}
                        type="button"
                        aria-pressed={filtros.tipo === opcao.valor}
                        onClick={() => ir({ ...pedidos.current, tipo: opcao.valor })}
                        className={cn(
                          "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                          filtros.tipo === opcao.valor
                            ? "bg-primary text-primary-foreground"
                            : "text-secondary-foreground hover:bg-secondary",
                        )}
                      >
                        {opcao.rotulo}
                      </button>
                    ))}
                  </div>
                  <FilterSelect
                    rotulo="Bloco"
                    legenda="Todos os blocos"
                    valor={filtros.blocoId === undefined ? TODAS : String(filtros.blocoId)}
                    opcoes={opcoes.blocos.map((b) => String(b.id))}
                    rotuloDe={(v) => opcoes.blocos.find((b) => String(b.id) === v)?.nome ?? v}
                    onChange={(v) => ir({ ...pedidos.current, blocoId: v === TODAS ? undefined : Number(v) })}
                  />
                  {atualizando ? (
                    <span role="status" className="text-[13px] text-muted-foreground">
                      Atualizando…
                    </span>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={salas.length === 0 && sobra.length === 0}
                    onClick={() =>
                      baixarCsvDoUso(
                        nomeDoCsvDoUso(uso.semestre.codigo, filtros, opcoes.blocos),
                        csvDoUso(uso, ordenadas),
                      )
                    }
                  >
                    <Download />
                    Exportar planilha
                  </Button>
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
                    paginacao.itens.map(({ sala, indicadores }) => (
                      <TableRow key={sala.id}>
                        <TableCell>
                          <b className="font-mono">{sala.codigo}</b>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{sala.capacidade ?? "?"}</TableCell>
                        <TableCell>
                          <BarraUso valor={indicadores.taxaDeUso} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {indicadores.faixasComUso} de {indicadores.faixasDaSemana}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {indicadores.aproveitamento === null ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            porcentagem(indicadores.aproveitamento)
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center">
                        <div className="grid gap-1">
                          <b>Nenhuma sala</b>
                          <span className="text-sm text-muted-foreground">Mude o tipo de sala ou o bloco.</span>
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
              descricao={`Quantidade de alunos considerada abaixo de ${porcentagem(uso.limiteSobraCadeiras)} da capacidade.`}
              info={{ assunto: "sobra de cadeiras", texto: explicacoesUso.sobra(porcentagem(uso.limiteSobraCadeiras)) }}
            />
            {sobra.length ? (
              <ul className="divide-y">
                {sobra.map((t) => (
                  <li key={t.turma.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <span className="grid">
                      <b>{codigoDaTurma(t.turma.nome)}</b>
                      <span className="text-[12px] text-muted-foreground">
                        {t.quantidade} alunos na {t.sala.codigo} ({t.sala.capacidade} cadeiras)
                      </span>
                    </span>
                    <Button size="xs" variant="outline" asChild>
                      <Link href={hrefDaTurma(t.turma, "alocar")}>Ver salas menores</Link>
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

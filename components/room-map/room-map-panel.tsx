"use client";

import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { mapa } from "@aloca/contracts";
import { Download, History, DoorOpen } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Notice } from "@/components/shared/notice";
import { StatusChip } from "@/components/shared/status-chip";
import { FilterSelect } from "@/components/shared/filter-select";
import { ExportarMapaDialog } from "@/components/room-map/export-dialog";
import { AvisoVersaoMapa } from "@/components/allocation/mark-version-button";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { explicacoesSalas } from "../calendar/calendar-data";
import { TODAS } from "../shared/filter-neutral";
import { Pagination } from "../shared/pagination";
import { faixaPaginacao, paginaDe } from "../shared/pagination-logic";
import {
  alunosDaCelula,
  buscaDosFiltros,
  cursosDaCelula,
  dataEmDia,
  escopoDoMapa,
  type FiltrosDaUrl,
  linhasDoMapaDoBanco,
  type MapaDoBanco,
  observacaoDaCelula,
  type ResumoDoMapa,
  textoDaCelula,
} from "./map-view";

const tamanhosPagina = [25, 50, 100];

/** A célula está diferente na última versão divulgada (RN42). */
function MarcadorDeMudanca() {
  return (
    <span
      role="img"
      aria-label="mudou desde a última versão"
      title="Mudou desde a última versão divulgada"
      className="ml-1.5 text-warning"
    >
      ●
    </span>
  );
}

export type OpcoesDoMapa = {
  blocos: { id: number; sigla: string; nome: string }[];
  cursos: { id: number; sigla: string; nome: string }[];
  turnos: { id: number; nome: string }[];
};

/**
 * O mapa de salas do semestre, como o serviço o monta. O bloco, o curso e o turno moram na URL: a
 * página relê o mapa com eles. `marcarVersao` é o botão com a contagem das pendências (a página o monta).
 */
export function RoomMapPanel({
  mapa,
  versoes,
  filtros,
  opcoes,
  resumo,
  marcarVersao,
}: {
  mapa: MapaDoBanco;
  versoes: mapa.VersaoDoMapa[];
  filtros: FiltrosDaUrl;
  /** Os blocos, cursos e turnos dos filtros; `null` quando quem vê o mapa não consulta os cadastros. */
  opcoes: OpcoesDoMapa | null;
  resumo?: ResumoDoMapa;
  marcarVersao: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [atualizando, startTransition] = useTransition();
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [paginaPedida, setPaginaPedida] = useState(1);
  const [exportando, setExportando] = useState(false);

  // Os filtros já pedidos, mesmo que a URL ainda não os tenha: as props só mudam ao terminar a navegação.
  const pedidos = useRef(filtros);
  useEffect(() => {
    pedidos.current = filtros;
  }, [filtros]);

  function ir(novos: FiltrosDaUrl) {
    pedidos.current = novos;
    const busca = buscaDosFiltros(novos);
    startTransition(() => router.replace(busca ? `${pathname}?${busca}` : pathname, { scroll: false }));
  }

  const nomeDoBloco = opcoes?.blocos.find((b) => b.id === filtros.blocoId)?.nome;
  const nomeDoCurso = opcoes?.cursos.find((c) => c.id === filtros.cursoId)?.nome;
  const nomeDoTurno = opcoes?.turnos.find((t) => t.id === filtros.turnoId)?.nome;
  const escopo = escopoDoMapa({ bloco: nomeDoBloco, curso: nomeDoCurso, turno: nomeDoTurno });
  const porTurno = filtros.turnoId !== undefined && mapa.turnos.length === 1;

  const linhas = useMemo(() => linhasDoMapaDoBanco(mapa), [mapa]);
  // Página por página: as salas além da primeira página continuam ao alcance (o mapa de verdade passa de 100).
  const pagina = useMemo(() => paginaDe(linhas, paginaPedida, porPagina), [linhas, paginaPedida, porPagina]);
  const visiveis = pagina.itens;
  const colunasDeTurno = mapa.turnos.length;

  const linhasRender = useMemo(() => {
    const saida: Array<
      | { tipo: "bloco"; chave: string; nome: string }
      | { tipo: "sala"; chave: string; linha: (typeof linhas)[number] }
    > = [];
    let blocoAnterior = "";
    for (const linha of visiveis) {
      if (!filtros.blocoId && linha.bloco !== blocoAnterior) {
        blocoAnterior = linha.bloco;
        saida.push({ tipo: "bloco", chave: `bloco-${linha.bloco}`, nome: linha.bloco });
      }
      saida.push({ tipo: "sala", chave: `sala-${linha.sala.id}`, linha });
    }
    return saida;
  }, [visiveis, filtros.blocoId]);

  const ultima = mapa.ultimaVersao;
  const situacao =
    resumo?.situacao === "com_mudancas" && resumo.mudancas
      ? resumo.mudancas === 1
        ? "1 mudança ainda não divulgada"
        : `${resumo.mudancas} mudanças ainda não divulgadas`
      : resumo?.situacao === "igual_a_ultima"
        ? "mapa divulgado em dia"
        : null;
  const quando = ultima ? `versão ${ultima.numero} divulgada em ${dataEmDia(ultima.divulgadaEm)}` : "sem versão divulgada";

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {mapa.turmasSemSala.length ? (
          <Notice tom="critico" titulo="Turmas sem sala de referência">
            <span className="flex flex-wrap gap-x-2">
              {mapa.turmasSemSala.map((t) => (
                <Link key={t.id} href={hrefDaTurma(t, "alocar")} className="underline">
                  {codigoDaTurma(t.nome)}
                </Link>
              ))}
            </span>
          </Notice>
        ) : null}

        <AvisoVersaoMapa resumo={resumo} />

        {exportando ? (
          <ExportarMapaDialog
            mapa={mapa}
            filtros={{ bloco: nomeDoBloco, curso: nomeDoCurso, turno: nomeDoTurno }}
            filtrosDaUrl={filtros}
            versao={ultima?.numero ?? null}
            onFechar={() => setExportando(false)}
          />
        ) : null}

        <SectionCard>
          <SectionTitle
            titulo="Mapa de salas"
            descricao={`Escopo: ${escopo} · ${quando}${situacao ? ` · ${situacao}` : ""}`}
            info={{ assunto: "mapa", texto: explicacoesSalas.mapa }}
            acao={
              <div className="flex flex-wrap items-center gap-2">
                <Link href="/salas/mapa/versoes" className={cn(buttonVariants({ variant: "outline" }))}>
                  <History />
                  Versões
                </Link>
                <Link href="/salas/mapa/placas" className={cn(buttonVariants({ variant: "outline" }))}>
                  <DoorOpen />
                  Placas das salas
                </Link>
                <Button type="button" variant="outline" onClick={() => setExportando(true)}>
                  <Download />
                  Exportar
                </Button>
                {marcarVersao}
              </div>
            }
          />

          <div className="flex flex-wrap items-center gap-2.5 border-b px-5 py-4">
            {opcoes ? (
              <>
              <FilterSelect
                rotulo="Bloco"
                legenda="Todos os blocos"
                valor={filtros.blocoId === undefined ? TODAS : String(filtros.blocoId)}
                opcoes={opcoes.blocos.map((b) => String(b.id))}
                rotuloDe={(v) => opcoes.blocos.find((b) => String(b.id) === v)?.nome ?? v}
                onChange={(v) => ir({ ...pedidos.current, blocoId: v === TODAS ? undefined : Number(v) })}
              />
              <FilterSelect
                rotulo="Curso"
                legenda="Todos os cursos"
                valor={filtros.cursoId === undefined ? TODAS : String(filtros.cursoId)}
                opcoes={opcoes.cursos.map((c) => String(c.id))}
                rotuloDe={(v) => opcoes.cursos.find((c) => String(c.id) === v)?.nome ?? v}
                onChange={(v) => ir({ ...pedidos.current, cursoId: v === TODAS ? undefined : Number(v) })}
              />
              <div className="flex rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label="Turno">
                {[null, ...opcoes.turnos].map((opcao) => {
                  const selecionado = (opcao?.id ?? undefined) === filtros.turnoId;
                  return (
                    <button
                      key={opcao?.id ?? "todos"}
                      type="button"
                      aria-pressed={selecionado}
                      onClick={() => ir({ ...pedidos.current, turnoId: opcao?.id })}
                      className={cn(
                        "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                        selecionado ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:bg-secondary",
                      )}
                    >
                      {opcao?.nome ?? "Todos"}
                    </button>
                  );
                })}
              </div>
              </>
            ) : (
              <span className="text-[12.5px] text-muted-foreground">
                Os filtros precisam de acesso aos cadastros, que este perfil não tem.
              </span>
            )}
            {atualizando ? (
              <span role="status" className="text-[13px] text-muted-foreground">
                Atualizando o mapa…
              </span>
            ) : null}
          </div>

          <div className="px-5 py-4">
            <div className="mb-3 text-center text-[12px] tracking-[0.06em] text-muted-foreground uppercase">
              Instituto Federal de Alagoas · Campus Maceió
              <span className="block">Departamento de Apoio Acadêmico</span>
              <span className="mt-1 block text-[13px] font-semibold text-foreground normal-case">{mapa.titulo}</span>
              <span className="block text-[11.5px]">{escopo.toUpperCase()}</span>
            </div>

            {visiveis.length ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sala</TableHead>
                      <TableHead className="text-right">Cadeiras</TableHead>
                      {porTurno ? (
                        <>
                          <TableHead>Turma</TableHead>
                          <TableHead>Curso</TableHead>
                          <TableHead className="text-right">Alunos considerados</TableHead>
                          <TableHead>Observação</TableHead>
                        </>
                      ) : (
                        mapa.turnos.map((t) => <TableHead key={t.id}>{t.nome}</TableHead>)
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhasRender.map((item) => {
                      if (item.tipo === "bloco") {
                        return (
                          <tr key={item.chave}>
                            <td
                              colSpan={porTurno ? 6 : 2 + colunasDeTurno}
                              className="bg-secondary/60 px-3 py-1.5 text-[12px] font-bold tracking-[0.04em] text-muted-foreground uppercase"
                            >
                              {item.nome}
                            </td>
                          </tr>
                        );
                      }
                      const { linha } = item;
                      const unica = porTurno ? linha.celulas[0] : null;
                      return (
                        <Fragment key={item.chave}>
                          <TableRow>
                            <TableCell>
                              <b className="font-mono">{linha.sala.codigo}</b>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{linha.sala.capacidade ?? "?"}</TableCell>
                            {unica ? (
                              <>
                                <TableCell>
                                  {unica.turmas.length ? <b>{textoDaCelula(unica)}</b> : textoDaCelula(unica)}
                                  {unica.mudou ? <MarcadorDeMudanca /> : null}
                                </TableCell>
                                <TableCell>{cursosDaCelula(unica).join(", ")}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {unica.turmas.length ? (alunosDaCelula(unica) ?? "?") : ""}
                                </TableCell>
                                <TableCell>
                                  {observacaoDaCelula(unica) ? (
                                    <span
                                      className={cn(
                                        observacaoDaCelula(unica) === "Acima da capacidade"
                                          ? "font-bold text-destructive"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      {observacaoDaCelula(unica)}
                                    </span>
                                  ) : null}
                                </TableCell>
                              </>
                            ) : (
                              linha.celulas.map((celula) => (
                                <TableCell key={celula.turno.id}>
                                  {celula.turmas.length ? (
                                    <b>{textoDaCelula(celula)}</b>
                                  ) : (
                                    <span className={cn(celula.tipo === "livre" && "text-muted-foreground")}>
                                      {textoDaCelula(celula)}
                                    </span>
                                  )}
                                  {celula.mudou ? <MarcadorDeMudanca /> : null}
                                </TableCell>
                              ))
                            )}
                          </TableRow>
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhuma sala com esses filtros. Mude o bloco, o curso ou o turno.
              </p>
            )}

            {/* Pelo total de salas, e não pelas páginas de agora: com 50 por página, o seletor some se só sobra uma. */}
            {linhas.length > tamanhosPagina[0] ? (
              <Pagination
                porPagina={porPagina}
                opcoes={tamanhosPagina}
                onPorPagina={(quantidade) => {
                  setPorPagina(quantidade);
                  setPaginaPedida(1);
                }}
                onPagina={setPaginaPedida}
                paginaAtual={pagina.paginaAtual}
                totalPaginas={pagina.totalPaginas}
                faixa={faixaPaginacao(pagina)}
              />
            ) : null}

            <p className="pt-3 text-right text-[12px] text-muted-foreground">
              {linhas.length} {linhas.length === 1 ? "sala" : "salas"} no escopo
            </p>

            <div className="border-t border-border pt-3">
              <h3 className="text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase">
                Versões do mapa
              </h3>
              {versoes.length ? (
                <ul className="mt-1">
                  {versoes.map((v) => (
                    <li
                      key={v.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-border py-1.5 text-sm last:border-b-0"
                    >
                      <span className="flex items-center gap-2">
                        <b>Versão {v.numero}</b>
                        {v.vigente ? <StatusChip tom="ok">vigente</StatusChip> : null}
                        {v.observacao ? <span className="text-muted-foreground">{v.observacao}</span> : null}
                      </span>
                      <span className="text-muted-foreground">
                        {dataEmDia(v.divulgadaEm)} · {v.divulgadaPor.nome} ·{" "}
                        {v.mudancas === null
                          ? "Sem comparação"
                          : v.mudancas.length === 1
                            ? "1 mudança"
                            : `${v.mudancas.length} mudanças`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Nenhuma versão divulgada neste semestre.</p>
              )}
            </div>
          </div>
        </SectionCard>
      </div>
    </TooltipProvider>
  );
}

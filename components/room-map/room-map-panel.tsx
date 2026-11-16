"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Download, History, DoorOpen } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Notice } from "@/components/shared/notice";
import { StatusChip } from "@/components/shared/status-chip";
import { FilterSelect } from "@/components/shared/filter-select";
import { ExportarMapaDialog } from "@/components/room-map/exportar-dialog";
import {
  AvisoVersaoMapa,
  MarcarVersaoButton,
} from "@/components/allocation/marcar-versao-button";
import {
  dataEmDia,
  useMudancasPendentes,
  useVersaoDivulgada,
  useVersoesMapa,
} from "@/components/allocation/versoes-store";
import { Button, buttonVariants } from "@/components/ui/button";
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

import { useBlocos } from "../registry/registry-store";
import { cursos, ordemTurno, type Turno } from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import { explicacoesSalas } from "../calendar/calendar-data";
import { TODAS } from "../shared/filter-neutral";
import {
  alunosDaCelula,
  linhasDoMapa,
  observacaoDaCelula,
  textoCelulaMapa,
  turmasSemSala,
  type LinhaMapa,
} from "./map-logic";

const tamanhosPagina = [25, 50, 100];

function AcaoIndisponivel({
  rotulo,
  motivo,
  icone: Icone,
  variante = "outline",
}: {
  rotulo: string;
  motivo: string;
  icone: typeof Download;
  variante?: "outline" | "default";
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant={variante} aria-disabled>
          <Icone />
          {rotulo}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-64 text-[13px]">
        {motivo}
      </TooltipContent>
    </Tooltip>
  );
}

export function RoomMapPanel() {
  const turmas = useTurmas();
  const blocos = useBlocos();
  const [bloco, setBloco] = useState("");
  const [curso, setCurso] = useState("");
  const [turno, setTurno] = useState("");
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [exportando, setExportando] = useState(false);
  const divulgada = useVersaoDivulgada();
  const versoes = useVersoesMapa();
  const mudancasPendentes = useMudancasPendentes();

  const linhas = linhasDoMapa({ bloco, curso, turmas });
  const visiveis = linhas.slice(0, porPagina);
  const semSala = turmasSemSala({ turno, curso }, turmas);
  const escopo = [
    bloco ? blocos[bloco] : "todos os blocos",
    curso || "todos os cursos",
    turno || "todos os turnos",
  ].join(" · ");

  const linhasRender = useMemo(() => {
    const saida: Array<
      | { tipo: "bloco"; chave: string; nome: string }
      | { tipo: "sala"; chave: string; linha: LinhaMapa }
    > = [];
    let blocoAnterior = "";
    for (const linha of visiveis) {
      if (!bloco && linha.sala.bloco !== blocoAnterior) {
        blocoAnterior = linha.sala.bloco;
        saida.push({
          tipo: "bloco",
          chave: `bloco-${linha.sala.bloco}`,
          nome: blocos[linha.sala.bloco],
        });
      }
      saida.push({ tipo: "sala", chave: linha.sala.codigo, linha });
    }
    return saida;
  }, [visiveis, bloco, blocos]);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {semSala.length ? (
          <Notice tom="critico" titulo="Turmas sem sala de referência">
            <span className="flex flex-wrap gap-x-2">
              {semSala.map((t) => (
                <Link key={t.id} href={`/alocacao/turmas/${t.id}/alocar`} className="underline">
                  {t.codigo}
                </Link>
              ))}
            </span>
          </Notice>
        ) : null}

        <AvisoVersaoMapa />

        {exportando ? (
          <ExportarMapaDialog
            turmas={turmas}
            filtros={{ bloco, curso, turno }}
            versao={divulgada}
            onFechar={() => setExportando(false)}
          />
        ) : null}

        <SectionCard>
          <SectionTitle
            titulo="Mapa de salas"
            descricao={`Escopo: ${escopo} · versão ${divulgada} divulgada em ${dataEmDia(
              versoes[0].data,
            )} · ${
              mudancasPendentes.length === 0
                ? "mapa divulgado em dia"
                : mudancasPendentes.length === 1
                  ? "1 mudança ainda não divulgada"
                  : `${mudancasPendentes.length} mudanças ainda não divulgadas`
            }`}
            info={{ assunto: "mapa", texto: explicacoesSalas.mapa }}
            acao={
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/salas/mapa/versoes"
                  className={cn(buttonVariants({ variant: "outline" }))}
                >
                  <History />
                  Versões
                </Link>
                <AcaoIndisponivel
                  rotulo="Placas das salas"
                  icone={DoorOpen}
                  motivo="A placa de porta sai de um serviço de impressão que ainda não existe nesta versão."
                />
                <Button type="button" variant="outline" onClick={() => setExportando(true)}>
                  <Download />
                  Exportar
                </Button>
                <MarcarVersaoButton />
              </div>
            }
          />

          <div className="flex flex-wrap items-center gap-2.5 border-b px-5 py-4">
            <FilterSelect
              rotulo="Bloco"
              legenda="Todos os blocos"
              valor={bloco}
              opcoes={Object.keys(blocos)}
              rotuloDe={(sigla) => blocos[sigla]}
              onChange={setBloco}
            />
            <FilterSelect
              rotulo="Curso"
              legenda="Todos os cursos"
              valor={curso}
              opcoes={cursos}
              onChange={setCurso}
            />
            <div
              className="flex rounded-lg border border-border bg-secondary p-0.5"
              role="group"
              aria-label="Turno"
            >
              {[TODAS, ...ordemTurno].map((opcao) => {

                const valor = opcao === TODAS ? "" : opcao;
                return (
                  <button
                    key={opcao}
                    type="button"
                    aria-pressed={turno === valor}
                    onClick={() => setTurno(valor)}
                    className={cn(
                      "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                      turno === valor
                        ? "bg-primary text-primary-foreground"
                        : "text-secondary-foreground hover:bg-secondary",
                    )}
                  >
                    {opcao === TODAS ? "Todos" : opcao}
                  </button>
                );
              })}
            </div>
            <FilterSelect
              rotulo="Salas por página"
              legenda="Salas por página"
              valor={String(porPagina)}
              opcoes={tamanhosPagina.map(String)}
              onChange={(v) => setPorPagina(Number(v))}
            />
          </div>

          <div className="px-5 py-4">
            <div className="mb-3 text-center text-[12px] tracking-[0.06em] text-muted-foreground uppercase">
              Instituto Federal de Alagoas · Campus Maceió
              <span className="block">Departamento de Apoio Acadêmico</span>
              <span className="mt-1 block text-[13px] font-semibold text-foreground normal-case">
                Salas · Turmas · 2026.1/2026.2
              </span>
              <span className="block text-[11.5px]">{escopo.toUpperCase()}</span>
            </div>

            {visiveis.length ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sala</TableHead>
                      <TableHead className="text-right">Cadeiras</TableHead>
                      {turno ? (
                        <>
                          <TableHead>Turma</TableHead>
                          <TableHead>Curso</TableHead>
                          <TableHead className="text-right">Alunos considerados</TableHead>
                          <TableHead>Observação</TableHead>
                        </>
                      ) : (
                        ordemTurno.map((t) => <TableHead key={t}>{t}</TableHead>)
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhasRender.map((item) => {
                      if (item.tipo === "bloco") {
                        return (
                          <tr key={item.chave}>
                            <td
                              colSpan={turno ? 6 : 5}
                              className="bg-secondary/60 px-3 py-1.5 text-[12px] font-bold tracking-[0.04em] text-muted-foreground uppercase"
                            >
                              {item.nome}
                            </td>
                          </tr>
                        );
                      }
                      const linha = item.linha;
                      const celula = turno ? linha.celulas[turno as Turno] : null;
                      return (
                        <Fragment key={item.chave}>
                          <TableRow>
                            <TableCell>
                              <b className="font-mono">{linha.sala.codigo}</b>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {linha.sala.cadeiras ?? "?"}
                            </TableCell>
                            {turno && celula ? (
                              <>
                                <TableCell>
                                  {celula.turmas.length ? (
                                    <b>{textoCelulaMapa(celula, linha.sala)}</b>
                                  ) : (
                                    textoCelulaMapa(celula, linha.sala)
                                  )}
                                </TableCell>
                                <TableCell>{celula.cursos.join(", ")}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {celula.turmas.length
                                    ? (alunosDaCelula(celula) ?? "?")
                                    : ""}
                                </TableCell>
                                <TableCell>
                                  {observacaoDaCelula(celula, linha.sala) ? (
                                    <span
                                      className={cn(
                                        observacaoDaCelula(celula, linha.sala) ===
                                          "Acima da capacidade"
                                          ? "font-bold text-destructive"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      {observacaoDaCelula(celula, linha.sala)}
                                    </span>
                                  ) : null}
                                </TableCell>
                              </>
                            ) : (
                              ordemTurno.map((t) => (
                                <TableCell key={t}>
                                  {linha.celulas[t].turmas.length ? (
                                    <b>{textoCelulaMapa(linha.celulas[t], linha.sala)}</b>
                                  ) : (
                                    <span
                                      className={cn(
                                        !linha.celulas[t].usoFixo &&
                                          !linha.celulas[t].destinacao &&
                                          "text-muted-foreground",
                                      )}
                                    >
                                      {textoCelulaMapa(linha.celulas[t], linha.sala)}
                                    </span>
                                  )}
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

            <p className="pt-3 text-right text-[12px] text-muted-foreground">
              {linhas.length} {linhas.length === 1 ? "sala" : "salas"} no escopo
            </p>

            <div className="border-t border-border pt-3">
              <h3 className="text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase">
                Versões do mapa
              </h3>
              <ul className="mt-1">
                {versoes.map((v, indice) => (
                  <li
                    key={v.versao}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-border py-1.5 text-sm last:border-b-0"
                  >
                    <span className="flex items-center gap-2">
                      <b>Versão {v.versao}</b>
                      {indice === 0 ? <StatusChip tom="ok">vigente</StatusChip> : null}
                      {v.observacao ? (
                        <span className="text-muted-foreground">{v.observacao}</span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground">
                      {dataEmDia(v.data)} · {v.por} ·{" "}
                      {v.mudancas.length === 1
                        ? "1 mudança"
                        : `${v.mudancas.length} mudanças`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </SectionCard>
      </div>
    </TooltipProvider>
  );
}

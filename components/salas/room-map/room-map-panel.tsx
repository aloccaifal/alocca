"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Download, CircleCheck, History, DoorOpen } from "lucide-react";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { Notice } from "@/components/salas/notice";
import { FilterSelect } from "@/components/salas/filter-select";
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

import { useBlocos } from "../registry/registry-store";
import { cursos, ordemTurno, type Turno } from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import { explicacoesSalas } from "../calendar/calendar-data";
import { TODAS } from "../filter-neutral";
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

/**
 * Mapa de salas: o documento que o campus consulta. Uma linha por sala; o que
 * muda entre um turno e outro é a célula, não a tela.
 */
export function RoomMapPanel() {
  const turmas = useTurmas();
  const blocos = useBlocos();
  const [bloco, setBloco] = useState("");
  const [curso, setCurso] = useState("");
  const [turno, setTurno] = useState("");
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);

  const linhas = linhasDoMapa({ bloco, curso, turmas });
  const visiveis = linhas.slice(0, porPagina);
  const semSala = turmasSemSala({ turno, curso }, turmas);
  const escopo = [
    bloco ? blocos[bloco] : "todos os blocos",
    curso || "todos os cursos",
    turno || "todos os turnos",
  ].join(" · ");

  /** As linhas da tabela, com a cabeça de bloco intercalada quando se vê tudo. */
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

        <SectionCard>
          <SectionTitle
            titulo="Mapa de salas"
            descricao={`Escopo: ${escopo}`}
            info={{ assunto: "mapa", texto: explicacoesSalas.mapa }}
            acao={
              <div className="flex flex-wrap items-center gap-2">
                <AcaoIndisponivel
                  rotulo="Versões"
                  icone={History}
                  motivo="Ainda não existe histórico de versões do mapa no sistema: sem o serviço de versões, não há o que consultar."
                />
                <AcaoIndisponivel
                  rotulo="Placas das salas"
                  icone={DoorOpen}
                  motivo="A placa de porta sai de um serviço de impressão que ainda não existe nesta versão."
                />
                <AcaoIndisponivel
                  rotulo="Exportar"
                  icone={Download}
                  motivo="Ainda não existe exportação de arquivo no sistema: sem o serviço de arquivos, exportar fica desativado."
                />
                <AcaoIndisponivel
                  rotulo="Marcar versão como divulgada"
                  icone={CircleCheck}
                  variante="default"
                  motivo="Divulgar é um ato com data e responsável: sem o serviço de versões, marcar a versão fica desativado."
                />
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
                /* "Todos" é o filtro neutro: guarda vazio, não a palavra. */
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
          </div>
        </SectionCard>
      </div>
    </TooltipProvider>
  );
}

"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Notice } from "@/components/salas/notice";
import { FilterSelect } from "@/components/salas/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "cn";

import { useBlocos } from "../registry/registry-store";
import { dias, horariosPorTurno } from "../classes/detail-data";
import { turnos, type Turno } from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import {
  DATA_HOJE,
  PRIMEIRO_DIA_LETIVO,
  ULTIMO_DIA_LETIVO,
  explicacoesSalas,
} from "../calendar/calendar-data";
import {
  diaLetivo,
  diaSemAulaNa,
  proximoDiaLetivo,
  rotuloData,
  rotuloDataLonga,
  segundaDaSemana,
  somarDias,
} from "../calendar/calendar-logic";
import {
  ocupacaoDaSala,
  type CelulaOcupacao,
  type TipoCelula,
} from "../calendar/occupancy-logic";
import {
  desfazerExcecao,
  desfazerRemanejamento,
  desfazerTroca,
} from "../calendar/eventuality-store";
import { useOcupacaoViva } from "../calendar/occupancy-sources";
import { legendaAgenda } from "./agenda-data";
import { eventualidadesDoDia, salasDaAgenda } from "./agenda-logic";
import { OccurrenceDialog } from "./occurrence-dialog";

type Modo = "dia" | "semana";

/** O que a cor da célula diz — é a legenda, não decoração. */
const tonsCelula: Record<TipoCelula, string> = {
  aula: "bg-primary/12 text-foreground",
  reserva: "bg-info-bg text-info",
  fixo: "bg-secondary text-secondary-foreground",
  excecao: "bg-warning-bg text-warning",
  fora: "bg-warning-bg/70 text-warning",
  vaga: "bg-secondary/60 text-muted-foreground",
  livre: "bg-card text-muted-foreground",
  indisponivel: "bg-destructive-bg text-destructive",
  "sem-aula": "bg-secondary/50 text-muted-foreground",
};

function CelulaAgenda({
  sala,
  celula,
  onAbrir,
}: {
  sala: string;
  celula: CelulaOcupacao;
  onAbrir: () => void;
}) {
  return (
    <td className="p-[3px]">
      <button
        type="button"
        onClick={onAbrir}
        aria-label={`${sala}, ${celula.periodo}ª aula: ${celula.texto}`}
        className={cn(
          "grid h-full min-h-[52px] w-full place-content-center gap-0.5 rounded-[7px] px-1.5 py-2 text-center align-middle transition-opacity hover:opacity-80",
          tonsCelula[celula.tipo],
        )}
      >
        <span className="text-[12.5px] leading-[1.25] font-semibold">
          {celula.texto}
        </span>
        {celula.detalhe ? (
          <span className="text-[11px] leading-[1.2] font-medium opacity-80">
            {celula.detalhe}
          </span>
        ) : null}
      </button>
    </td>
  );
}

/**
 * Agenda acadêmica: o dia real de cada sala. A grade é a ocupação calculada na
 * hora — nada desenhado à parte — e a coluna da direita é o que o dia tem de
 * diferente do horário oficial.
 */
export function SchedulePanel({
  dataInicial,
  turnoInicial = "Manhã",
}: {
  dataInicial?: string;
  turnoInicial?: string;
}) {
  const turmas = useTurmas();
  const blocos = useBlocos();
  /* A grade é recalculada quando alguém escreve em qualquer loja que ela lê. */
  useOcupacaoViva();
  const [modo, setModo] = useState<Modo>("dia");
  const [data, setData] = useState(dataInicial ?? DATA_HOJE);
  const [turno, setTurno] = useState<Turno>(turnoInicial as Turno);
  const [bloco, setBloco] = useState("BPRI");
  const [turmaFiltro, setTurmaFiltro] = useState("");
  const [sala, setSala] = useState("BPRI-1-24");
  const [aberta, setAberta] = useState<{
    sala: string;
    turno: Turno;
    data: string;
    celula: CelulaOcupacao;
  } | null>(null);

  const dia = diaLetivo(data);
  const semAula = diaSemAulaNa(data);
  const passado = data < DATA_HOJE;
  const segunda = segundaDaSemana(data);

  let salas = salasDaAgenda({ bloco });
  if (modo === "dia" && turmaFiltro) {
    salas = salas.filter((s) =>
      ocupacaoDaSala(s.codigo, turno, data, turmas).some(
        (c) => c.turma === turmaFiltro,
      ),
    );
  }

  const turmasDoTurno = turmas.filter((t) => t.turno === turno);
  const salasAtivas = salasDaAgenda();
  const eventos =
    modo === "dia"
      ? eventualidadesDoDia(data, turmas)
      : dias
          .flatMap((_, i) => eventualidadesDoDia(somarDias(segunda, i), turmas))
          /* A semana é de uma sala só: o evento entra se toca esta sala. */
          .filter((e) => e.salas.includes(sala) || e.tipo === "Dia sem aula");

  return (
    <TooltipProvider delayDuration={200}>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
        <SectionCard>
          <SectionTitle
            titulo={
              modo === "dia"
                ? `${rotuloDataLonga(data)} · ${turno}`
                : `Semana de ${rotuloData(segunda)} · ${sala}`
            }
            descricao="Cada faixa é o que acontece naquela sala, naquela hora."
            extra={
              <div className="flex flex-wrap items-center gap-1.5">
                {legendaAgenda.map((item) => (
                  <span
                    key={item}
                    className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "size-2.5 rounded-[3px]",
                        item === "Aula"
                          ? tonsCelula.aula
                          : item === "Reserva"
                            ? tonsCelula.reserva
                            : item === "Uso fixo"
                              ? tonsCelula.fixo
                              : item === "Exceção"
                                ? tonsCelula.excecao
                                : item === "Turma fora"
                                  ? tonsCelula.fora
                                  : tonsCelula.livre,
                      )}
                    />
                    {item}
                  </span>
                ))}
              </div>
            }
          />

          <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b px-5 py-4">
            <div
              className="flex rounded-lg border border-border bg-secondary p-0.5"
              role="group"
              aria-label="Visão"
            >
              {(["dia", "semana"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={modo === m}
                  onClick={() => setModo(m)}
                  className={cn(
                    "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                    modo === m
                      ? "bg-primary text-primary-foreground"
                      : "text-secondary-foreground hover:bg-secondary",
                  )}
                >
                  {m === "dia" ? "Dia" : "Semana da sala"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Anterior"
                onClick={() => setData((d) => proximoDiaLetivo(d, modo === "semana" ? -7 : -1))}
              >
                <ChevronLeft />
              </Button>
              <Input
                type="date"
                aria-label="Data"
                value={data}
                min={PRIMEIRO_DIA_LETIVO}
                max={ULTIMO_DIA_LETIVO}
                onChange={(e) => e.target.value && setData(e.target.value)}
                className="w-[160px]"
              />
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Próximo"
                onClick={() => setData((d) => proximoDiaLetivo(d, modo === "semana" ? 7 : 1))}
              >
                <ChevronRight />
              </Button>
              <Button size="sm" variant="outline" onClick={() => setData(DATA_HOJE)}>
                Hoje
              </Button>
            </div>

            {modo === "dia" ? (
              <>
                <div
                  className="flex rounded-lg border border-border bg-secondary p-0.5"
                  role="group"
                  aria-label="Turno"
                >
                  {turnos.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={turno === t}
                      onClick={() => setTurno(t)}
                      className={cn(
                        "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                        turno === t
                          ? "bg-primary text-primary-foreground"
                          : "text-secondary-foreground hover:bg-secondary",
                      )}
                    >
                      {t}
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
                <FilterSelect
                  rotulo="Turma"
                  legenda="Todas as turmas"
                  valor={turmaFiltro}
                  opcoes={turmasDoTurno.map((t) => t.codigo)}
                  onChange={setTurmaFiltro}
                />
              </>
            ) : (
              <FilterSelect
                rotulo="Sala"
                legenda="Escolha a sala"
                valor={sala}
                opcoes={salasAtivas.map((s) => s.codigo)}
                onChange={setSala}
              />
            )}
          </div>

          {passado ? (
            <div className="px-5 pt-4">
              <Notice tom="info" titulo="Data passada: só consulta.">
                Eventualidades e mudanças do horário não alteram o que já aconteceu.
                Hoje é {rotuloData(DATA_HOJE)}.
              </Notice>
            </div>
          ) : null}

          {modo === "dia" && !dia ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo="Fim de semana">
                Não há aulas regulares. Escolha um dia útil.
              </Notice>
            </div>
          ) : null}

          {modo === "dia" && dia && semAula ? (
            <div className="px-5 pt-4">
              <Notice tom="info" titulo={`${rotuloData(data)} é dia sem aula.`}>
                {semAula.motivo}. As salas ficam livres e só aceitam reservas.
              </Notice>
            </div>
          ) : null}

          {modo === "dia" && dia ? (
            <div className="overflow-x-auto px-5 py-4">
              {salas.length ? (
                <table className="w-full min-w-[760px] border-separate border-spacing-[3px] text-center">
                  <thead>
                    <tr>
                      <th className="w-[110px] text-left text-[12.5px] font-medium text-muted-foreground">
                        Sala
                      </th>
                      {horariosPorTurno[turno].map((a) => (
                        <th
                          key={a.periodo}
                          className="text-[12.5px] font-medium text-muted-foreground"
                        >
                          {a.periodo}ª
                          <span className="block text-[11px] font-normal opacity-70">
                            {a.horario}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {salas.map((s) => {
                      const grade = ocupacaoDaSala(s.codigo, turno, data, turmas);
                      return (
                        <tr key={s.codigo}>
                          <td className="text-left align-middle">
                            <span className="font-mono text-[13px] font-semibold">
                              {s.codigo}
                            </span>
                            <span className="block text-[11px] text-muted-foreground">
                              {s.cadeiras ?? "?"} cad.
                            </span>
                          </td>
                          {grade.map((celula) => (
                            <CelulaAgenda
                              key={celula.periodo}
                              sala={s.codigo}
                              celula={celula}
                              onAbrir={() =>
                                setAberta({
                                  sala: s.codigo,
                                  turno,
                                  data,
                                  celula,
                                })
                              }
                            />
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhuma sala com esses filtros.
                  {turmaFiltro
                    ? " A turma não tem aula neste turno e dia."
                    : " Mude o bloco."}
                </p>
              )}
            </div>
          ) : null}

          {modo === "semana" ? (
            <div className="overflow-x-auto px-5 py-4">
              <table className="w-full min-w-[720px] border-separate border-spacing-[3px] text-center">
                <thead>
                  <tr>
                    <th className="w-[110px] text-left text-[12.5px] font-medium text-muted-foreground">
                      Faixa
                    </th>
                    {dias.map((d, i) => {
                      const diaSemana = somarDias(segunda, i);
                      return (
                        <th
                          key={d}
                          className={cn(
                            "text-[12.5px] font-medium",
                            diaSemana === DATA_HOJE
                              ? "text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {d}
                          <span className="block text-[11px] font-normal opacity-70">
                            {rotuloData(diaSemana).slice(0, 5)}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {turnos.map((t) =>
                    horariosPorTurno[t].map((a) => (
                      <tr key={`${t}-${a.periodo}`}>
                        <td className="text-left align-middle text-[12px] text-muted-foreground">
                          {t.slice(0, 3).toLowerCase()} · {a.periodo}ª
                        </td>
                        {dias.map((_, i) => {
                          const diaSemana = somarDias(segunda, i);
                          const celula = ocupacaoDaSala(sala, t, diaSemana, turmas)[
                            a.periodo - 1
                          ];
                          return (
                            <CelulaAgenda
                              key={`${t}-${a.periodo}-${i}`}
                              sala={sala}
                              celula={celula}
                              onAbrir={() =>
                                setAberta({ sala, turno: t, data: diaSemana, celula })
                              }
                            />
                          );
                        })}
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard>
          <SectionTitle
            titulo="Eventualidades"
            descricao={modo === "dia" ? "Deste dia" : "Desta semana na sala"}
            info={{ assunto: "eventualidade", texto: explicacoesSalas.eventualidade }}
          />
          <div className="flex max-h-[520px] flex-col gap-2.5 overflow-y-auto px-5 py-4">
            {eventos.length ? (
              eventos.map((evento) => {
                const desfazer = evento.desfazer;
                return (
                  <div
                    key={evento.id}
                    className="flex flex-wrap items-start justify-between gap-2"
                  >
                    <span className="grid gap-0.5">
                      <StatusChip tom={evento.tom}>{evento.tipo}</StatusChip>
                      <span className="text-[12.5px]">{evento.texto}</span>
                    </span>
                    {desfazer ? (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          if (desfazer.tipo === "excecao") desfazerExcecao(desfazer.id);
                          else if (desfazer.tipo === "troca") desfazerTroca(desfazer.id);
                          else desfazerRemanejamento(desfazer.id);
                        }}
                      >
                        Desfazer
                      </Button>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma eventualidade. A agenda segue o horário e a alocação.
              </p>
            )}
          </div>
        </SectionCard>
      </div>

      {aberta ? (
        <OccurrenceDialog
          sala={aberta.sala}
          turno={aberta.turno}
          data={aberta.data}
          periodo={aberta.celula.periodo}
          celula={aberta.celula}
          turmas={turmas}
          onFechar={() => setAberta(null)}
        />
      ) : null}
    </TooltipProvider>
  );
}

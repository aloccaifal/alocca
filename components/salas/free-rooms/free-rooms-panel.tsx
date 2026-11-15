"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { Notice } from "@/components/salas/notice";
import { StatusChip } from "@/components/salas/status-chip";
import { FilterSelect } from "@/components/salas/filter-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "cn";

import { useBlocos, useCatalogo } from "../registry/registry-store";
import { defeitosDaSala } from "../allocation/logic";
import { horariosPorTurno } from "../classes/detail-data";
import { turnos, type Turno } from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import {
  ULTIMO_DIA_LETIVO,
  PRIMEIRO_DIA_LETIVO,
  explicacoesSalas,
} from "../calendar/calendar-data";
import {
  diaLetivo,
  diaSemAulaNa,
  rotuloData,
  rotuloDataLonga,
  rotuloFaixas,
} from "../calendar/calendar-logic";
import { salasLivresEm, type CelulaOcupacao, type TipoCelula } from "../calendar/occupancy-logic";
import { useOcupacaoViva } from "../calendar/occupancy-sources";

const tamanhosPagina = [10, 25, 50];

/** O que a faixa é, dito de uma vez — é a coluna "por que está livre". */
const rotuloMotivo: Record<TipoCelula, string> = {
  livre: "livre",
  aula: "aula",
  vaga: "aula vaga",
  fora: "turma fora da sala",
  excecao: "exceção na data",
  "sem-aula": "dia sem aula",
  fixo: "uso fixo",
  reserva: "reserva",
  indisponivel: "sala indisponível",
}

function motivosDasCelulas(celulas: CelulaOcupacao[]): string {
  const vistos: string[] = []
  for (const c of celulas) {
    const rotulo = rotuloMotivo[c.tipo]
    if (!vistos.includes(rotulo)) vistos.push(rotulo)
  }
  return vistos.join(", ")
}

/**
 * Salas livres: a pergunta é "onde cabe a aula neste dia e nestas faixas".
 * A resposta vem da mesma ocupação que a Agenda mostra, então a sala que a
 * Agenda mostra tomada não aparece aqui como livre.
 */
export function FreeRoomsPanel({
  dataInicial,
  turnoInicial = "Manhã",
}: {
  dataInicial?: string
  turnoInicial?: string
}) {
  const turmas = useTurmas();
  const blocos = useBlocos();
  /* Só o que ainda está no formulário de vistoria pode ser pedido. */
  const itensVistoria = useCatalogo().filter((i) => i.ativo).map((i) => i.nome);
  /* Assina as lojas de ocupação: o que uma delas escreve re-renderiza esta tela. */
  useOcupacaoViva();
  const [data, setData] = useState(dataInicial ?? "2026-04-15");
  const [turno, setTurno] = useState<Turno>((turnoInicial as Turno) ?? "Manhã");
  const [faixas, setFaixas] = useState<number[]>([1, 2]);
  const [participantes, setParticipantes] = useState("30");
  const [itens, setItens] = useState<string[]>([]);
  const [bloco, setBloco] = useState("");
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);

  const dia = diaLetivo(data);
  const semAula = diaSemAulaNa(data);
  const cadeiras = participantes ? Number(participantes) : null;

  /*
   * Calculado a cada render, não memoizado: a resposta depende das lojas de
   * ocupação, que a tela lê por fora do closure. Memoizar aqui é o que deixaria
   * a lista velha quando alguém reservasse ou encaixasse uma sala.
   */
  const resultado = salasLivresEm({
    data,
    turno,
    faixas,
    turmas,
    filtro: { cadeiras, bloco, tipo: "", itens },
  });

  /* A que comporta o pedido vem primeiro; entre as que comportam, a menor que serve. */
  const ordenadas = useMemo(
    () =>
      [...resultado.livres].sort((a, b) => {
        const sobraA = a.sala.cadeiras === null ? 999 : a.sala.cadeiras;
        const sobraB = b.sala.cadeiras === null ? 999 : b.sala.cadeiras;
        return sobraA - sobraB;
      }),
    [resultado.livres],
  );

  const exibidas = ordenadas.slice(0, porPagina);
  const horarios = horariosPorTurno[turno];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        <SectionCard>
          <SectionTitle
            titulo="Procure a sala"
            descricao="Data, faixas e o que a aula precisa encontrar funcionando."
            info={{ assunto: "sala livre", texto: explicacoesSalas.salaLivre }}
          />
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4 border-b px-5 py-4">
            <div className="grid gap-1.5">
              <Label htmlFor="livre-data" className="text-[12.5px]">
                Data
              </Label>
              <Input
                id="livre-data"
                type="date"
                value={data}
                min={PRIMEIRO_DIA_LETIVO}
                max={ULTIMO_DIA_LETIVO}
                onChange={(e) => e.target.value && setData(e.target.value)}
                className="w-[168px]"
              />
            </div>

            <FilterSelect
              rotulo="Turno"
              legenda="Turno"
              valor={turno}
              opcoes={turnos}
              onChange={(novo) => {
                setTurno(novo as Turno);
                setFaixas([1]);
              }}
            />

            <div className="grid gap-1.5">
              <span className="text-[12.5px] text-muted-foreground">
                Faixas de horário
              </span>
              <div className="flex flex-wrap gap-1.5">
                {horarios.map((a) => {
                  const marcada = faixas.includes(a.periodo);
                  return (
                    <button
                      key={a.periodo}
                      type="button"
                      aria-pressed={marcada}
                      onClick={() =>
                        setFaixas((atual) =>
                          atual.includes(a.periodo)
                            ? atual.filter((p) => p !== a.periodo)
                            : [...atual, a.periodo].sort((x, y) => x - y),
                        )
                      }
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors",
                        marcada
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/70",
                      )}
                    >
                      {a.periodo}ª · {a.horario}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="livre-participantes" className="text-[12.5px]">
                Participantes
              </Label>
              <Input
                id="livre-participantes"
                type="number"
                min={1}
                value={participantes}
                onChange={(e) => setParticipantes(e.target.value)}
                className="w-[120px]"
              />
            </div>

            <div className="grid gap-1.5">
              <span className="text-[12.5px] text-muted-foreground">
                Itens em funcionamento
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {itensVistoria.map((item) => (
                  <label key={item} className="flex items-center gap-1.5 text-[12.5px]">
                    <Checkbox
                      checked={itens.includes(item)}
                      onCheckedChange={(marcado) =>
                        setItens((atual) =>
                          marcado === true
                            ? [...atual, item]
                            : atual.filter((i) => i !== item),
                        )
                      }
                    />
                    {item}
                  </label>
                ))}
              </div>
            </div>

            <FilterSelect
              rotulo="Bloco"
              legenda="Todos os blocos"
              valor={bloco}
              opcoes={Object.keys(blocos)}
              rotuloDe={(sigla) => blocos[sigla]}
              onChange={setBloco}
            />
          </div>

          {!dia ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo="Fim de semana.">
                O campus não tem aulas regulares aos sábados e domingos. Escolha um dia
                útil.
              </Notice>
            </div>
          ) : null}

          {dia && semAula ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo={`${rotuloData(data)} é dia sem aula.`}>
                {semAula.motivo}. Todas as salas ativas ficam livres para reserva.
              </Notice>
            </div>
          ) : null}

          {dia && !faixas.length ? (
            <div className="px-5 py-4">
              <Notice tom="atencao" titulo="Escolha ao menos uma faixa de horário.">
                Sem faixa não há como dizer que a sala está livre.
              </Notice>
            </div>
          ) : null}
        </SectionCard>

        {dia && faixas.length ? (
          <SectionCard>
            <SectionTitle
              titulo={`${resultado.livres.length} ${
                resultado.livres.length === 1 ? "sala livre" : "salas livres"
              }`}
              descricao={`${rotuloDataLonga(data)} · ${rotuloFaixas(turno, faixas)}`}
            />
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sala</TableHead>
                    <TableHead>Bloco</TableHead>
                    <TableHead className="text-right">Cadeiras</TableHead>
                    <TableHead>Por que está livre</TableHead>
                    <TableHead>Itens com defeito</TableHead>
                    <TableHead>
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exibidas.length ? (
                    exibidas.map(({ sala, celulas }) => {
                      const defeitos = defeitosDaSala(sala);
                      const busca = new URLSearchParams({
                        nova: "1",
                        sala: sala.codigo,
                        data,
                        turno,
                        faixas: [...faixas].join(","),
                      });
                      return (
                        <TableRow key={sala.codigo}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <b className="font-mono">{sala.codigo}</b>
                              {sala.tipo === "Laboratório" ? (
                                <StatusChip tom="info">laboratório</StatusChip>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {blocos[sala.bloco]}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sala.cadeiras ?? "?"}
                            {cadeiras && sala.cadeiras !== null && sala.cadeiras < cadeiras ? (
                              <StatusChip tom="atencao" className="ml-2">
                                menos que {cadeiras}
                              </StatusChip>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {motivosDasCelulas(celulas)}
                          </TableCell>
                          <TableCell>
                            {defeitos.length ? (
                              <span className="text-warning">{defeitos.join(", ")}</span>
                            ) : (
                              <span className="text-muted-foreground">nenhum</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                            >
                              <Link href={`/salas/reservas?${busca.toString()}`}>
                                Reservar
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center">
                        <div className="grid gap-1">
                          <b>Nenhuma sala livre</b>
                          <span className="text-sm text-muted-foreground">
                            Tente outras faixas de horário, outro bloco ou menos
                            participantes.
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3">
              <span className="text-[12.5px] text-muted-foreground">
                {resultado.fora.length}{" "}
                {resultado.fora.length === 1
                  ? "sala ficou de fora"
                  : "salas ficaram de fora"}{" "}
                — ocupada, desativada ou sem o item pedido.
              </span>
              {ordenadas.length > porPagina ? (
                <FilterSelect
                  rotulo="Salas por página"
                  legenda="Salas por página"
                  valor={String(porPagina)}
                  opcoes={tamanhosPagina.map(String)}
                  onChange={(v) => setPorPagina(Number(v))}
                />
              ) : null}
            </div>
          </SectionCard>
        ) : null}
      </div>
    </TooltipProvider>
  );
}

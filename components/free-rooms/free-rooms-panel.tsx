"use client";

import { useState, useTransition, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { disponibilidade, type cadastros } from "@aloca/contracts";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Notice } from "@/components/shared/notice";
import { StatusChip } from "@/components/shared/status-chip";
import { FilterSelect } from "@/components/shared/filter-select";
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

import { explicacoesSalas } from "../calendar/calendar-data";
import { diaLetivo, rotuloData, rotuloDataLonga } from "../calendar/calendar-logic";
import { TODAS } from "../shared/filter-neutral";
import { linkDeReserva, urlDaBusca, type BuscaDeSalas } from "./free-filters";

const tamanhosPagina = [10, 25, 50];

/** A busca já resolvida pela página: o turno e a data existem. */
export type BuscaResolvida = Omit<BuscaDeSalas, "data" | "turnoId"> & { data: string; turnoId: number };

export type OpcoesDaBusca = {
  blocos: { id: number; sigla: string; nome: string }[];
  itens: string[];
};

const motivos = disponibilidade.ROTULO_DO_MOTIVO_DA_FAIXA_LIVRE;

/**
 * A busca de salas livres numa data e em faixas de horário, como o serviço a responde. A busca mora na
 * URL: o botão Buscar a reescreve e a página relê o serviço. O texto "livre por quê" é o do serviço.
 */
export function FreeRoomsPanel(props: ComponentProps<typeof PainelDaBusca>) {
  // Outra busca na URL (voltar, avançar, link) remonta os controles com ela; a mesma busca com
  // resultado novo os deixa como estão, com o que o usuário ainda não buscou.
  return <PainelDaBusca key={urlDaBusca(props.busca)} {...props} />;
}

function PainelDaBusca({
  turnos,
  busca,
  resultado,
  erro,
  opcoes,
  aviso,
}: {
  /** Quando hoje cai fora do semestre de trabalho, a página abre noutro dia e diz por quê. */
  aviso?: string;
  turnos: cadastros.TurnoComFaixas[];
  busca: BuscaResolvida;
  /** As salas livres; nulo quando a busca não vale (fim de semana, sem faixa) ou foi recusada. */
  resultado: disponibilidade.SalasLivres | null;
  /** A recusa do serviço, por exemplo a data fora do semestre. */
  erro?: string;
  opcoes: OpcoesDaBusca;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [buscando, startTransition] = useTransition();

  const [data, setData] = useState(busca.data);
  const [turnoId, setTurnoId] = useState(busca.turnoId);
  const [faixas, setFaixas] = useState<number[]>(busca.faixas);
  const [participantes, setParticipantes] = useState(busca.participantes === undefined ? "" : String(busca.participantes));
  const [itens, setItens] = useState<string[]>(busca.itens);
  const [blocoId, setBlocoId] = useState<number | undefined>(busca.blocoId);
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [todas, setTodas] = useState(false);

  const turno = turnos.find((t) => t.id === turnoId) ?? turnos[0];
  const util = diaLetivo(data);
  const quantos = participantes && /^\d+$/.test(participantes) && Number(participantes) > 0 ? Number(participantes) : undefined;
  // O que a lista mostra é o resultado da busca da URL, e não o do formulário em edição.
  const turnoBuscado = turnos.find((t) => t.id === busca.turnoId) ?? turnos[0];

  function buscar() {
    const url = urlDaBusca({ data, turnoId: turno.id, faixas, participantes: quantos, blocoId, itens, enviada: true });
    startTransition(() => router.replace(url ? `${pathname}?${url}` : pathname, { scroll: false }));
  }

  const salas = resultado?.salas ?? [];
  const exibidas = todas ? salas : salas.slice(0, porPagina);
  const diaSemAula = resultado?.diasSemAula[0];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {aviso ? (
          <Notice tom="atencao" titulo="Fora do semestre de trabalho">
            {aviso}
          </Notice>
        ) : null}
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
                onChange={(e) => e.target.value && setData(e.target.value)}
                className="w-[168px]"
              />
            </div>

            <FilterSelect
              rotulo="Turno"
              legenda="Turno"
              valor={String(turno.id)}
              opcoes={turnos.map((t) => String(t.id))}
              rotuloDe={(v) => turnos.find((t) => String(t.id) === v)?.nome ?? v}
              onChange={(novo) => {
                // A opção neutra do seletor não é um turno: a busca sempre tem um.
                if (novo === TODAS) return;
                setTurnoId(Number(novo));
                setFaixas([1]);
              }}
            />

            <div className="grid gap-1.5">
              <span className="text-[12.5px] text-muted-foreground">Faixas de horário</span>
              <div className="flex flex-wrap gap-1.5">
                {turno.faixas.map((f) => {
                  const marcada = faixas.includes(f.ordem);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={marcada}
                      onClick={() =>
                        setFaixas((atual) =>
                          atual.includes(f.ordem)
                            ? atual.filter((p) => p !== f.ordem)
                            : [...atual, f.ordem].sort((x, y) => x - y),
                        )
                      }
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors",
                        marcada
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/70",
                      )}
                    >
                      {f.ordem}ª · {f.inicio}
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

            {opcoes.itens.length ? (
              <div className="grid gap-1.5">
                <span className="text-[12.5px] text-muted-foreground">Itens em funcionamento</span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {opcoes.itens.map((item) => (
                    <label key={item} className="flex items-center gap-1.5 text-[12.5px]">
                      <Checkbox
                        checked={itens.includes(item)}
                        onCheckedChange={(marcado) =>
                          setItens((atual) => (marcado === true ? [...atual, item] : atual.filter((i) => i !== item)))
                        }
                      />
                      {item}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {opcoes.blocos.length ? (
              <FilterSelect
                rotulo="Bloco"
                legenda="Todos os blocos"
                valor={blocoId === undefined ? TODAS : String(blocoId)}
                opcoes={opcoes.blocos.map((b) => String(b.id))}
                rotuloDe={(v) => opcoes.blocos.find((b) => String(b.id) === v)?.nome ?? v}
                onChange={(v) => setBlocoId(v === TODAS ? undefined : Number(v))}
              />
            ) : null}

            <Button type="button" disabled={!util || !faixas.length || buscando} onClick={buscar}>
              Buscar salas
            </Button>
          </div>

          {!util ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo="Fim de semana.">
                O campus não tem aulas regulares aos sábados e domingos. Escolha um dia útil.
              </Notice>
            </div>
          ) : null}

          {util && !faixas.length ? (
            <div className="px-5 py-4">
              <Notice tom="atencao" titulo="Escolha ao menos uma faixa de horário.">
                Sem faixa não há como dizer que a sala está livre.
              </Notice>
            </div>
          ) : null}

          {diaSemAula ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo={`${rotuloData(diaSemAula.data)} é dia sem aula.`}>
                {diaSemAula.motivo}. Todas as salas ativas ficam livres para reserva.
              </Notice>
            </div>
          ) : null}

          {erro ? (
            <div className="px-5 py-4">
              <Notice tom="critico" titulo="A busca foi recusada.">
                {erro}
              </Notice>
            </div>
          ) : null}
        </SectionCard>

        {resultado ? (
          <SectionCard>
            <SectionTitle
              titulo={`${salas.length} ${salas.length === 1 ? "sala livre" : "salas livres"}`}
              descricao={`${rotuloDataLonga(busca.data)} · ${rotuloDasFaixas(turnoBuscado, busca.faixas)}`}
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
                    exibidas.map(({ sala, cabe, motivos: porque }) => (
                      <TableRow key={sala.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <b className="font-mono">{sala.codigo}</b>
                            {sala.tipo === "laboratorio" ? <StatusChip tom="info">laboratório</StatusChip> : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {opcoes.blocos.find((b) => b.id === sala.bloco.id)?.nome ?? sala.bloco.sigla}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {sala.capacidade ?? "?"}
                          {cabe === false && busca.participantes ? (
                            <StatusChip tom="atencao" className="ml-2">
                              menos que {busca.participantes}
                            </StatusChip>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{porque.map((m) => motivos[m]).join(", ")}</TableCell>
                        <TableCell>
                          {sala.defeitos.length ? (
                            <span className="text-warning">{sala.defeitos.join(", ")}</span>
                          ) : (
                            <span className="text-muted-foreground">nenhum</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button asChild size="sm" variant="outline">
                            <Link href={linkDeReserva({ sala: sala.codigo, data: busca.data, turno: turnoBuscado.nome, faixas: busca.faixas })}>
                              Reservar
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center">
                        <div className="grid gap-1">
                          <b>Nenhuma sala livre</b>
                          <span className="text-sm text-muted-foreground">
                            Tente outras faixas de horário, outro bloco ou menos participantes.
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {salas.length > tamanhosPagina[0] ? (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3">
                <FilterSelect
                  rotulo="Salas por página"
                  legenda="Salas por página"
                  valor={String(porPagina)}
                  opcoes={tamanhosPagina.map(String)}
                  onChange={(v) => {
                    setTodas(false);
                    setPorPagina(Number(v));
                  }}
                />
                {!todas && salas.length > porPagina ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setTodas(true)}>
                    Mostrar todas as {salas.length} salas
                  </Button>
                ) : null}
              </div>
            ) : null}
          </SectionCard>
        ) : null}
      </div>
    </TooltipProvider>
  );
}

/** "1ª e 2ª aulas da manhã (07:00 às 08:40)", das faixas buscadas. */
function rotuloDasFaixas(turno: cadastros.TurnoComFaixas, ordens: number[]): string {
  const faixas = turno.faixas.filter((f) => ordens.includes(f.ordem));
  if (!faixas.length) return turno.nome;
  const nomes = faixas.map((f) => `${f.ordem}ª`);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0];
  return `${lista} ${faixas.length > 1 ? "aulas" : "aula"} da ${turno.nome.toLowerCase()} (${faixas[0].inicio} às ${faixas.at(-1)!.fim})`;
}

"use client";

import { type ComponentProps, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { disponibilidade } from "@aloca/contracts";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
import { Notice } from "@/components/shared/notice";
import { FilterSelect } from "@/components/shared/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "cn";

import { explicacoesSalas } from "../calendar/calendar-data";
import { rotuloData, rotuloDataLonga } from "../calendar/calendar-logic";
import { rotuloDasFaixasResumidas } from "../bookings/booking-form-logic";
import { TODAS } from "../shared/filter-neutral";
import { ExportarGradeSemanal } from "../room-map/export-grid-dialog";
import type { AcoesDaAgenda } from "./acoes";
import { diasDaSemana, diaUtilVizinho, segundaDaSemana, urlDosFiltros, type FiltrosDaAgenda } from "./agenda-filters";
import { legendaAgenda } from "./agenda-data";
import { celulaVisual, type CelulaVisual, type TipoDaCelula } from "./agenda-view";
import { OccurrenceDialog } from "./occurrence-dialog";
import { DesfazerDialog } from "./undo-dialog";

type Turno = { id: number; nome: string; faixas: { id: number; ordem: number; inicio: string; fim: string }[] };
type FiltrosResolvidos = FiltrosDaAgenda & { data: string };

const NOMES_DOS_DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"];

const tonsCelula: Record<TipoDaCelula, string> = {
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

type Aberta = {
  sala: disponibilidade.SalaDaAgenda;
  data: string;
  turno: { id: number; nome: string };
  faixa: disponibilidade.FaixaResumida;
  /** As faixas desta sala e data com a mesma aula, na ordem: a troca pode levar mais de uma (RF120). */
  faixasDaAula: disponibilidade.FaixaResumida[];
  visual: CelulaVisual;
  soConsulta: boolean;
};

function CelulaAgenda({ sala, ordem, visual, onAbrir }: { sala: string; ordem: number; visual: CelulaVisual; onAbrir: () => void }) {
  return (
    <td className="p-[3px]">
      <button
        type="button"
        onClick={onAbrir}
        aria-label={`${sala}, ${ordem}ª aula: ${visual.texto}${visual.detalhe ? `, ${visual.detalhe}` : ""}`}
        className={cn(
          "grid h-full min-h-[52px] w-full place-content-center gap-0.5 rounded-[7px] px-1.5 py-2 text-center align-middle transition-opacity hover:opacity-80",
          tonsCelula[visual.tipo],
        )}
      >
        <span className="text-[12.5px] leading-[1.25] font-semibold">{visual.texto}</span>
        {visual.detalhe ? <span className="text-[11px] leading-[1.2] font-medium opacity-80">{visual.detalhe}</span> : null}
        {visual.maisUsos ? <span className="text-[11px] font-semibold">+{visual.maisUsos}</span> : null}
      </button>
    </td>
  );
}

/** Os itens com defeito na última vistoria da sala (RF014), como nas sugestões de sala. */
function DefeitosDaSala({ defeitos, inline = false }: { defeitos: string[]; inline?: boolean }) {
  if (!defeitos.length) return null;
  return (
    <span className={cn("items-center gap-1 font-medium text-warning", inline ? "inline-flex" : "mt-0.5 flex text-[11px]")}>
      <AlertTriangle className="size-3 shrink-0" aria-hidden />
      {defeitos.join(", ")} com defeito
    </span>
  );
}

/**
 * As faixas da sala, na data, em que está a mesma aula da célula e que ainda aceitam eventualidade
 * (sem outra registrada), na ordem. `null` quando a célula não tem aula.
 */
function faixasDaMesmaAula(agenda: disponibilidade.AgendaDoDia, linha: disponibilidade.LinhaDaAgenda, visual: CelulaVisual) {
  const aulaId = visual.aula?.aulaId;
  if (aulaId === undefined) return null;
  return agenda.turnos
    .flatMap((t) => t.faixas)
    .filter((f) => {
      const celula = linha.celulas.find((c) => c.faixaId === f.id);
      if (!celula) return false;
      const daFaixa = celulaVisual(celula, agenda.diaSemAula);
      return daFaixa.aula?.aulaId === aulaId && !daFaixa.eventualidadeId;
    })
    .sort((a, b) => a.ordem - b.ordem);
}

/** As linhas da grade da semana: o conjunto de (turno, ordem) de todos os dias, na ordem em que aparecem. */
function linhasDaGradeSemanal(semana: disponibilidade.AgendaDoDia[]): { chave: string; nomeDoTurno: string; ordem: number }[] {
  const vistas = new Map<string, { chave: string; nomeDoTurno: string; ordem: number }>();
  for (const agenda of semana)
    for (const t of agenda.turnos)
      for (const f of t.faixas) {
        const chave = `${t.nome}|${f.ordem}`;
        if (!vistas.has(chave)) vistas.set(chave, { chave, nomeDoTurno: t.nome, ordem: f.ordem });
      }
  return [...vistas.values()];
}

const fimDeSemana = (data: string) => [0, 6].includes(new Date(`${data}T00:00:00Z`).getUTCDay());

/**
 * A agenda acadêmica como o serviço a devolve (RF118): cada sala por faixa, o dia ou a semana da sala,
 * com as eventualidades do período. Os filtros moram na URL; registrar e desfazer eventualidade vão ao
 * serviço pelas ações.
 */
export function SchedulePanel({
  filtros,
  dia,
  semana,
  eventos,
  erro,
  turnos,
  blocos,
  turmas,
  salas,
  hoje,
  acoes,
  exportarGrade,
  aviso,
}: {
  /** Quando hoje cai fora do semestre de trabalho, a página abre noutro dia e diz por quê. */
  aviso?: string;
  filtros: FiltrosResolvidos;
  /** A agenda do dia; nula na visão da semana ou quando a leitura foi recusada. */
  dia: disponibilidade.AgendaDoDia | null;
  /** Os cinco dias úteis da sala; nulo na visão do dia. */
  semana: disponibilidade.AgendaDoDia[] | null;
  /** As eventualidades do período; nulo quando a leitura foi recusada. */
  eventos: disponibilidade.EventualidadesDoPeriodo | null;
  erro?: string;
  turnos: Turno[];
  blocos: { id: number; sigla: string; nome: string }[];
  turmas: { id: number; nome: string; turnoId: number }[];
  /** As salas para escolher na semana; `null` sem acesso aos cadastros. */
  salas: { id: number; codigo: string; bloco?: { id: number; sigla: string; nome: string } }[] | null;
  hoje: string;
  acoes: AcoesDaAgenda;
  /** Para exportar a grade semanal da sala (RF069); sem isto, a semana não oferece exportar. */
  exportarGrade?: Omit<ComponentProps<typeof ExportarGradeSemanal>, "salaId" | "salas">;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [desfazendo, setDesfazendo] = useState<number | null>(null);

  const { modo, data } = filtros;
  const turno = turnos.find((t) => t.id === filtros.turnoId) ?? turnos[0];
  const passo = modo === "semana" ? 7 : 1;

  function ir(proximos: Partial<FiltrosDaAgenda>) {
    const url = urlDosFiltros({ ...filtros, ...proximos });
    startTransition(() => router.replace(url ? `${pathname}?${url}` : pathname, { scroll: false }));
  }

  const segunda = segundaDaSemana(data);
  const salaDaSemana = salas?.find((s) => s.id === filtros.salaId) ?? salas?.[0];
  const diaSemAula = dia?.diaSemAula ?? null;
  // Na semana, o aviso vale para a semana toda só quando todos os dias são passados; cada célula tem o do seu dia.
  const soConsulta = (modo === "dia" ? dia?.soConsulta : semana?.length ? semana.every((d) => d.soConsulta) : undefined) ?? data < hoje;
  // A grade da semana é da sala que o serviço leu, e não da primeira da lista.
  const codigoDaSemana = semana?.find((d) => d.salas[0])?.salas[0].sala.codigo ?? salaDaSemana?.codigo ?? "";
  // Os defeitos são os da última vistoria da sala (RF014): o mesmo em todos os dias da semana.
  const defeitosDaSemana = semana?.find((d) => d.salas[0])?.salas[0].sala.defeitos ?? [];
  const linhasDaSemana = semana ? linhasDaGradeSemanal(semana) : [];

  function abrir(agenda: disponibilidade.AgendaDoDia, linha: disponibilidade.LinhaDaAgenda, faixa: disponibilidade.FaixaResumida, turnoDaFaixa: { id: number; nome: string }) {
    const celula = linha.celulas.find((c) => c.faixaId === faixa.id);
    if (!celula) return;
    const visual = celulaVisual(celula, agenda.diaSemAula);
    setAberta({
      sala: linha.sala,
      data: agenda.data,
      turno: turnoDaFaixa,
      faixa,
      faixasDaAula: faixasDaMesmaAula(agenda, linha, visual) ?? [faixa],
      visual,
      soConsulta: agenda.soConsulta,
    });
  }

  const faixasDoDia = dia?.turnos[0]?.faixas ?? [];
  const turmasDoTurno = turmas.filter((t) => t.turnoId === turno?.id);

  return (
    <TooltipProvider delayDuration={200}>
      {aviso ? (
        <div className="mb-4">
          <Notice tom="atencao" titulo="Fora do semestre de trabalho">
            {aviso}
          </Notice>
        </div>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
        <SectionCard>
          <SectionTitle
            titulo={modo === "dia" ? `${rotuloDataLonga(data)} · ${turno?.nome ?? ""}` : `Semana de ${rotuloData(segunda)} · ${codigoDaSemana}`}
            descricao="Cada faixa é o que acontece naquela sala, naquela hora."
            acao={
              modo === "semana" && exportarGrade && salaDaSemana && salas ? (
                <ExportarGradeSemanal
                  {...exportarGrade}
                  salaId={salaDaSemana.id}
                  salas={salas.filter((s): s is typeof s & { bloco: NonNullable<typeof s.bloco> } => Boolean(s.bloco))}
                />
              ) : null
            }
            extra={
              <div className="flex flex-wrap items-center gap-1.5">
                {legendaAgenda.map((item) => (
                  <span key={item} className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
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
            <div className="flex rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label="Visão">
              {(["dia", "semana"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={modo === m}
                  onClick={() => ir({ modo: m })}
                  className={cn(
                    "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                    modo === m ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:bg-secondary",
                  )}
                >
                  {m === "dia" ? "Dia" : "Semana da sala"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Button size="icon-sm" variant="outline" aria-label="Anterior" onClick={() => ir({ data: diaUtilVizinho(data, -passo) })}>
                <ChevronLeft />
              </Button>
              <Input type="date" aria-label="Data" value={data} onChange={(e) => e.target.value && ir({ data: e.target.value })} className="w-[160px]" />
              <Button size="icon-sm" variant="outline" aria-label="Próximo" onClick={() => ir({ data: diaUtilVizinho(data, passo) })}>
                <ChevronRight />
              </Button>
              <Button size="sm" variant="outline" onClick={() => ir({ data: hoje })}>
                Hoje
              </Button>
            </div>

            {modo === "dia" ? (
              <>
                <div className="flex rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label="Turno">
                  {turnos.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={turno?.id === t.id}
                      onClick={() => ir({ turnoId: t.id, turmaId: undefined })}
                      className={cn(
                        "rounded-md px-3 py-1 text-[12.5px] transition-colors",
                        turno?.id === t.id ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:bg-secondary",
                      )}
                    >
                      {t.nome}
                    </button>
                  ))}
                </div>
                <FilterSelect
                  rotulo="Bloco"
                  legenda="Todos os blocos"
                  valor={filtros.blocoId === undefined ? TODAS : String(filtros.blocoId)}
                  opcoes={blocos.map((b) => String(b.id))}
                  rotuloDe={(v) => blocos.find((b) => String(b.id) === v)?.nome ?? v}
                  onChange={(v) => ir({ blocoId: v === TODAS ? undefined : Number(v) })}
                />
                <FilterSelect
                  rotulo="Turma"
                  legenda="Todas as turmas"
                  valor={filtros.turmaId === undefined ? TODAS : String(filtros.turmaId)}
                  opcoes={turmasDoTurno.map((t) => String(t.id))}
                  rotuloDe={(v) => turmas.find((t) => String(t.id) === v)?.nome ?? v}
                  onChange={(v) => ir({ turmaId: v === TODAS ? undefined : Number(v) })}
                />
              </>
            ) : salas ? (
              <FilterSelect
                rotulo="Sala"
                legenda="Escolha a sala"
                valor={salaDaSemana ? String(salaDaSemana.id) : TODAS}
                opcoes={salas.map((s) => String(s.id))}
                rotuloDe={(v) => salas.find((s) => String(s.id) === v)?.codigo ?? v}
                onChange={(v) => v !== TODAS && ir({ salaId: Number(v) })}
              />
            ) : (
              <Notice tom="atencao" titulo="A lista de salas precisa do acesso aos cadastros.">
                Este perfil não consulta os cadastros, então não dá para escolher a sala da semana.
              </Notice>
            )}
          </div>

          {erro ? (
            <div className="px-5 pt-4">
              <Notice tom="critico" titulo="Não deu para ler a agenda.">
                {erro}
              </Notice>
            </div>
          ) : null}

          {soConsulta && !erro ? (
            <div className="px-5 pt-4">
              <Notice tom="info" titulo="Data passada: só consulta.">
                Eventualidades e mudanças do horário não alteram o que já aconteceu. Hoje é {rotuloData(hoje)}.
              </Notice>
            </div>
          ) : null}

          {modo === "dia" && fimDeSemana(data) ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo="Fim de semana">
                Não há aulas regulares. Escolha um dia útil.
              </Notice>
            </div>
          ) : null}

          {diaSemAula ? (
            <div className="px-5 pt-4">
              <Notice tom="info" titulo={`${rotuloData(data)} é dia sem aula.`}>
                {diaSemAula}. Não há aula regular; a grade mostra o que está ocupado por reserva ou uso fixo.
              </Notice>
            </div>
          ) : null}

          {modo === "dia" && dia && !fimDeSemana(data) ? (
            <div className="overflow-x-auto px-5 py-4">
              {dia.salas.length ? (
                <table className="w-full min-w-[760px] border-separate border-spacing-[3px] text-center">
                  <thead>
                    <tr>
                      <th className="w-[110px] text-left text-[12.5px] font-medium text-muted-foreground">Sala</th>
                      {faixasDoDia.map((f) => (
                        <th key={f.id} className="text-[12.5px] font-medium text-muted-foreground">
                          {f.ordem}ª<span className="block text-[11px] font-normal opacity-70">{f.inicio}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dia.salas.map((linha) => (
                      <tr key={linha.sala.id}>
                        <td className="text-left align-middle">
                          <span className="font-mono text-[13px] font-semibold">{linha.sala.codigo}</span>
                          <span className="block text-[11px] text-muted-foreground">{linha.sala.capacidade ?? "?"} cad.</span>
                          <DefeitosDaSala defeitos={linha.sala.defeitos} />
                        </td>
                        {faixasDoDia.map((f) => {
                          const celula = linha.celulas.find((c) => c.faixaId === f.id);
                          if (!celula) return <td key={f.id} />;
                          return (
                            <CelulaAgenda
                              key={f.id}
                              sala={linha.sala.codigo}
                              ordem={f.ordem}
                              visual={celulaVisual(celula, dia.diaSemAula)}
                              onAbrir={() => abrir(dia, linha, f, { id: f.turnoId, nome: f.turno })}
                            />
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhuma sala com esses filtros.
                  {filtros.turmaId ? " A turma não tem aula neste turno e dia." : " Mude o bloco."}
                </p>
              )}
            </div>
          ) : null}

          {modo === "semana" && semana ? (
            <div className="overflow-x-auto px-5 py-4">
              {defeitosDaSemana.length ? (
                <p className="mb-2 text-[12.5px]">
                  <span className="font-mono font-semibold">{codigoDaSemana}</span>: <DefeitosDaSala defeitos={defeitosDaSemana} inline />
                </p>
              ) : null}
              <table className="w-full min-w-[720px] border-separate border-spacing-[3px] text-center">
                <thead>
                  <tr>
                    <th className="w-[110px] text-left text-[12.5px] font-medium text-muted-foreground">Faixa</th>
                    {diasDaSemana(data).map((d, i) => (
                      <th key={d} className={cn("text-[12.5px] font-medium", d === hoje ? "text-foreground" : "text-muted-foreground")}>
                        {NOMES_DOS_DIAS[i]}
                        <span className="block text-[11px] font-normal opacity-70">{rotuloData(d).slice(0, 5)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhasDaSemana.map((linhaDaGrade) => (
                    <tr key={linhaDaGrade.chave}>
                      <td className="text-left align-middle text-[12px] text-muted-foreground">
                        {linhaDaGrade.nomeDoTurno.slice(0, 3).toLowerCase()} · {linhaDaGrade.ordem}ª
                      </td>
                      {semana.map((agenda) => {
                        // Cada dia tem as faixas do seu semestre: a célula é a da faixa dele com esta ordem.
                        const turnoDoDia = agenda.turnos.find((t) => t.nome === linhaDaGrade.nomeDoTurno);
                        const faixa = turnoDoDia?.faixas.find((x) => x.ordem === linhaDaGrade.ordem);
                        const linha = agenda.salas[0];
                        const celula = faixa && linha?.celulas.find((c) => c.faixaId === faixa.id);
                        if (!turnoDoDia || !faixa || !linha || !celula) return <td key={agenda.data} />;
                        return (
                          <CelulaAgenda
                            key={agenda.data}
                            sala={linha.sala.codigo}
                            ordem={faixa.ordem}
                            visual={celulaVisual(celula, agenda.diaSemAula)}
                            onAbrir={() => abrir(agenda, linha, faixa, { id: turnoDoDia.id, nome: turnoDoDia.nome })}
                          />
                        );
                      })}
                    </tr>
                  ))}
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
            {eventos?.diasSemAula.map((d) => (
              <div key={d.data} className="grid gap-0.5">
                <StatusChip tom="neutro">Dia sem aula</StatusChip>
                <span className="text-[12.5px]">
                  {rotuloData(d.data)} · {d.motivo}
                </span>
              </div>
            ))}
            {eventos?.indisponibilidades.map((i) => (
              <div key={i.id} className="grid gap-0.5">
                <StatusChip tom="atencao">Sala indisponível</StatusChip>
                <span className="text-[12.5px]">
                  {i.sala.codigo} · {rotuloData(i.de)} a {rotuloData(i.ate)} · {i.motivo}
                </span>
              </div>
            ))}
            {eventos?.eventualidades.map((e) => (
              <div key={e.id} className={cn("flex flex-wrap items-start justify-between gap-2", e.situacao === "desfeita" && "opacity-60")}>
                <span className="grid gap-0.5">
                  <StatusChip tom={e.situacao === "desfeita" ? "neutro" : e.semOcorrencia ? "atencao" : "info"}>
                    {disponibilidade.ROTULO_DO_TIPO_DE_EVENTUALIDADE[e.tipo]}
                    {e.situacao === "desfeita" ? " (desfeita)" : ""}
                  </StatusChip>
                  <span className="text-[12.5px]">
                    {rotuloData(e.data)} · {e.turma.nome} · {e.disciplina ?? "turno todo"}
                    {e.faixas.length ? ` · ${rotuloDasFaixasResumidas(e.faixas)}` : ""} · {e.motivo}
                    {e.semOcorrencia ? " · a aula não está mais na grade (pendência)" : ""}
                  </span>
                </span>
                {e.podeDesfazer ? (
                  <Button size="xs" variant="outline" onClick={() => setDesfazendo(e.id)}>
                    Desfazer
                  </Button>
                ) : null}
              </div>
            ))}
            {eventos?.reservas.map((r) => (
              <div key={`r${r.id}`} className="grid gap-0.5">
                <StatusChip tom="info">Reserva</StatusChip>
                <span className="text-[12.5px]">
                  {rotuloData(r.data)} · {r.sala.codigo} · {r.responsavel.nome}
                </span>
              </div>
            ))}
            {eventos && !eventos.diasSemAula.length && !eventos.indisponibilidades.length && !eventos.eventualidades.length && !eventos.reservas.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma eventualidade. A agenda segue o horário e a alocação.</p>
            ) : null}
          </div>
        </SectionCard>
      </div>

      {aberta ? (
        <OccurrenceDialog
          sala={aberta.sala}
          data={aberta.data}
          turno={aberta.turno}
          faixa={aberta.faixa}
          faixasDaAula={aberta.faixasDaAula}
          visual={aberta.visual}
          soConsulta={aberta.soConsulta}
          turnos={turnos}
          acoes={acoes}
          onFechar={() => setAberta(null)}
          onDesfazer={(id) => {
            setAberta(null);
            setDesfazendo(id);
          }}
        />
      ) : null}

      {desfazendo !== null ? <DesfazerDialog id={desfazendo} acoes={acoes} onFechar={() => setDesfazendo(null)} /> : null}
    </TooltipProvider>
  );
}

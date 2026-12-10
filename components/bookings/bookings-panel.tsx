"use client";

import { useState, useTransition } from "react";
import { Plus, Search, Upload } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { disponibilidade } from "@aloca/contracts";

import { type AcoesDaImportacao, ServiceImportDialog } from "@/components/import/service-import-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
import { Notice } from "@/components/shared/notice";
import { FilterSelect } from "@/components/shared/filter-select";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "cn";

import { explicacoesSalas } from "../calendar/calendar-data";
import { rotuloData } from "../calendar/calendar-logic";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { TODAS } from "../shared/filter-neutral";
import type { AcoesDeReservas } from "./acoes";
import { BookingForm } from "./booking-form";
import { rotuloDasFaixasResumidas } from "./booking-form-logic";
import { TAMANHOS_DE_PAGINA, urlDosFiltros, type FiltrosDeReservas, type NovoPrefill } from "./booking-filters";

type Turno = { id: number; nome: string; faixas: { id: number; ordem: number; inicio: string; fim: string }[] };
type Formulario = { modo: "nova" } | { modo: "editar"; reserva: disponibilidade.ReservaDaLista };

function CancelBookingDialog({
  reserva,
  acoes,
  onFechar,
}: {
  reserva: disponibilidade.ReservaDaLista;
  acoes: AcoesDeReservas;
  onFechar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [alvo, setAlvo] = useState<"data" | "serie">("data");
  const { gravando, recusa, gravar } = useGravacao();

  async function cancelar() {
    const texto = motivo.trim();
    const resultado = await gravar<unknown>(async () =>
      alvo === "serie" && reserva.serie
        ? acoes.cancelarSerie({ serieId: reserva.serie.id, motivo: texto })
        : acoes.cancelar({ id: reserva.id, motivo: texto }),
    );
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar a reserva da {reserva.sala.codigo}</DialogTitle>
          <DialogDescription>
            {rotuloData(reserva.data)} · {rotuloDasFaixasResumidas(reserva.faixas)} · {reserva.responsavel.nome}. O motivo fica
            registrado com a reserva.
          </DialogDescription>
        </DialogHeader>
        {reserva.serie ? (
          <fieldset className="grid gap-2">
            <legend className="text-[12.5px] text-muted-foreground">O que cancelar ({reserva.serie.rotulo})</legend>
            <RadioGroup value={alvo} onValueChange={(v) => setAlvo(v as "data" | "serie")} className="grid gap-2">
              <label className="flex items-center gap-2.5 text-sm">
                <RadioGroupItem value="data" aria-label="Só esta data" />
                Só esta data
              </label>
              <label className="flex items-center gap-2.5 text-sm">
                <RadioGroupItem value="serie" aria-label="A série, de hoje em diante" />
                A série, de hoje em diante
              </label>
            </RadioGroup>
          </fieldset>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="res-cancela-motivo" className="text-[12.5px]">
            Motivo
          </Label>
          <Input id="res-cancela-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </div>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button type="button" variant="destructive" disabled={motivo.trim().length === 0 || gravando} onClick={cancelar}>
            Cancelar reserva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * As reservas do semestre como o serviço as lista, com os filtros e a página na URL. A prévia, o
 * registro, a alteração e o cancelamento vão ao serviço pelas ações; a tela só pede e mostra.
 */
export function BookingsPanel({
  lista,
  erro,
  filtros,
  turnos,
  salas,
  hoje,
  acoes,
  prefill,
  editar,
  importacao,
}: {
  /** Nulo quando a leitura foi recusada: o `erro` diz por quê. */
  lista: disponibilidade.ListaDeReservas | null;
  erro?: string;
  filtros: FiltrosDeReservas;
  turnos: Turno[];
  salas: { id: number; codigo: string; capacidade: number | null }[] | null;
  /** Hoje no fuso do campus, a data inicial da reserva nova. */
  hoje: string;
  acoes: AcoesDeReservas;
  /** Vindo de Salas livres: abre a reserva nova já preenchida. */
  prefill?: NovoPrefill;
  /** Vindo de `?reserva=`: abre a alteração dessa reserva. */
  editar?: disponibilidade.ReservaDaLista | null;
  /**
   * A importação das reservas recorrentes do semestre da tela por planilha modelo (RF095). Só para quem
   * altera as reservas: sem ela, o botão não aparece.
   */
  importacao?: { semestreId: number; acoes: AcoesDaImportacao } | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [busca, setBusca] = useState(filtros.busca ?? "");
  // A busca da URL mudou (voltar, avançar): o campo passa a mostrá-la. Enquanto ela não muda, o que se digita fica.
  const [buscaDaUrl, setBuscaDaUrl] = useState(filtros.busca ?? "");
  if (buscaDaUrl !== (filtros.busca ?? "")) {
    setBuscaDaUrl(filtros.busca ?? "");
    setBusca(filtros.busca ?? "");
  }
  const [form, setForm] = useState<Formulario | null>(() =>
    editar?.podeMudar ? { modo: "editar", reserva: editar } : prefill ? { modo: "nova" } : null,
  );
  const [cancelando, setCancelando] = useState<disponibilidade.ReservaDaLista | null>(null);
  const [importando, setImportando] = useState(false);

  function ir(proximos: Partial<FiltrosDeReservas>, voltarAoInicio = true) {
    const url = urlDosFiltros({ ...filtros, ...proximos, ...(voltarAoInicio && !("pagina" in proximos) ? { pagina: 1 } : {}) });
    startTransition(() => router.replace(url ? `${pathname}?${url}` : pathname, { scroll: false }));
  }

  const itens = lista?.itens ?? [];
  const total = lista?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / filtros.porPagina));
  const inicio = total === 0 ? 0 : (filtros.pagina - 1) * filtros.porPagina + 1;
  const porSituacao = lista?.porSituacao ?? { ativa: 0, cancelada: 0 };
  const contagem = { ativa: porSituacao.ativa, cancelada: porSituacao.cancelada, todas: porSituacao.ativa + porSituacao.cancelada };
  const filtrosAtivos = filtros.busca || filtros.de || filtros.ate || filtros.turnoId !== undefined || filtros.finalidade;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        <SectionCard>
          <SectionTitle
            titulo="Reservas do semestre"
            descricao="Usos pontuais de salas em datas do semestre."
            info={{ assunto: "reserva", texto: explicacoesSalas.reserva }}
            acao={
              <div className="flex flex-wrap items-center gap-2">
                {importacao ? (
                  <Button type="button" variant="outline" onClick={() => setImportando(true)}>
                    <Upload />
                    Importar reservas recorrentes
                  </Button>
                ) : null}
                <Button type="button" onClick={() => setForm({ modo: "nova" })} disabled={turnos.length === 0}>
                  <Plus />
                  Nova reserva
                </Button>
              </div>
            }
          />

          <div className="flex flex-col gap-3 border-b px-5 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <form
                className="relative min-w-[200px] flex-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  ir({ busca: busca.trim() || undefined });
                }}
              >
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar sala ou responsável"
                  aria-label="Buscar sala ou responsável"
                  className="h-9 bg-secondary pr-2.5 pl-8"
                />
              </form>
              <div className="grid gap-1">
                <Label htmlFor="res-de" className="text-[11.5px] text-muted-foreground">
                  Do dia
                </Label>
                <Input id="res-de" type="date" value={filtros.de ?? ""} onChange={(e) => ir({ de: e.target.value || undefined })} className="w-[150px]" />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="res-ate-filtro" className="text-[11.5px] text-muted-foreground">
                  Até o dia
                </Label>
                <Input id="res-ate-filtro" type="date" value={filtros.ate ?? ""} onChange={(e) => ir({ ate: e.target.value || undefined })} className="w-[150px]" />
              </div>
              <FilterSelect
                rotulo="Filtrar por turno"
                legenda="Todos os turnos"
                valor={filtros.turnoId === undefined ? TODAS : String(filtros.turnoId)}
                opcoes={turnos.map((t) => String(t.id))}
                rotuloDe={(v) => turnos.find((t) => String(t.id) === v)?.nome ?? v}
                onChange={(v) => ir({ turnoId: v === TODAS ? undefined : Number(v) })}
              />
              <FilterSelect
                rotulo="Filtrar por finalidade"
                legenda="Todas as finalidades"
                valor={filtros.finalidade ?? TODAS}
                opcoes={[...disponibilidade.FINALIDADES]}
                rotuloDe={(v) => disponibilidade.ROTULO_DA_FINALIDADE[v as disponibilidade.Finalidade]}
                onChange={(v) => ir({ finalidade: v === TODAS ? undefined : (v as disponibilidade.Finalidade) })}
              />
              {filtrosAtivos ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setBusca("");
                    ir({ busca: undefined, de: undefined, ate: undefined, turnoId: undefined, finalidade: undefined });
                  }}
                >
                  Limpar filtros
                </Button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["ativa", "cancelada", "todas"] as const).map((situacao) => (
                <button
                  key={situacao}
                  type="button"
                  aria-pressed={filtros.situacao === situacao}
                  onClick={() => ir({ situacao })}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors",
                    filtros.situacao === situacao
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/70",
                  )}
                >
                  {situacao === "ativa" ? "Ativas" : situacao === "cancelada" ? "Canceladas" : "Todas"} <b>{contagem[situacao]}</b>
                </button>
              ))}
              <span className="ml-2 text-[12.5px] text-muted-foreground">
                {total} {total === 1 ? "reserva" : "reservas"}
              </span>
            </div>
          </div>

          {erro ? (
            <div className="px-5 py-4">
              <Notice tom="critico" titulo="Não deu para ler as reservas.">
                {erro}
              </Notice>
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Sala</TableHead>
                  <TableHead>Faixas de horário</TableHead>
                  <TableHead>Responsável</TableHead>
                  <TableHead>Finalidade</TableHead>
                  <TableHead className="text-right">Participantes</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.length ? (
                  itens.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <b>{rotuloData(r.data)}</b>
                        {r.serie ? <span className="block text-[11.5px] text-muted-foreground">{r.serie.rotulo}</span> : null}
                      </TableCell>
                      <TableCell className="font-mono">{r.sala.codigo}</TableCell>
                      <TableCell>{rotuloDasFaixasResumidas(r.faixas)}</TableCell>
                      <TableCell>
                        {r.responsavel.nome}
                        <span className="block text-[11.5px] text-muted-foreground">{r.responsavel.vinculo}</span>
                      </TableCell>
                      <TableCell>{disponibilidade.ROTULO_DA_FINALIDADE[r.finalidade]}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.participantesPrevistos}</TableCell>
                      <TableCell>
                        {r.situacao === "ativa" ? (
                          <StatusChip tom="ok">Ativa</StatusChip>
                        ) : (
                          <>
                            <StatusChip tom="neutro">Cancelada</StatusChip>
                            {r.cancelamento ? <span className="block text-[11.5px] text-muted-foreground">{r.cancelamento.motivo}</span> : null}
                          </>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.podeMudar ? (
                          <div className="flex justify-end gap-1.5">
                            <Button size="xs" variant="outline" onClick={() => setForm({ modo: "editar", reserva: r })}>
                              Alterar
                            </Button>
                            <Button size="xs" variant="outline" onClick={() => setCancelando(r)}>
                              Cancelar reserva
                            </Button>
                          </div>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center">
                      <div className="grid gap-1">
                        <b>Nenhuma reserva</b>
                        <span className="text-sm text-muted-foreground">Nada por aqui com esses filtros.</span>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <Pagination
            porPagina={filtros.porPagina}
            opcoes={TAMANHOS_DE_PAGINA}
            onPorPagina={(n) => ir({ porPagina: n, pagina: 1 })}
            onPagina={(p) => ir({ pagina: p }, false)}
            paginaAtual={filtros.pagina}
            totalPaginas={totalPaginas}
            faixa={total === 0 ? "" : `${inicio}–${inicio + itens.length - 1} de ${total}`}
          />
        </SectionCard>

        {form && turnos.length ? (
          <BookingForm
            key={form.modo === "editar" ? form.reserva.id : "nova"}
            reserva={form.modo === "editar" ? form.reserva : null}
            prefill={form.modo === "nova" ? prefill : undefined}
            turnos={turnos}
            salas={salas}
            hoje={hoje}
            acoes={acoes}
            onFechar={() => setForm(null)}
          />
        ) : null}

        {cancelando ? <CancelBookingDialog reserva={cancelando} acoes={acoes} onFechar={() => setCancelando(null)} /> : null}

        {importando && importacao ? (
          <ServiceImportDialog
            cadastro="reservas-recorrentes"
            semestreId={importacao.semestreId}
            acoes={importacao.acoes}
            onFechar={() => setImportando(false)}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}

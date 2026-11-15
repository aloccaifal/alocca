"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Upload } from "lucide-react";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Notice } from "@/components/salas/notice";
import { FilterSelect } from "@/components/salas/filter-select";
import { Pagination } from "@/components/salas/pagination";
import { Button } from "@/components/ui/button";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "cn";

import { useSalas } from "../registry/registry-store";
import { horariosPorTurno } from "../classes/detail-data";
import { turnos, type Turma, type Turno } from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import {
  ULTIMO_DIA_LETIVO,
  PRIMEIRO_DIA_LETIVO,
  DATA_HOJE,
  explicacoesSalas,
} from "../calendar/calendar-data";
import { rotuloData, rotuloFaixas } from "../calendar/calendar-logic";
import {
  finalidadesReserva,
  type Reserva,
} from "../calendar/occupancy-data";
import {
  alterarReserva,
  cancelarReserva,
  criarReservas,
  useAvisoReserva,
  useReservas,
} from "./booking-store";
import {
  conferirReserva,
  datasPedidas,
  ordemIso,
  filtroReservaPadrao,
  reservasFiltradas,
  rotuloModoDatas,
  type ModoDatas,
} from "./booking-logic";
import { faixaPaginacao, paginaDe } from "../pagination-logic";

const tamanhosPagina = [10, 25, 50];

/** O formulário aberto: uma reserva nova, ou a que se está a alterar. */
type Formulario = { modo: "nova" } | { modo: "editar"; reserva: Reserva };

export type NovoPrefill = {
  sala?: string
  data?: string
  turno?: string
  faixas?: number[]
}

/** Faixas escolhidas, mostradas como botões — a faixa é o que se reserva. */
function FaixaChips({
  turno,
  faixas,
  onChange,
}: {
  turno: Turno
  faixas: number[]
  onChange: (faixas: number[]) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {horariosPorTurno[turno].map((a) => {
        const marcada = faixas.includes(a.periodo);
        return (
          <button
            key={a.periodo}
            type="button"
            aria-pressed={marcada}
            onClick={() =>
              onChange(
                marcada
                  ? faixas.filter((p) => p !== a.periodo)
                  : [...faixas, a.periodo].sort((x, y) => x - y),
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
  );
}

/**
 * O formulário de reserva: dados, datas e a conferência ao lado, recalculada a
 * cada mudança. A reserva só é escrita nas datas em que a sala está livre.
 */
function BookingForm({
  reserva,
  prefill,
  turmas,
  onFechar,
}: {
  reserva: Reserva | null;
  prefill?: NovoPrefill;
  turmas: Turma[];
  onFechar: () => void;
}) {
  /* A sala desativada no cadastro sai da lista enquanto a tela está aberta. */
  const salasAtivas = useSalas().filter((s) => s.situacao === "Ativa");
  const [sala, setSala] = useState(
    reserva?.sala ?? prefill?.sala ?? "BPRI-1-11",
  );
  const [data, setData] = useState(
    reserva?.data ?? prefill?.data ?? DATA_HOJE,
  );
  const [turno, setTurno] = useState<Turno>(
    (reserva?.turno ?? (prefill?.turno as Turno) ?? "Manhã") as Turno,
  );
  const [faixas, setFaixas] = useState<number[]>(
    reserva?.faixas ?? prefill?.faixas ?? [1, 2],
  );
  const [modo, setModo] = useState<ModoDatas>("uma");
  const [ate, setAte] = useState("2026-05-13");
  const [avulsas, setAvulsas] = useState<string[]>([]);
  const [novaAvulsa, setNovaAvulsa] = useState("");
  const [responsavel, setResponsavel] = useState(reserva?.responsavel ?? "");
  // Reserva nova começa na primeira finalidade da lista, como no protótipo.
  const [finalidade, setFinalidade] = useState<Reserva["finalidade"]>(
    reserva?.finalidade ?? finalidadesReserva[0],
  );
  const [participantes, setParticipantes] = useState(
    String(reserva?.participantes ?? 30),
  );
  const [erro, setErro] = useState<string | null>(null);

  const convidados = Number(participantes);
  const datas = datasPedidas({ modo, desde: data, ate, avulsas });
  const conferencia = conferirReserva(
    {
      sala,
      turno,
      faixas,
      datas,
      participantes: Number.isFinite(convidados) ? convidados : 0,
      ignorarId: reserva?.id,
    },
    turmas,
  );

  function salvar(): void {
    if (!responsavel.trim()) {
      setErro("Diga quem responde pela reserva.");
      return;
    }
    if (!Number.isInteger(convidados) || convidados <= 0) {
      setErro("Diga quantos participantes — um número inteiro, maior que zero.");
      return;
    }
    if (!conferencia.podeSalvar) {
      setErro("A sala não está livre nessas faixas. Ajuste a reserva.");
      return;
    }
    const serie =
      modo === "serie"
        ? `Toda semana até ${rotuloData(ate)}`
        : modo === "avulsas"
          ? `${datas.length} datas`
          : undefined;

    if (reserva) {
      alterarReserva(reserva.id, {
        sala,
        data,
        turno,
        faixas,
        responsavel: responsavel.trim(),
        finalidade: finalidade as Reserva["finalidade"],
        participantes: convidados,
      });
      onFechar();
      return;
    }

    criarReservas(
      conferencia.livres.map((dia) => ({
        data: dia,
        sala,
        turno,
        faixas,
        responsavel: responsavel.trim(),
        finalidade: finalidade as Reserva["finalidade"],
        participantes: convidados,
        situacao: "Ativa",
        serie,
      })),
    );
    onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {reserva ? `Alterar reserva da ${reserva.sala}` : "Nova reserva"}
          </DialogTitle>
          <DialogDescription>
            O sistema confere se a sala está livre em cada data e se comporta os
            participantes.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <FilterSelect
              rotulo="Sala"
              legenda="Escolha a sala"
              valor={sala}
              opcoes={salasAtivas.map((s) => s.codigo)}
              rotuloDe={(codigo) => {
                const s = salasAtivas.find((x) => x.codigo === codigo);
                return `${codigo} · ${s?.cadeiras ?? "?"} cadeiras`;
              }}
              onChange={setSala}
            />
            <div className="grid gap-1.5">
              <Label htmlFor="res-data" className="text-[12.5px]">
                {reserva ? "Data" : "Primeira data"}
              </Label>
              <Input
                id="res-data"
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
              onChange={(v) => {
                setTurno(v as Turno);
                setFaixas([1]);
              }}
            />
          </div>

          <div className="grid gap-1.5">
            <span className="text-[12.5px] text-muted-foreground">
              Faixas de horário
            </span>
            <FaixaChips turno={turno} faixas={faixas} onChange={setFaixas} />
          </div>

          {!reserva ? (
            <fieldset className="grid gap-2">
              <legend className="text-[12.5px] text-muted-foreground">Datas</legend>
              <div
                className="flex w-fit rounded-lg border border-border bg-secondary p-0.5"
                role="group"
                aria-label="Datas"
              >
                {(["uma", "serie", "avulsas"] as const).map((m) => (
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
                    {rotuloModoDatas[m]}
                  </button>
                ))}
              </div>

              {modo === "serie" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="res-ate" className="text-[12.5px]">
                    Repetir no mesmo dia da semana até
                  </Label>
                  <Input
                    id="res-ate"
                    type="date"
                    value={ate}
                    min={PRIMEIRO_DIA_LETIVO}
                    max={ULTIMO_DIA_LETIVO}
                    onChange={(e) => e.target.value && setAte(e.target.value)}
                    className="w-[168px]"
                  />
                </div>
              ) : null}

              {modo === "avulsas" ? (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="res-mais" className="text-[12.5px]">
                      Outra data
                    </Label>
                    <Input
                      id="res-mais"
                      type="date"
                      value={novaAvulsa}
                      min={PRIMEIRO_DIA_LETIVO}
                      max={ULTIMO_DIA_LETIVO}
                      onChange={(e) => setNovaAvulsa(e.target.value)}
                      className="w-[168px]"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (!novaAvulsa) return;
                      setAvulsas((a) => [...new Set([...a, novaAvulsa])].sort(ordemIso));
                      setNovaAvulsa("");
                    }}
                  >
                    <Plus />
                    Incluir data
                  </Button>
                  <div className="flex flex-wrap gap-1.5">
                    {avulsas.map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-label={`Retirar ${rotuloData(d)}`}
                        onClick={() => setAvulsas((a) => a.filter((x) => x !== d))}
                        className="rounded-lg border px-2 py-1 text-[12px]"
                      >
                        {rotuloData(d)} ✕
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </fieldset>
          ) : null}

          <div className="flex flex-wrap items-end gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="res-resp" className="text-[12.5px]">
                Responsável
              </Label>
              <Input
                id="res-resp"
                value={responsavel}
                placeholder="Pessoa ou setor"
                onChange={(e) => setResponsavel(e.target.value)}
                className="w-[240px]"
              />
            </div>
            <FilterSelect
              rotulo="Finalidade"
              legenda="Finalidade"
              valor={finalidade}
              opcoes={[...finalidadesReserva]}
              onChange={(v) => setFinalidade(v as Reserva["finalidade"])}
            />
            <div className="grid gap-1.5">
              <Label htmlFor="res-part" className="text-[12.5px]">
                Participantes
              </Label>
              <Input
                id="res-part"
                type="number"
                min={1}
                value={participantes}
                onChange={(e) => setParticipantes(e.target.value)}
                className="w-[120px]"
              />
            </div>
          </div>

          <div className="grid gap-2 rounded-xl border bg-secondary/40 p-3">
            <h3 className="text-[13px] font-semibold">Conferência</h3>
            {conferencia.avisos.map((aviso) => (
              <Notice key={aviso.titulo} tom={aviso.tom} titulo={aviso.titulo}>
                {aviso.detalhe ?? ""}
              </Notice>
            ))}
            {datas.length > 1 ? (
              <p className="text-[12.5px] text-muted-foreground">
                {datas.map((d) => rotuloData(d)).join(" · ")}
              </p>
            ) : null}
            {erro ? (
              <p role="alert" className="text-[13px] text-destructive">
                {erro}
              </p>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!conferencia.podeSalvar}
            onClick={salvar}
          >
            {reserva ? "Salvar alteração" : "Salvar reserva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Pede o motivo e cancela — a sala volta a ficar livre nessas faixas. */
function CancelBookingDialog({
  reserva,
  onFechar,
}: {
  reserva: Reserva;
  onFechar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar a reserva da {reserva.sala}</DialogTitle>
          <DialogDescription>
            {rotuloData(reserva.data)} · {rotuloFaixas(reserva.turno, reserva.faixas)} ·{" "}
            {reserva.responsavel}. O motivo fica registrado com a reserva.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="res-cancela-motivo" className="text-[12.5px]">
            Motivo
          </Label>
          <Input
            id="res-cancela-motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={motivo.trim().length === 0}
            onClick={() => {
              cancelarReserva(reserva.id, motivo.trim());
              onFechar();
            }}
          >
            Cancelar reserva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Reservas: os usos pontuais de sala no semestre. A lista é a mesma loja que a
 * Agenda e a sala livre consultam — reservar aqui fecha a faixa lá.
 */
export function BookingsPanel({
  nova,
  editarId,
}: {
  nova?: NovoPrefill;
  editarId?: string;
}) {
  const turmas = useTurmas();
  const reservas = useReservas();
  const aviso = useAvisoReserva();
  const [filtro, setFiltro] = useState(filtroReservaPadrao);
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);
  const [form, setForm] = useState<Formulario | null>(() => {
    if (!nova && !editarId) return null;
    /*
     * `?reserva=` abre a reserva que a outra tela apontou — é o modo de editar,
     * decidido aqui uma vez. Guardar o modo no estado é o que impede que "Nova
     * reserva", depois de uma edição, escreva na reserva antiga.
     */
    if (editarId) {
      const alvo = reservas.find((r) => r.id === editarId && r.situacao === "Ativa");
      if (alvo) return { modo: "editar", reserva: alvo };
    }
    return { modo: "nova" };
  });
  const [cancelando, setCancelando] = useState<Reserva | null>(null);

  const lista = useMemo(() => reservasFiltradas(filtro, reservas), [filtro, reservas]);
  const paginacao = paginaDe(lista, pagina, porPagina);
  const base = useMemo(
    () => reservasFiltradas({ ...filtro, situacao: "Todas" }, reservas),
    [filtro, reservas],
  );
  const contando = (situacao: string) =>
    situacao === "Todas" ? base.length : base.filter((r) => r.situacao === situacao).length;
  const filtrosAtivos =
    filtro.termo || filtro.de || filtro.ate || filtro.turno || filtro.finalidade;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {aviso ? (
          <div
            role="status"
            className="rounded-xl border border-info-border bg-info-bg px-4 py-3 text-sm text-info"
          >
            {aviso}
          </div>
        ) : null}

        <SectionCard>
          <SectionTitle
            titulo="Reservas do semestre"
            descricao="Usos pontuais de salas em datas do semestre."
            info={{ assunto: "reserva", texto: explicacoesSalas.reserva }}
            acao={
              <div className="flex items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button type="button" variant="outline" aria-disabled>
                      <Upload />
                      Importar reservas recorrentes
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-64 text-[13px]">
                    Ainda não existe importação de planilha no sistema: sem o serviço
                    de arquivos, importar fica desativado.
                  </TooltipContent>
                </Tooltip>
                <Button type="button" onClick={() => setForm({ modo: "nova" })}>
                  <Plus />
                  Nova reserva
                </Button>
              </div>
            }
          />

          <div className="flex flex-col gap-3 border-b px-5 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="search"
                  value={filtro.termo}
                  onChange={(e) => setFiltro((f) => ({ ...f, termo: e.target.value }))}
                  placeholder="Buscar sala ou responsável"
                  aria-label="Buscar sala ou responsável"
                  className="h-9 bg-secondary pr-2.5 pl-8"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="res-de" className="text-[11.5px] text-muted-foreground">
                  Do dia
                </Label>
                <Input
                  id="res-de"
                  type="date"
                  value={filtro.de}
                  onChange={(e) => setFiltro((f) => ({ ...f, de: e.target.value }))}
                  className="w-[150px]"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="res-ate" className="text-[11.5px] text-muted-foreground">
                  Até o dia
                </Label>
                <Input
                  id="res-ate"
                  type="date"
                  value={filtro.ate}
                  onChange={(e) => setFiltro((f) => ({ ...f, ate: e.target.value }))}
                  className="w-[150px]"
                />
              </div>
              <FilterSelect
                rotulo="Filtrar por turno"
                legenda="Todos os turnos"
                valor={filtro.turno}
                opcoes={turnos}
                onChange={(v) => setFiltro((f) => ({ ...f, turno: v }))}
              />
              <FilterSelect
                rotulo="Filtrar por finalidade"
                legenda="Todas as finalidades"
                valor={filtro.finalidade}
                opcoes={[...finalidadesReserva]}
                onChange={(v) => setFiltro((f) => ({ ...f, finalidade: v }))}
              />
              {filtrosAtivos ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setFiltro(filtroReservaPadrao)}
                >
                  Limpar filtros
                </Button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["Ativa", "Cancelada", "Todas"] as const).map((situacao) => (
                <button
                  key={situacao}
                  type="button"
                  aria-pressed={filtro.situacao === situacao}
                  onClick={() => setFiltro((f) => ({ ...f, situacao }))}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors",
                    filtro.situacao === situacao
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/70",
                  )}
                >
                  {situacao === "Ativa"
                    ? "Ativas"
                    : situacao === "Cancelada"
                      ? "Canceladas"
                      : "Todas"}{" "}
                  <b>{contando(situacao)}</b>
                </button>
              ))}
              <span className="ml-2 text-[12.5px] text-muted-foreground">
                {lista.length} {lista.length === 1 ? "reserva" : "reservas"}
              </span>
            </div>
          </div>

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
                {paginacao.itens.length ? (
                  paginacao.itens.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <b>{rotuloData(r.data)}</b>
                        {r.serie ? (
                          <span className="block text-[11.5px] text-muted-foreground">
                            {r.serie}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="font-mono">{r.sala}</TableCell>
                      <TableCell>{rotuloFaixas(r.turno, r.faixas)}</TableCell>
                      <TableCell>{r.responsavel}</TableCell>
                      <TableCell>{r.finalidade}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.participantes}
                      </TableCell>
                      <TableCell>
                        {r.situacao === "Ativa" ? (
                          <StatusChip tom="ok">Ativa</StatusChip>
                        ) : (
                          <>
                            <StatusChip tom="neutro">Cancelada</StatusChip>
                            {r.motivo ? (
                              <span className="block text-[11.5px] text-muted-foreground">
                                {r.motivo}
                              </span>
                            ) : null}
                          </>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.situacao === "Ativa" ? (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => setForm({ modo: "editar", reserva: r })}
                            >
                              Alterar
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => setCancelando(r)}
                            >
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
                        <span className="text-sm text-muted-foreground">
                          Nada por aqui com esses filtros.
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

        {form ? (
          <BookingForm
            reserva={form.modo === "editar" ? form.reserva : null}
            prefill={form.modo === "nova" ? nova : undefined}
            turmas={turmas}
            onFechar={() => setForm(null)}
          />
        ) : null}

        {cancelando ? (
          <CancelBookingDialog
            reserva={cancelando}
            onFechar={() => setCancelando(null)}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}

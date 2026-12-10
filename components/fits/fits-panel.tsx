"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { alocacao } from "@aloca/contracts";
import { AlertTriangle, Search } from "lucide-react";
import { cn } from "cn";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Notice } from "@/components/shared/notice";
import { Criterion } from "@/components/shared/criterion";
import { StatusChip } from "@/components/shared/status-chip";
import { FilterSelect } from "@/components/shared/filter-select";
import { ItensSelect } from "@/components/shared/items-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TooltipProvider } from "@/components/ui/tooltip";

import { buscaDosFiltros, type Filtros } from "../allocation/filtros";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { codigoDaTurma } from "../classes/logic";
import { TODAS } from "../shared/filter-neutral";
import type { AcoesDeEncaixe } from "./acoes";

export type OpcoesDosEncaixes = {
  blocos: { id: number; sigla: string; nome: string }[];
  itens: string[];
  turnos: { id: number; nome: string }[];
};

const MOTIVOS = ["contraturno", "sala_ocupada", "turma_sem_sala"] as const;
const rotuloMotivo = alocacao.ROTULO_DO_MOTIVO_SEM_SALA;

const avisoConflito = "A sala de referência da turma já tem uso nessa faixa de horário.";

function ClassRow({
  aula,
  selecionada,
  onSelecionar,
}: {
  aula: alocacao.AulaSemSala;
  selecionada: boolean;
  onSelecionar: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelecionar}
        aria-current={selecionada ? "true" : undefined}
        className={cn(
          "flex w-full flex-wrap items-start justify-between gap-x-3 gap-y-1.5 border-b sm:flex-nowrap px-5 py-3 text-left transition-colors last:border-b-0",
          selecionada ? "bg-success-bg/60" : "hover:bg-secondary/60 focus-visible:bg-secondary/60",
        )}
      >
        <span className="grid gap-0.5">
          <span className="text-[14px]">
            <b>{codigoDaTurma(aula.turma.nome)}</b>
            <span className="text-muted-foreground"> · {aula.aula.disciplina}</span>
          </span>
          <span className="text-[12.5px] text-muted-foreground">{aula.aula.quando}</span>
        </span>
        {aula.encaixadaNa ? (
          <StatusChip tom="ok">{aula.encaixadaNa.codigo}</StatusChip>
        ) : (
          <StatusChip tom="atencao">{rotuloMotivo[aula.motivo]}</StatusChip>
        )}
      </button>
    </li>
  );
}

function RoomRow({
  posicao,
  candidata,
  quantidade,
  blocoNome,
  pedeConfirmacao,
  gravando,
  onEncaixar,
}: {
  posicao: number;
  candidata: alocacao.SalaCandidata;
  /** Os alunos da aula; nulo quando a turma ainda não tem quantidade. */
  quantidade: number | null;
  blocoNome: string;
  pedeConfirmacao: boolean;
  gravando: boolean;
  onEncaixar: () => void;
}) {
  const { sala, cabe, defeitos, destinada } = candidata;

  return (
    <li className="grid grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 rounded-xl border border-border bg-card px-4 py-3.5">
      <span
        aria-hidden
        className="grid size-[30px] place-items-center rounded-full border border-success-border bg-success-bg text-[13px] font-bold text-success"
      >
        {posicao}
      </span>

      <div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <b className="font-mono text-[14.5px]">{sala.codigo}</b>
          <span className="text-[12.5px] text-muted-foreground">
            {blocoNome} ·{" "}
            {sala.capacidade === null ? "capacidade desconhecida" : `${sala.capacidade} cadeiras`} ·{" "}
            {sala.tipo === "laboratorio" ? "Laboratório" : "Sala convencional"}
          </span>
          {destinada ? <StatusChip tom="ok">destinada ao curso</StatusChip> : null}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1">
          <Criterion atende>Livre nas faixas de horário</Criterion>
          {/* Sem a quantidade de alunos não dá para dizer se a sala comporta: o serviço dá cabe=false. */}
          <Criterion atende={sala.capacidade === null || quantidade === null || cabe}>
            {sala.capacidade === null
              ? "Capacidade desconhecida"
              : quantidade === null
                ? "Quantidade de alunos desconhecida"
                : cabe
                  ? "Comporta a aula"
                  : "Acima da capacidade"}
          </Criterion>
          {defeitos.length ? <Criterion atende={false}>{defeitos.join(", ")} com defeito</Criterion> : null}
        </div>
      </div>

      <Button
        type="button"
        variant={posicao === 1 || pedeConfirmacao ? "default" : "outline"}
        size="sm"
        disabled={gravando}
        onClick={onEncaixar}
      >
        {pedeConfirmacao ? "Confirmar e encaixar" : "Encaixar"}
      </Button>
    </li>
  );
}

/**
 * As aulas sem sala do semestre e as salas livres para a aula escolhida, como o serviço as dá. A
 * aula escolhida e os filtros das salas moram na URL: a página relê as salas com eles.
 */
export function FitsPanel({
  aulas,
  atualId,
  salas,
  erroDasSalas,
  filtros,
  opcoes,
  acoes,
}: {
  aulas: alocacao.AulaSemSala[];
  atualId: number | null;
  /** As salas livres da aula escolhida; nulas quando a aula já está encaixada ou a leitura falhou. */
  salas: alocacao.SalasParaEncaixe | null;
  erroDasSalas?: string;
  filtros: Filtros;
  opcoes: OpcoesDosEncaixes;
  acoes: AcoesDeEncaixe;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [atualizando, startTransition] = useTransition();
  const { gravando, recusa: recusaDoServico, gravar } = useGravacao();

  const [termo, setTermo] = useState("");
  const [turno, setTurno] = useState<string>(TODAS);
  const [motivo, setMotivo] = useState<string>("");
  const [mostrarEncaixadas, setMostrarEncaixadas] = useState(false);
  const [soQueCabem, setSoQueCabem] = useState(false);
  // A sala para a qual a recusa veio: a confirmação de capacidade vale só para ela.
  const [salaDaRecusa, setSalaDaRecusa] = useState<number | null>(null);

  // Os filtros já pedidos, mesmo que a URL ainda não os tenha (as props só mudam ao terminar a navegação).
  const pedidos = useRef(filtros);
  useEffect(() => {
    pedidos.current = filtros;
  }, [filtros]);

  function ir(novos: Filtros, aulaId: number | null) {
    pedidos.current = novos;
    const busca = new URLSearchParams(buscaDosFiltros(novos));
    if (aulaId !== null) busca.set("aula", String(aulaId));
    const texto = busca.toString();
    startTransition(() => router.replace(texto ? `${pathname}?${texto}` : pathname, { scroll: false }));
  }

  const nomeDoTurno = useMemo(() => new Map(opcoes.turnos.map((t) => [t.id, t.nome])), [opcoes.turnos]);
  const blocoDe = useMemo(() => new Map(opcoes.blocos.map((b) => [b.id, b])), [opcoes.blocos]);

  const base = useMemo(
    () =>
      aulas.filter(
        (a) =>
          (mostrarEncaixadas || !a.encaixadaNa) &&
          (turno === TODAS || nomeDoTurno.get(a.aula.turnoId) === turno) &&
          (!termo || `${codigoDaTurma(a.turma.nome)} ${a.aula.disciplina}`.toLowerCase().includes(termo.toLowerCase())),
      ),
    [aulas, mostrarEncaixadas, turno, termo, nomeDoTurno],
  );
  const lista = base.filter((a) => !motivo || a.motivo === motivo);
  const atual = aulas.find((a) => a.aula.id === atualId) ?? null;

  const pendentes = aulas.filter((a) => !a.encaixadaNa).length;
  // Sem a quantidade de alunos, nenhuma sala "comporta": o filtro não tem como separar, e não esconde nenhuma.
  const candidatas = (salas?.salas ?? []).filter((c) => !soQueCabem || c.cabe || atual?.quantidade === null);
  const temFiltro = filtros.blocoId !== undefined || filtros.itens.length > 0;
  const recusa = recusaDoServico && salaDaRecusa !== null ? recusaDoServico : null;
  const pedeConfirmacao = recusa?.regra === "RN25";

  async function encaixar(salaId: number) {
    if (!atual) return;
    const confirmar = pedeConfirmacao && salaDaRecusa === salaId;
    const resultado = await gravar(() => acoes.encaixar({ aulaId: atual.aula.id, salaId, confirmarCapacidade: confirmar }));
    if (!resultado.ok) setSalaDaRecusa(salaId);
    else setSalaDaRecusa(null);
  }

  async function soltar() {
    if (!atual) return;
    const resultado = await gravar(() => acoes.soltar(atual.aula.id));
    setSalaDaRecusa(resultado.ok ? null : -1);
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <SectionCard>
            <SectionTitle titulo="Aulas sem sala" descricao={`${pendentes} ${pendentes === 1 ? "pendente" : "pendentes"}`} />
            <div className="flex flex-col gap-3 border-b px-5 py-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px] flex-1">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    type="search"
                    value={termo}
                    onChange={(e) => setTermo(e.target.value)}
                    placeholder="Buscar turma ou disciplina"
                    aria-label="Buscar turma ou disciplina"
                    className="h-9 bg-secondary pr-2.5 pl-8"
                  />
                </div>
                <FilterSelect
                  rotulo="Turno"
                  legenda="Todos os turnos"
                  valor={turno}
                  opcoes={opcoes.turnos.map((t) => t.nome)}
                  onChange={setTurno}
                />
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por motivo">
                {["", ...MOTIVOS].map((m) => {
                  const quantidade = m === "" ? base.length : base.filter((a) => a.motivo === m).length;
                  return (
                    <button
                      key={m || "todos"}
                      type="button"
                      onClick={() => setMotivo(m)}
                      aria-pressed={motivo === m}
                      aria-label={
                        m === ""
                          ? "Filtrar por motivo: todas as aulas"
                          : `Filtrar por motivo: ${rotuloMotivo[m as alocacao.MotivoSemSala]}`
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-semibold transition-colors",
                        motivo === m
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:bg-secondary",
                      )}
                    >
                      {m === "" ? "Todos" : rotuloMotivo[m as alocacao.MotivoSemSala]}
                      <b className="font-bold">{quantidade}</b>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={mostrarEncaixadas}
                  onCheckedChange={(marcado) => setMostrarEncaixadas(marcado === true)}
                />
                Mostrar já encaixadas
              </label>
            </div>

            {lista.length ? (
              <ul>
                {lista.map((aula) => (
                  <ClassRow
                    key={aula.aula.id}
                    aula={aula}
                    selecionada={atual?.aula.id === aula.aula.id}
                    onSelecionar={() => ir(pedidos.current, aula.aula.id)}
                  />
                ))}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <p className="text-[15px] font-semibold">Nenhuma aula encontrada</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {mostrarEncaixadas || pendentes > 0 ? "Mude a busca ou os filtros." : "Todas as aulas já têm sala."}
                </p>
              </div>
            )}
          </SectionCard>

          {atual ? (
            <SectionCard>
              <SectionTitle
                titulo={`${codigoDaTurma(atual.turma.nome)} · ${atual.aula.disciplina}`}
                descricao={`${atual.aula.quando}${atual.quantidade !== null ? ` · ${atual.quantidade} alunos` : ""}`}
                extra={
                  atual.encaixadaNa ? (
                    <StatusChip tom="ok">encaixada na {atual.encaixadaNa.codigo}</StatusChip>
                  ) : (
                    <StatusChip tom="atencao">{rotuloMotivo[atual.motivo]}</StatusChip>
                  )
                }
              />

              {atual.encaixadaNa ? (
                <div className="flex flex-col gap-3 px-5 py-4">
                  <p className="text-[13.5px]">
                    A aula tem a sala <b className="font-mono">{atual.encaixadaNa.codigo}</b> só nessas faixas de horário.
                  </p>
                  {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
                  <div>
                    <Button type="button" variant="outline" size="sm" disabled={gravando} onClick={soltar}>
                      Remover encaixe
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3 border-b px-5 py-4">
                    {atual.motivo === "sala_ocupada" ? (
                      <Notice tom="atencao" titulo="Sala de referência ocupada.">
                        {avisoConflito}
                      </Notice>
                    ) : null}
                    {(salas?.avisos ?? []).map((aviso) => (
                      <Notice key={aviso} tom="atencao">
                        {aviso}
                      </Notice>
                    ))}
                    <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
                      <b className="text-[13.5px]">
                        {candidatas.length} {candidatas.length === 1 ? "sala livre" : "salas livres"} nessas faixas de horário
                        {atualizando ? <span className="font-medium text-muted-foreground"> · atualizando…</span> : null}
                      </b>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <FilterSelect
                          rotulo="Bloco"
                          legenda="Todos os blocos"
                          valor={filtros.blocoId === undefined ? TODAS : String(filtros.blocoId)}
                          opcoes={opcoes.blocos.map((b) => String(b.id))}
                          rotuloDe={(v) => blocoDe.get(Number(v))?.nome ?? v}
                          onChange={(v) =>
                            ir({ ...pedidos.current, blocoId: v === TODAS ? undefined : Number(v) }, atual.aula.id)
                          }
                        />
                        <label className="flex items-center gap-2 text-[13px]">
                          <Checkbox checked={soQueCabem} onCheckedChange={(marcado) => setSoQueCabem(marcado === true)} />
                          Só salas que comportam a aula
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {opcoes.itens.length ? (
                        <ItensSelect
                          rotulo="Itens de vistoria em funcionamento"
                          itens={opcoes.itens}
                          valores={filtros.itens}
                          onChange={(itens) => ir({ ...pedidos.current, itens }, atual.aula.id)}
                        />
                      ) : null}
                      {temFiltro ? (
                        <Button variant="ghost" size="sm" onClick={() => ir({ itens: [] }, atual.aula.id)}>
                          Limpar filtros
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {erroDasSalas ? (
                    <div className="px-5 py-4">
                      <Recusa>{erroDasSalas}</Recusa>
                    </div>
                  ) : candidatas.length ? (
                    <>
                      {recusa ? (
                        <div className="px-5 pt-4">
                          {pedeConfirmacao ? <Notice tom="atencao">{recusa.motivo}</Notice> : <Recusa>{recusa.motivo}</Recusa>}
                        </div>
                      ) : null}
                      <ul className="flex flex-col gap-2 px-5 py-4">
                        {candidatas.map((candidata, indice) => (
                          <RoomRow
                            key={candidata.sala.id}
                            posicao={indice + 1}
                            candidata={candidata}
                            quantidade={atual.quantidade}
                            blocoNome={blocoDe.get(candidata.sala.bloco.id)?.nome ?? candidata.sala.bloco.sigla}
                            pedeConfirmacao={pedeConfirmacao && salaDaRecusa === candidata.sala.id}
                            gravando={gravando}
                            onEncaixar={() => encaixar(candidata.sala.id)}
                          />
                        ))}
                      </ul>
                    </>
                  ) : (
                    <div className="px-5 py-8 text-center">
                      <p className="flex items-center justify-center gap-1.5 text-[15px] font-semibold">
                        <AlertTriangle className="size-4 text-warning" aria-hidden />
                        Nenhuma sala livre
                      </p>
                      <p className="mt-1 text-[13px] text-muted-foreground">
                        {salas?.salas.length
                          ? `Nenhuma sala atende aos filtros. Tire algum filtro para ver as ${salas.salas.length} salas livres.`
                          : "Tente outra faixa de horário ou registre uma reserva."}
                      </p>
                    </div>
                  )}
                </>
              )}
            </SectionCard>
          ) : (
            <SectionCard>
              <div className="px-5 py-8 text-center">
                <p className="text-[15px] font-semibold">Nenhuma aula selecionada</p>
                <p className="mt-1 text-[13px] text-muted-foreground">Escolha uma aula na lista ao lado.</p>
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}

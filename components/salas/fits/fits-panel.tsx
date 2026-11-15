"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Search } from "lucide-react";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { Notice } from "@/components/salas/notice";
import { Criterion } from "@/components/salas/criterion";
import { StatusChip } from "@/components/salas/status-chip";
import { FilterSelect } from "@/components/salas/filter-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "cn";

import { TODAS } from "../filter-neutral";
import { useBlocos, useCatalogo } from "../registry/registry-store";
import { turnos } from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import {
  avisoConflito,
  motivosEncaixe,
  rotuloMotivo,
  type AulaEncaixe,
  type MotivoEncaixe,
} from "./fits-data";
import {
  alunosDaAula,
  aulasParaEncaixe,
  filtroEncaixePadrao,
  horariosDaAula,
  nomeDaAula,
  rotuloQuando,
  salasParaEncaixe,
  type CandidataEncaixe,
  type FiltroEncaixe,
} from "./fits-logic";
import { encaixarAula, soltarAula, useAvisoEncaixe, useSalasDadas } from "./fits-store";

/** Uma aula da lista da esquerda: o que ela é, quando acontece e o que tem hoje. */
function ClassRow({
  aula,
  selecionada,
  onSelecionar,
}: {
  aula: AulaEncaixe;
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
          "flex w-full items-start justify-between gap-3 border-b px-5 py-3 text-left transition-colors last:border-b-0",
          selecionada
            ? "bg-success-bg/60"
            : "hover:bg-secondary/60 focus-visible:bg-secondary/60",
        )}
      >
        <span className="grid gap-0.5">
          <span className="text-[14px]">
            <b>{nomeDaAula(aula)}</b>
            <span className="text-muted-foreground"> · {aula.disciplina}</span>
          </span>
          <span className="text-[12.5px] text-muted-foreground">
            {rotuloQuando(aula)}
          </span>
        </span>
        {aula.sala ? (
          <StatusChip tom="ok">{aula.sala}</StatusChip>
        ) : (
          <StatusChip tom="atencao">{rotuloMotivo[aula.motivo]}</StatusChip>
        )}
      </button>
    </li>
  );
}

/**
 * Uma sala que pode receber a aula: a posição, o que a sala é, o que cada
 * critério disse dela e o botão que dá a sala a ela — só naquela faixa.
 */
function RoomRow({
  posicao,
  candidata,
  escolhida,
  onEncaixar,
  onSoltar,
}: {
  posicao: number;
  candidata: CandidataEncaixe;
  escolhida: boolean;
  onEncaixar: () => void;
  onSoltar: () => void;
}) {
  const blocos = useBlocos();
  const { sala, capacidade, defeitos, destinacao } = candidata;

  return (
    <li
      className={cn(
        "grid grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 rounded-xl border bg-card px-4 py-3.5",
        escolhida ? "border-success-border" : "border-border",
      )}
    >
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
            {blocos[sala.bloco]} ·{" "}
            {sala.cadeiras === null
              ? "capacidade desconhecida"
              : `${sala.cadeiras} cadeiras`}{" "}
            · {sala.tipo}
          </span>
          {destinacao ? (
            <StatusChip tom="ok">destinada a {destinacao}</StatusChip>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1">
          <Criterion atende>Livre nas faixas de horário</Criterion>
          <Criterion atende={capacidade !== "acima"}>
            {capacidade === "desconhecida"
              ? "Capacidade desconhecida"
              : capacidade === "comporta"
                ? "Comporta a aula"
                : "Acima da capacidade"}
          </Criterion>
          {defeitos.length ? (
            <Criterion atende={false}>{defeitos.join(", ")} com defeito</Criterion>
          ) : null}
        </div>
      </div>

      {escolhida ? (
        <Button type="button" variant="outline" size="sm" onClick={onSoltar}>
          Remover encaixe
        </Button>
      ) : (
        <Button
          type="button"
          variant={posicao === 1 ? "default" : "outline"}
          size="sm"
          onClick={onEncaixar}
        >
          Encaixar
        </Button>
      )}
    </li>
  );
}

/**
 * Encaixes (protótipo `telas-alocacao.js`): a lista de aulas que esperam sala à
 * esquerda, as salas que podem recebê-las à direita. Dar a sala não mexe no
 * resto da grade da turma — a sala vale só naquelas faixas.
 */
export function FitsPanel({ aulaInicial }: { aulaInicial?: string }) {
  const turmas = useTurmas();
  const salasDadas = useSalasDadas();
  const aviso = useAvisoEncaixe();
  const blocos = useBlocos();
  /* Só o que ainda está no formulário de vistoria pode ser pedido. */
  const itensVistoria = useCatalogo().filter((i) => i.ativo).map((i) => i.nome);

  const [termo, setTermo] = useState("");
  const [turno, setTurno] = useState<string>(TODAS);
  const [motivo, setMotivo] = useState<string>("");
  const [mostrarEncaixadas, setMostrarEncaixadas] = useState(false);
  const [filtro, setFiltro] = useState<FiltroEncaixe>(filtroEncaixePadrao);
  const [selecionada, setSelecionada] = useState<string | null>(aulaInicial ?? null);

  const aulas = useMemo(
    () => aulasParaEncaixe(turmas, salasDadas),
    [turmas, salasDadas],
  );

  /* Busca e turno formam a base; o motivo filtra a base — é dele a contagem do chip. */
  const base = useMemo(
    () =>
      aulas.filter(
        (a) =>
          (mostrarEncaixadas || !a.sala) &&
          (turno === TODAS || a.turno === turno) &&
          (!termo ||
            `${nomeDaAula(a)} ${a.disciplina}`.toLowerCase().includes(termo.toLowerCase())),
      ),
    [aulas, mostrarEncaixadas, turno, termo],
  );
  const lista = base.filter((a) => !motivo || a.motivo === motivo);

  /*
    A aula pedida no link fica aberta mesmo quando o filtro a esconde — quem clicou
    "Encaixar" na tela da turma quer ver aquela aula, não a primeira da lista.
  */
  const atual =
    aulas.find((a) => a.id === selecionada) ??
    lista.find((a) => !a.sala) ??
    lista[0];

  /* São ~26 salas por aula; calcular direto custa menos que manter o memo à prova de bala. */
  const candidatas = atual
    ? salasParaEncaixe(atual, filtro, turmas, salasDadas)
    : { lista: [], total: 0 };

  const pendentes = aulas.filter((a) => !a.sala).length;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {aviso ? (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-sm text-info"
          >
            <span>{aviso}</span>
          </div>
        ) : null}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <SectionCard>
            <SectionTitle
              titulo="Aulas sem sala"
              descricao={`${pendentes} ${pendentes === 1 ? "pendente" : "pendentes"}`}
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
                  opcoes={turnos}
                  onChange={setTurno}
                />
              </div>

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Filtrar por motivo"
              >
                {["", ...motivosEncaixe].map((m) => {
                  const quantidade =
                    m === ""
                      ? base.length
                      : base.filter((a) => a.motivo === m).length;
                  return (
                    <button
                      key={m || "todos"}
                      type="button"
                      onClick={() => setMotivo(m)}
                      aria-pressed={motivo === m}
                      aria-label={
                        m === ""
                          ? "Filtrar por motivo: todas as aulas"
                          : `Filtrar por motivo: ${rotuloMotivo[m as MotivoEncaixe]}`
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-semibold transition-colors",
                        motivo === m
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:bg-secondary",
                      )}
                    >
                      {m === "" ? "Todos" : rotuloMotivo[m as MotivoEncaixe]}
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
                    key={aula.id}
                    aula={aula}
                    selecionada={atual?.id === aula.id}
                    onSelecionar={() => setSelecionada(aula.id)}
                  />
                ))}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <p className="text-[15px] font-semibold">Nenhuma aula encontrada</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {mostrarEncaixadas || pendentes > 0
                    ? "Mude a busca ou os filtros."
                    : "Todas as aulas já têm sala."}
                </p>
              </div>
            )}
          </SectionCard>

          {atual ? (
            <SectionCard>
              <SectionTitle
                titulo={`${nomeDaAula(atual)} · ${atual.disciplina}`}
                descricao={`${rotuloQuando(atual)} (${horariosDaAula(atual)})${
                  alunosDaAula(atual, turmas) !== null
                    ? ` · ${alunosDaAula(atual, turmas)} alunos`
                    : ""
                }`}
                extra={
                  atual.sala ? (
                    <StatusChip tom="ok">encaixada na {atual.sala}</StatusChip>
                  ) : (
                    <StatusChip tom="atencao">{atual.motivo}</StatusChip>
                  )
                }
              />
              <div className="flex flex-col gap-3 border-b px-5 py-4">
                {atual.motivo === "Conflito com a nova versão do horário" ? (
                  <Notice tom="atencao" titulo="Conflito com a nova versão do horário.">
                    {avisoConflito}
                  </Notice>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
                  <b className="text-[13.5px]">
                    {candidatas.lista.length}{" "}
                    {candidatas.lista.length === 1
                      ? "sala livre"
                      : "salas livres"}{" "}
                    nessas faixas de horário
                    {candidatas.lista.length < candidatas.total ? (
                      <span className="font-medium text-muted-foreground">
                        {" "}
                        de {candidatas.total}
                      </span>
                    ) : null}
                  </b>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <FilterSelect
                      rotulo="Bloco"
                      legenda="Todos os blocos"
                      valor={filtro.bloco || TODAS}
                      opcoes={Object.keys(blocos)}
                      rotuloDe={(sigla) => blocos[sigla] ?? sigla}
                      onChange={(v) =>
                        setFiltro((f) => ({ ...f, bloco: v === TODAS ? "" : v }))
                      }
                    />
                    <label className="flex items-center gap-2 text-[13px]">
                      <Checkbox
                        checked={filtro.cabe}
                        onCheckedChange={(marcado) =>
                          setFiltro((f) => ({ ...f, cabe: marcado === true }))
                        }
                      />
                      Só salas que comportam a aula
                    </label>
                  </div>
                </div>

                {/* A aula pode precisar de projetor, ar ou computador funcionando. */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {itensVistoria.map((item) => (
                    <label key={item} className="flex items-center gap-1.5 text-[13px]">
                      <Checkbox
                        checked={filtro.itens.includes(item)}
                        onCheckedChange={(marcado) =>
                          setFiltro((f) => ({
                            ...f,
                            itens:
                              marcado === true
                                ? [...f.itens, item]
                                : f.itens.filter((i) => i !== item),
                          }))
                        }
                      />
                      {item}
                    </label>
                  ))}
                </div>
              </div>

              {candidatas.lista.length ? (
                <ul className="flex flex-col gap-2 px-5 py-4">
                  {candidatas.lista.map((candidata, indice) => (
                    <RoomRow
                      key={candidata.sala.codigo}
                      posicao={indice + 1}
                      candidata={candidata}
                      escolhida={atual.sala === candidata.sala.codigo}
                      onEncaixar={() => encaixarAula(atual, candidata.sala.codigo)}
                      onSoltar={() => soltarAula(atual)}
                    />
                  ))}
                </ul>
              ) : (
                <div className="px-5 py-8 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-[15px] font-semibold">
                    <AlertTriangle className="size-4 text-warning" aria-hidden />
                    Nenhuma sala livre
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {candidatas.total
                      ? `Nenhuma sala atende aos filtros. Tire algum filtro para ver as ${candidatas.total} salas livres.`
                      : "Tente outra faixa de horário ou registre uma reserva."}
                  </p>
                </div>
              )}
            </SectionCard>
          ) : (
            <SectionCard>
              <div className="px-5 py-8 text-center">
                <p className="text-[15px] font-semibold">Nenhuma aula selecionada</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Escolha uma aula na lista ao lado.
                </p>
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}

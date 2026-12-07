"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, Check } from "lucide-react";
import type { alocacao } from "@aloca/contracts";
import { cn } from "cn";

import { SectionCard } from "@/components/shared/section-card";
import { Criterion } from "@/components/shared/criterion";
import { InfoNote } from "@/components/shared/info-note";
import { Notice } from "@/components/shared/notice";
import { FilterSelect } from "@/components/shared/filter-select";
import { ItensSelect } from "@/components/shared/items-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { hrefDaTurma } from "@/lib/turmas/url";

import { TODAS } from "../shared/filter-neutral";
import { codigoDaTurma } from "../classes/logic";
import type { AcoesDaAlocacao } from "./acoes";
import { buscaDosFiltros, type Filtros, temFiltro } from "./filtros";
import { RoomDialog } from "./room-dialog";
import { explicacoesAlocacao } from "./rooms-data";

/** As opções dos filtros, do banco: os blocos pelo id e os itens do formulário de vistoria. */
export type OpcoesDosFiltros = {
  blocos: { id: number; sigla: string; nome: string }[];
  itens: string[];
};

function Step({
  numero,
  rotulo,
  estado,
}: {
  numero: number;
  rotulo: string;
  estado: "feito" | "atual" | "espera";
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-2 text-[13px] font-semibold",
        estado === "espera" ? "text-muted-foreground" : "text-foreground",
        numero > 1 && "before:mr-1 before:h-px before:w-6 before:bg-border before:content-['']",
      )}
    >
      <span
        className={cn(
          "grid size-6 place-items-center rounded-full text-xs font-bold",
          estado === "espera" ? "bg-secondary text-muted-foreground" : "bg-primary text-primary-foreground",
        )}
        aria-hidden
      >
        {estado === "feito" ? <Check className="size-3.5" /> : numero}
      </span>
      {rotulo}
    </li>
  );
}

/**
 * Os três primeiros motivos do serviço são sempre faixas livres, bloco e capacidade (RN29);
 * depois vêm sobra, destinação e sala anterior. Só a sobra é sinal contra.
 */
function atendeAoMotivo(c: alocacao.SalaCandidata, i: number, motivo: string): boolean {
  if (i === 0) return c.livres === c.total;
  if (i === 1) return c.doBloco;
  // A capacidade ou a quantidade desconhecida não é sinal contra, como no encaixe: o serviço só não sabe dizer.
  if (i === 2) return c.cabe || motivo.endsWith("desconhecida");
  return motivo !== "sobra de cadeiras";
}

function RoomCard({
  posicao,
  candidata,
  onEscolher,
}: {
  posicao: number | null;
  candidata: alocacao.SalaCandidata;
  onEscolher: () => void;
}) {
  const { sala, impedimentos, motivo, defeitos } = candidata;
  const sugestao = impedimentos.length === 0;

  return (
    <li
      className={cn(
        "grid grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 rounded-xl border bg-card px-4 py-3.5",
        sugestao ? "border-border" : "border-dashed bg-secondary/40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-[30px] place-items-center rounded-full border text-[13px] font-bold",
          sugestao ? "border-success-border bg-success-bg text-success" : "border-border text-muted-foreground",
        )}
      >
        {posicao ?? "–"}
      </span>

      <div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <b className="font-mono text-[14.5px]">{sala.codigo}</b>
          <span className="text-[12.5px] text-muted-foreground">
            {sala.bloco.sigla} ·{" "}
            {sala.capacidade === null ? "capacidade desconhecida" : `${sala.capacidade} cadeiras`}
          </span>
        </div>

        {!sugestao ? (
          <p className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-destructive">
            <AlertTriangle className="size-3.5" aria-hidden />
            Fora das sugestões: {impedimentos.join("; ")}
          </p>
        ) : null}

        <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1">
          {motivo.map((m, i) => (
            <Criterion key={m} atende={atendeAoMotivo(candidata, i, m)}>
              {m}
            </Criterion>
          ))}
          {defeitos.length ? <Criterion atende={false}>{defeitos.join(", ")} com defeito</Criterion> : null}
        </div>
      </div>

      <Button
        type="button"
        variant={posicao === 1 && sugestao ? "default" : "outline"}
        size="sm"
        onClick={onEscolher}
      >
        Escolher
      </Button>
    </li>
  );
}

/** Os filtros das sugestões (RF045). Moram na URL: a página relê as salas do serviço com eles. */
function FiltrosDasSalas({ filtros, opcoes }: { filtros: Filtros; opcoes: OpcoesDosFiltros }) {
  const router = useRouter();
  const pathname = usePathname();
  const [atualizando, startTransition] = useTransition();
  const [capacidade, setCapacidade] = useState(filtros.capacidadeMinima ? String(filtros.capacidadeMinima) : "");
  // Os filtros já pedidos, mesmo que a URL ainda não os tenha: as props só mudam quando a navegação
  // termina, e uma segunda mudança antes disso partiria dos filtros velhos e apagaria a primeira.
  const pedidos = useRef(filtros);
  useEffect(() => {
    pedidos.current = filtros;
  }, [filtros]);

  function aplicar(novos: Filtros) {
    pedidos.current = novos;
    const busca = buscaDosFiltros(novos);
    startTransition(() => router.replace(busca ? `${pathname}?${busca}` : pathname, { scroll: false }));
  }

  function mudarCapacidade(valor: string) {
    setCapacidade(valor);
    const n = Number(valor);
    if (valor === "") aplicar({ ...pedidos.current, capacidadeMinima: undefined });
    else if (Number.isInteger(n) && n > 0) aplicar({ ...pedidos.current, capacidadeMinima: n });
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <FilterSelect
        rotulo="Bloco"
        legenda="Todos os blocos"
        valor={filtros.blocoId === undefined ? TODAS : String(filtros.blocoId)}
        opcoes={opcoes.blocos.map((b) => String(b.id))}
        rotuloDe={(v) => opcoes.blocos.find((b) => String(b.id) === v)?.nome ?? v}
        onChange={(v) => aplicar({ ...pedidos.current, blocoId: v === TODAS ? undefined : Number(v) })}
      />
      <label className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
        Cadeiras mínimas
        <Input
          type="number"
          min={1}
          value={capacidade}
          aria-label="Cadeiras mínimas"
          onChange={(e) => mudarCapacidade(e.target.value)}
          className="h-9 w-[90px] bg-background px-2.5"
        />
      </label>
      {opcoes.itens.length ? (
        <ItensSelect
          rotulo="Itens de vistoria em funcionamento"
          itens={opcoes.itens}
          valores={filtros.itens}
          onChange={(novos) => aplicar({ ...pedidos.current, itens: novos })}
        />
      ) : null}
      {temFiltro(filtros) || capacidade !== "" ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setCapacidade("");
            aplicar({ itens: [] });
          }}
        >
          Limpar filtros
        </Button>
      ) : null}
      {atualizando ? (
        <span role="status" className="text-[13px] text-muted-foreground">
          Atualizando as salas…
        </span>
      ) : null}
    </div>
  );
}

/**
 * Alocação (turma sem sala) ou troca (turma com sala) da sala de referência. A lista, a ordem
 * e os motivos são do serviço (RN29, RN30); a prévia e a gravação, das ações da página.
 */
export function AllocationPanel({
  turma,
  sugestoes,
  filtros,
  opcoes,
  acoes,
}: {
  turma: alocacao.TurmaDetalhada;
  sugestoes: alocacao.Sugestoes;
  filtros: Filtros;
  opcoes: OpcoesDosFiltros;
  acoes: AcoesDaAlocacao;
}) {
  const [todas, setTodas] = useState(false);
  const [escolhida, setEscolhida] = useState<alocacao.SalaCandidata | null>(null);

  const codigo = codigoDaTurma(turma.nome);
  const atual = turma.salaReferencia;
  const { quantidadeConsiderada: quantidade, picoDefinidoPor: pico, aulasNaSala } = sugestoes;
  const fora = sugestoes.foraDasSugestoes.length;
  const lista = todas ? [...sugestoes.sugestoes, ...sugestoes.foraDasSugestoes] : sugestoes.sugestoes;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-tight font-semibold">
              {atual ? "Troca de sala da " : "Alocação da "}
              <span className="font-semibold">{codigo}</span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[15px] text-muted-foreground">
              {turma.curso.nome} · {turma.turno.nome} ·{" "}
              {quantidade === null ? "sem estimativa de alunos" : `${quantidade} alunos considerados`}
              {pico ? ` (pico em ${pico})` : ""}
              <InfoNote assunto="quantidade de alunos considerada" texto={explicacoesAlocacao.quantidade} />
              {atual ? (
                <>
                  {" · sala atual "}
                  <span className="font-mono text-foreground">{atual.codigo}</span>
                </>
              ) : null}
            </p>
          </div>
          <Link
            href={hrefDaTurma(turma)}
            className={cn(
              "inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium",
              "hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            )}
          >
            Cancelar
          </Link>
        </div>

        <ol className="flex flex-wrap items-center gap-2">
          <Step numero={1} rotulo="Turma" estado="feito" />
          <Step numero={2} rotulo="Escolher sala" estado={escolhida ? "feito" : "atual"} />
          <Step
            numero={3}
            rotulo={atual ? "Data e usos afetados" : "Conferir e salvar"}
            estado={escolhida ? "atual" : "espera"}
          />
        </ol>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <SectionCard>
            <div className="border-b px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[17px] font-semibold">
                Salas para a {codigo}
                <InfoNote assunto="de onde vêm as sugestões" texto={explicacoesAlocacao.sugestao} />
              </h2>
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                {aulasNaSala} aulas usam a sala de referência.
              </p>
            </div>

            <div className="flex flex-col gap-3 border-b px-5 py-4">
              {sugestoes.avisos.map((aviso) => (
                <Notice key={aviso} tom="atencao">
                  {aviso}
                </Notice>
              ))}
              <FiltrosDasSalas filtros={filtros} opcoes={opcoes} />

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <Tabs value={todas ? "todas" : "sugestoes"} onValueChange={(v) => setTodas(v === "todas")}>
                  <TabsList>
                    <TabsTrigger value="sugestoes">
                      Sugestões <b className="ml-1">{sugestoes.sugestoes.length}</b>
                    </TabsTrigger>
                    <TabsTrigger value="todas">
                      Todas as salas <b className="ml-1">{sugestoes.sugestoes.length + fora}</b>
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
                <span className="text-[13px] text-muted-foreground">
                  {todas
                    ? `${fora} ${fora === 1 ? "sala fora das sugestões aparece" : "salas fora das sugestões aparecem"} no fim, com o motivo`
                    : `${fora} ${fora === 1 ? "sala fica" : "salas ficam"} fora das sugestões`}
                </span>
              </div>
            </div>

            <div className="p-5">
              {lista.length === 0 ? (
                <div className="grid justify-items-center gap-1.5 py-9 text-center text-muted-foreground">
                  <b className="text-[15px] text-foreground">Nenhuma sala com esses filtros</b>
                  <span className="text-sm">
                    {fora > 0 && !todas
                      ? "Veja “Todas as salas” para incluir as que estão fora das sugestões."
                      : "Tire algum filtro."}
                  </span>
                </div>
              ) : (
                <ul className="grid gap-2.5">
                  {lista.map((c, i) => (
                    <RoomCard
                      key={c.sala.id}
                      posicao={c.impedimentos.length === 0 ? i + 1 : null}
                      candidata={c}
                      onEscolher={() => setEscolhida(c)}
                    />
                  ))}
                </ul>
              )}
            </div>
          </SectionCard>

          <aside>
            <SectionCard>
              <div className="border-b px-5 py-4">
                <h2 className="text-[17px] font-semibold">Como as sugestões são ordenadas</h2>
              </div>
              <div className="flex flex-col gap-2 p-5 text-[13.5px]">
                <span>1. Livre em todas as aulas da turma</span>
                <span>2. A sala anterior da turma e a destinada ao curso</span>
                <span>3. No bloco de referência do curso</span>
                <span>
                  4. Com cadeiras para{" "}
                  {quantidade === null ? "a quantidade de alunos considerada" : `${quantidade} alunos`}, sem
                  sobrar muitas
                </span>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Ficam fora das sugestões as salas indisponíveis, com uso fixo{" "}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline decoration-dotted underline-offset-2">no turno</span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-80">
                      {explicacoesAlocacao.usoFixo}
                    </TooltipContent>
                  </Tooltip>
                  , destinadas a outro curso{" "}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline decoration-dotted underline-offset-2">naquele turno</span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-80">
                      {explicacoesAlocacao.destinacao}
                    </TooltipContent>
                  </Tooltip>
                  , ou sem aula livre. Em “Todas as salas” elas aparecem no fim, com o motivo, e ainda podem
                  ser escolhidas.
                </p>
              </div>
            </SectionCard>
          </aside>
        </div>

        {escolhida ? (
          <RoomDialog
            key={escolhida.sala.id}
            turma={turma}
            candidata={escolhida}
            acoes={acoes}
            onFechar={() => setEscolhida(null)}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}

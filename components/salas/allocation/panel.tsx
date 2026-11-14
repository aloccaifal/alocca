"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Info,
  ShieldAlert,
} from "lucide-react";
import { cn } from "cn";

import { SectionCard } from "@/components/salas/section-card";
import { InfoNote } from "@/components/salas/info-note";
import { FilterSelect } from "@/components/salas/filter-select";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { TODAS } from "../filter-neutral";
import { cursoPadrao, porCurso } from "../classes/detail-data";
import { disciplinasDaTurma } from "../classes/detail-logic";
import { definirSala, useTurmas } from "../classes/store";
import type { Turma } from "../classes/classes-data";
import {
  blocos,
  dataPadraoTroca,
  explicacoesAlocacao,
  itensVistoria,
  salasPorCodigo,
} from "./rooms-data";
import {
  type CandidataSala,
  contarAulasDaTurma,
  contarSugestoes,
  defeitosDaSala,
  filtroSalasPadrao,
  salasParaTurma,
} from "./logic";

/** Janela do semestre letivo em que uma troca de sala pode valer. */
const dataMinima = "2026-02-09";
const dataMaxima = "2026-07-10";

/** "2026-04-20" → "20/04/2026". O campo é ISO; a tela lê em dias. */
function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** O que a turma ocupa em cada semestre: técnico tem ano letivo de dois semestres. */
function valePara(turma: Turma): string {
  return turma.nivel === "Técnico"
    ? "2026.1 e 2026.2 (ano letivo do técnico)"
    : "2026.1";
}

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
        // Traço entre um passo e o anterior, como no protótipo.
        estado !== undefined &&
          numero > 1 &&
          "before:mr-1 before:h-px before:w-6 before:bg-border before:content-['']",
      )}
    >
      <span
        className={cn(
          "grid size-6 place-items-center rounded-full text-xs font-bold",
          estado === "espera"
            ? "bg-secondary text-muted-foreground"
            : "bg-primary text-primary-foreground",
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
 * Aviso de consequência — o que a troca faz, não o que a tela mostra. Quatro
 * graus: o que impede, o que exige atenção, o que informa, o que está certo.
 */
function Notice({
  tom,
  titulo,
  children,
}: {
  tom: "critico" | "atencao" | "info" | "ok";
  titulo?: string;
  children: React.ReactNode;
}) {
  const tons = {
    critico: "border-destructive-border bg-destructive-bg text-destructive",
    atencao: "border-warning-border bg-warning-bg text-warning",
    info: "border-info-border bg-info-bg text-info",
    ok: "border-success-border bg-success-bg text-success",
  };
  const Icone =
    tom === "ok" ? Check : tom === "info" ? Info : tom === "critico" ? ShieldAlert : AlertTriangle;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-[10px] border px-4 py-3 text-sm",
        tons[tom],
      )}
    >
      <Icone className="mt-0.5 size-[18px] shrink-0" aria-hidden />
      <div className="grid gap-0.5">
        {titulo ? <b className="font-semibold">{titulo}</b> : null}
        <span>{children}</span>
      </div>
    </div>
  );
}

/** Um critério conferido na sala: verde quando atende, âmbar quando não. */
function Criterion({ atende, children }: { atende: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[12.5px]",
        atende ? "text-success" : "text-warning",
      )}
    >
      {atende ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <AlertTriangle className="size-3.5" aria-hidden />
      )}
      {children}
    </span>
  );
}

/**
 * Uma sala candidata, na ordem em que o sistema a pôs: a posição na lista, o que
 * a sala é, o que cada critério disse sobre ela e, quando ela ficou de fora, o
 * motivo escrito — sala que some sem explicação não é escolha, é sorte.
 */
function RoomCard({
  posicao,
  candidata,
  turma,
  onEscolher,
}: {
  posicao: number | null;
  candidata: CandidataSala;
  turma: Turma;
  onEscolher: () => void;
}) {
  const { sala, livres, total, doBloco, cabe, sobra, destinada, anterior, fora } =
    candidata;
  const sugestao = fora.length === 0;
  const todasLivres = livres === total;
  const defeitos = defeitosDaSala(sala);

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
          sugestao
            ? "border-success-border bg-success-bg text-success"
            : "border-border text-muted-foreground",
        )}
      >
        {posicao ?? "–"}
      </span>

      <div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <b className="font-mono text-[14.5px]">{sala.codigo}</b>
          <span className="text-[12.5px] text-muted-foreground">
            {blocos[sala.bloco]} · {sala.andar} ·{" "}
            {sala.cadeiras === null
              ? "capacidade desconhecida"
              : `${sala.cadeiras} cadeiras`}
          </span>
          {anterior ? <StatusChip tom="info">sala do semestre anterior</StatusChip> : null}
          {destinada ? <StatusChip tom="ok">destinada ao curso</StatusChip> : null}
        </div>

        {!sugestao ? (
          <p className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-destructive">
            <AlertTriangle className="size-3.5" aria-hidden />
            Fora das sugestões: {fora.join("; ")}
          </p>
        ) : null}

        <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1">
          <Criterion atende={todasLivres}>
            {todasLivres
              ? "Livre em todas as faixas de horário"
              : `Livre em ${livres} de ${total} faixas de horário`}
          </Criterion>
          <Criterion atende={doBloco}>
            {doBloco ? "No bloco de referência" : "Fora do bloco de referência"}
          </Criterion>
          <Criterion atende={cabe}>
            {sala.cadeiras === null
              ? "Capacidade desconhecida"
              : cabe
                ? "Comporta a turma"
                : "Acima da capacidade"}
          </Criterion>
          {sobra ? <Criterion atende={false}>Sobra de cadeiras</Criterion> : null}
          {defeitos.length ? (
            <Criterion atende={false}>{defeitos.join(", ")} com defeito</Criterion>
          ) : null}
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
      {/* A sala atual da turma não aparece aqui; o resto é escolha de quem vê. */}
      <span className="sr-only">
        {turma.sala ? `Sala atual: ${turma.sala}.` : "Turma sem sala."}
      </span>
    </li>
  );
}

/**
 * Alocação da turma (Figma 112:2): a pessoa escolhe a sala de referência e, quando
 * a turma já tem sala, a data em que a troca vale. Confirmar muda o estado da
 * sessão; o recado do que mudou é lido na tela da turma.
 */
export function AllocationPanel({ turma: turmaDoFixture }: { turma: Turma }) {
  const router = useRouter();
  const turmas = useTurmas();
  /*
    Sala atual é a da sessão, não a do arquivo: quem trocou a sala e voltou aqui
    vê a sala nova como ponto de partida.
  */
  const turma =
    useTurmas().find((t) => t.id === turmaDoFixture.id) ?? turmaDoFixture;

  const [filtro, setFiltro] = useState(filtroSalasPadrao);
  const [todas, setTodas] = useState(false);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [aPartirDe, setAPartirDe] = useState(dataPadraoTroca);
  const [assumeAcima, setAssumeAcima] = useState(false);

  const candidatas = useMemo(
    () => salasParaTurma(turma, filtro, turmas),
    [turma, filtro, turmas],
  );
  const { sugestoes, fora: foraCount } = contarSugestoes(candidatas);
  const outras = candidatas.length - sugestoes.length;
  const lista = todas ? candidatas : sugestoes;
  const aulas = contarAulasDaTurma(turma);
  const blocoCurso = (porCurso[turma.curso] ?? cursoPadrao).blocoCodigo;
  const maiorDisciplina = Math.max(
    0,
    ...disciplinasDaTurma(turma).map((d) => d.alunos ?? 0),
  );
  const pico =
    maiorDisciplina > (turma.alunos ?? 0)
      ? disciplinasDaTurma(turma).find((d) => d.alunos === maiorDisciplina)
          ?.disciplina
      : undefined;

  const escolhidaSala = escolhida ? salasPorCodigo.get(escolhida) : undefined;
  const acima =
    escolhidaSala !== undefined &&
    escolhidaSala.cadeiras !== null &&
    turma.alunos !== undefined &&
    turma.alunos > escolhidaSala.cadeiras;
  const temFiltro =
    filtro.bloco !== "" || filtro.cadeiras !== null || filtro.itens.length > 0;

  function escolher(codigo: string) {
    setEscolhida(codigo);
    setAssumeAcima(false);
  }

  function salvar() {
    if (!escolhida) return;
    definirSala(turma.id, escolhida, dataPorExtenso(aPartirDe));
    setEscolhida(null);
    router.push(`/alocacao/turmas/${turma.id}`);
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-tight font-semibold">
              {turma.sala ? "Troca de sala da " : "Alocação da "}
              <span className="font-semibold">{turma.codigo}</span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[15px] text-muted-foreground">
              {turma.curso} · {turma.turno} ·{" "}
              {turma.alunos === undefined
                ? "sem estimativa de alunos"
                : `${turma.alunos} alunos considerados`}
              {pico ? ` (pico em ${pico})` : ""}
              <InfoNote
                assunto="quantidade de alunos considerada"
                texto={explicacoesAlocacao.quantidade}
              />
              {turma.sala ? (
                <>
                  {" · sala atual "}
                  <span className="font-mono text-foreground">{turma.sala}</span>
                </>
              ) : null}
            </p>
          </div>
          <Link
            href={`/alocacao/turmas/${turma.id}`}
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
          <Step
            numero={2}
            rotulo="Escolher sala"
            estado={escolhida ? "feito" : "atual"}
          />
          <Step
            numero={3}
            rotulo={turma.sala ? "Data e usos afetados" : "Conferir e salvar"}
            estado={escolhida ? "atual" : "espera"}
          />
        </ol>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            <SectionCard>
              <div className="border-b px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[17px] font-semibold">
                  Salas para a {turma.codigo}
                  <InfoNote
                    assunto="de onde vêm as sugestões"
                    texto={explicacoesAlocacao.sugestao}
                  />
                </h2>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {aulas.naSala} aulas na sala de referência; {aulas.foraDaSala}{" "}
                  ficam em laboratório ou fora da sala.
                </p>
              </div>

              <div className="flex flex-col gap-3 border-b px-5 py-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <FilterSelect
                    rotulo="Bloco"
                    legenda="Todos os blocos"
                    valor={filtro.bloco || TODAS}
                    opcoes={Object.keys(blocos)}
                    rotuloDe={(v) => blocos[v]}
                    onChange={(v) =>
                      setFiltro((f) => ({ ...f, bloco: v === TODAS ? "" : v }))
                    }
                  />
                  <label className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
                    Cadeiras mínimas
                    <Input
                      type="number"
                      min={0}
                      value={filtro.cadeiras ?? ""}
                      placeholder={turma.alunos ? String(turma.alunos) : ""}
                      aria-label="Cadeiras mínimas"
                      onChange={(e) =>
                        setFiltro((f) => ({
                          ...f,
                          cadeiras:
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                        }))
                      }
                      className="h-9 w-[90px] bg-background px-2.5"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {itensVistoria.map((item) => (
                      <label
                        key={item}
                        className="flex items-center gap-1.5 text-[13px]"
                      >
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
                  {temFiltro ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setFiltro(filtroSalasPadrao)}
                    >
                      Limpar filtros
                    </Button>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <Tabs
                    value={todas ? "todas" : "sugestoes"}
                    onValueChange={(v) => setTodas(v === "todas")}
                  >
                    <TabsList>
                      <TabsTrigger value="sugestoes">
                        Sugestões <b className="ml-1">{sugestoes.length}</b>
                      </TabsTrigger>
                      <TabsTrigger value="todas">
                        Todas as salas <b className="ml-1">{candidatas.length}</b>
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <span className="text-[13px] text-muted-foreground">
                    {todas
                      ? `${outras} ${outras === 1 ? "sala fora das sugestões aparece" : "salas fora das sugestões aparecem"} no fim, com o motivo`
                      : `${foraCount} ${foraCount === 1 ? "sala fica" : "salas ficam"} fora das sugestões`}
                  </span>
                </div>
              </div>

              <div className="p-5">
                {lista.length === 0 ? (
                  <div className="grid justify-items-center gap-1.5 py-9 text-center text-muted-foreground">
                    <b className="text-[15px] text-foreground">
                      Nenhuma sala com esses filtros
                    </b>
                    <span className="text-sm">
                      {outras > 0 && !todas
                        ? "Veja “Todas as salas” para incluir as que estão fora das sugestões."
                        : "Tire algum filtro."}
                    </span>
                  </div>
                ) : (
                  <ul className="grid gap-2.5">
                    {lista.map((c, i) => (
                      <RoomCard
                        key={c.sala.codigo}
                        posicao={c.fora.length === 0 ? i + 1 : null}
                        candidata={c}
                        turma={turma}
                        onEscolher={() => escolher(c.sala.codigo)}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </SectionCard>
          </div>

          {/* Por que estas salas, nesta ordem. */}
          <aside>
            <SectionCard>
              <div className="border-b px-5 py-4">
                <h2 className="text-[17px] font-semibold">
                  Como as sugestões são ordenadas
                </h2>
              </div>
              <div className="flex flex-col gap-2 p-5 text-[13.5px]">
                <span>
                  1. Livre em todas as faixas de horário da turma
                </span>
                <span>
                  2. No bloco de referência do curso
                  {blocoCurso ? ` (${blocoCurso})` : ""}
                </span>
                <span>
                  3. Com cadeiras para{" "}
                  {turma.alunos === undefined
                    ? "a quantidade de alunos considerada"
                    : `${turma.alunos} alunos`}
                </span>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Ficam fora das sugestões as salas indisponíveis, com uso fixo{" "}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline decoration-dotted underline-offset-2">
                        no turno
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-80">
                      {explicacoesAlocacao.usoFixo}
                    </TooltipContent>
                  </Tooltip>
                  , destinadas a outro curso{" "}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline decoration-dotted underline-offset-2">
                        naquele turno
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-80">
                      {explicacoesAlocacao.destinacao}
                    </TooltipContent>
                  </Tooltip>
                  , ou sem faixa de horário livre. Em “Todas as salas” elas
                  aparecem no fim, com o motivo, e ainda podem ser escolhidas.
                </p>
              </div>
            </SectionCard>
          </aside>
        </div>

        {/*
          Passo 3: nada muda antes de a pessoa ver de onde sai, para onde vai,
          desde quando, e o que a mudança alcança.
        */}
        <Dialog
          open={escolhida !== null}
          onOpenChange={(aberto) => !aberto && setEscolhida(null)}
        >
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {turma.sala
                  ? `Trocar a sala da ${turma.codigo}`
                  : `Alocar a ${turma.codigo} na ${escolhida}`}
              </DialogTitle>
              <DialogDescription>
                {turma.sala
                  ? "Troca de sala a partir de uma data · antes dela, vale a sala anterior."
                  : "Passo 3 de 3 · confira antes de salvar."}
              </DialogDescription>
            </DialogHeader>

            {turma.sala ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <span className="text-[12.5px] font-bold text-muted-foreground">
                    Sala atual
                  </span>
                  <b className="font-mono">{turma.sala}</b>
                </div>
                <div className="grid gap-1.5">
                  <span className="text-[12.5px] font-bold text-muted-foreground">
                    Nova sala
                  </span>
                  <b className="font-mono">
                    {escolhida} ·{" "}
                    {escolhidaSala?.cadeiras === null ||
                    escolhidaSala?.cadeiras === undefined
                      ? "capacidade desconhecida"
                      : `${escolhidaSala.cadeiras} cadeiras`}
                  </b>
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label
                    htmlFor="a-partir-de"
                    className="text-[12.5px] font-bold text-muted-foreground"
                  >
                    A partir de
                  </Label>
                  <Input
                    id="a-partir-de"
                    type="date"
                    value={aPartirDe}
                    min={dataMinima}
                    max={dataMaxima}
                    onChange={(e) => setAPartirDe(e.target.value)}
                    className="bg-background"
                  />
                  <span className="text-xs text-muted-foreground">
                    Até a véspera, a turma continua na {turma.sala}.
                  </span>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Sala de referência</dt>
                <dd className="font-mono font-semibold">{escolhida}</dd>
                <dt className="text-muted-foreground">Capacidade</dt>
                <dd className="font-semibold">
                  {escolhidaSala?.cadeiras == null
                    ? "desconhecida"
                    : `${escolhidaSala.cadeiras} cadeiras`}
                </dd>
                <dt className="text-muted-foreground">
                  Quantidade de alunos considerada
                </dt>
                <dd className="font-semibold">{turma.alunos ?? "desconhecida"}</dd>
                <dt className="text-muted-foreground">Vale para</dt>
                <dd className="font-semibold">{valePara(turma)}</dd>
              </dl>
            )}

            <div className="grid gap-2.5">
              {turma.nivel === "Técnico" ? (
                <Notice tom="info">
                  Turma do técnico: a nova sala vale também em 2026.2, o outro
                  semestre do ano letivo.
                </Notice>
              ) : null}

              {acima ? (
                <>
                  <Notice tom="critico" titulo="Acima da capacidade">
                    {turma.alunos} alunos considerados para{" "}
                    {escolhidaSala?.cadeiras} cadeiras. A turma vira pendência.
                  </Notice>
                  <label className="flex items-start gap-2.5 text-sm">
                    <Checkbox
                      checked={assumeAcima}
                      onCheckedChange={(marcado) =>
                        setAssumeAcima(marcado === true)
                      }
                    />
                    <span>
                      Confirmo a{" "}
                      {turma.sala ? "troca" : "alocação"} mesmo acima da
                      capacidade.
                    </span>
                  </label>
                </>
              ) : null}

              {escolhidaSala?.indisponivel ? (
                <Notice tom="atencao" titulo="Sala indisponível no período">
                  De {escolhidaSala.indisponivel.de} a{" "}
                  {escolhidaSala.indisponivel.ate}:{" "}
                  {escolhidaSala.indisponivel.motivo}.
                </Notice>
              ) : null}

              <b className="text-[13.5px]">Usos afetados</b>
              <Notice tom="ok" titulo="Nenhum uso afetado">
                {explicacoesAlocacao.nenhumUso}
              </Notice>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setEscolhida(null)}>
                Voltar
              </Button>
              <Button
                onClick={salvar}
                // Acima da capacidade só grava com a confirmação lida.
                disabled={acima && !assumeAcima}
              >
                {turma.sala ? "Confirmar troca" : "Salvar alocação"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}

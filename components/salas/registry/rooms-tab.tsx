"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
  Upload,
} from "lucide-react";

import { ColumnsMenu } from "@/components/salas/columns-menu";
import { EmptyState } from "@/components/salas/empty-state";
import { EntityDialog } from "@/components/salas/entity-dialog";
import { FilterSelect } from "@/components/salas/filter-select";
import { Notice } from "@/components/salas/notice";
import { Pagination } from "@/components/salas/pagination";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { defeitosDaSala } from "../allocation/logic";
import type { Sala, TipoSala } from "../allocation/rooms-data";
import { useTurmas } from "../classes/store";
import {
  PRIMEIRO_DIA_LETIVO,
  ULTIMO_DIA_LETIVO,
} from "../calendar/calendar-data";
import { rotuloData, rotuloDataCurta } from "../calendar/calendar-logic";
import { TODAS } from "../filter-neutral";
import { faixaPaginacao, paginaDe } from "../pagination-logic";
import type { Turma } from "../classes/classes-data";
import { cn } from "cn";

import {
  filtrarSalas,
  situacaoVisivel,
  turmasDaSala,
  usosAtingidos,
} from "./registry-logic";
import { explicacoesCadastro } from "./registry-data";
import {
  alterarSala,
  alternarSituacaoSala,
  criarSala,
  encerrarIndisponibilidade,
  historicoDe,
  registrarIndisponibilidade,
  useBlocos,
  useSalas,
} from "./registry-store";

const tamanhosPagina = [10, 25, 50];
const SITUACOES = ["Ativa", "Indisponível", "Desativada"];
const ANDARES = [
  { valor: "T", rotulo: "Térreo" },
  { valor: "1", rotulo: "1º andar" },
  { valor: "2", rotulo: "2º andar" },
];

type Coluna =
  "codigo" | "bloco" | "andar" | "tipo" | "cadeiras" | "vistoria" | "situacao";
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" };

/** Coluna que a pessoa pode ligar e desligar; código e ações ficam sempre. */
const COLUNAS_OPCIONAIS: { coluna: Coluna; rotulo: string }[] = [
  { coluna: "bloco", rotulo: "Bloco" },
  { coluna: "andar", rotulo: "Andar" },
  { coluna: "tipo", rotulo: "Tipo" },
  { coluna: "cadeiras", rotulo: "Cadeiras" },
  { coluna: "vistoria", rotulo: "Vistoria" },
  { coluna: "situacao", rotulo: "Situação" },
];

function andarNumero(andar: string): number {
  return andar === "Térreo" ? 0 : Number.parseInt(andar, 10) || 0;
}

function proximaOrdem(atual: Ordem | null, coluna: Coluna): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" };
  if (atual.direcao === "asc") return { coluna, direcao: "desc" };
  return null;
}

const comparador = new Intl.Collator("pt-BR");

/**
 * Salas cadastradas: o que a alocação usa para escolher sala, com o que a vistoria
 * mediu e a janela em que a sala está em obra. Clicar na linha abre a sala — é de
 * lá que se altera tipo, situação e indisponibilidade.
 */
export function RoomsTab({ onImportar }: { onImportar: () => void }) {
  const salas = useSalas();
  const blocos = useBlocos();
  const turmas = useTurmas();

  const [termo, setTermo] = useState("");
  const [bloco, setBloco] = useState<string>(TODAS);
  const [tipo, setTipo] = useState<string>(TODAS);
  const [situacao, setSituacao] = useState<string>(TODAS);
  const [ordem, setOrdem] = useState<Ordem | null>({
    coluna: "codigo",
    direcao: "asc",
  });
  const [ocultas, setOcultas] = useState<Record<string, boolean>>({
    vistoria: true,
  });
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);
  const [nova, setNova] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);

  const filtro = {
    termo,
    bloco: bloco === TODAS ? "" : bloco,
    tipo: tipo === TODAS ? "" : tipo,
    situacao: situacao === TODAS ? "" : situacao,
  };
  const filtradas = filtrarSalas(salas, filtro);

  const emOrdem = useMemo(() => {
    if (!ordem) return filtradas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      if (ordem.coluna === "cadeiras")
        return ((a.cadeiras ?? -1) - (b.cadeiras ?? -1)) * sinal;
      if (ordem.coluna === "bloco")
        return (
          comparador.compare(
            blocos[a.bloco] ?? a.bloco,
            blocos[b.bloco] ?? b.bloco,
          ) * sinal
        );
      if (ordem.coluna === "andar")
        return (andarNumero(a.andar) - andarNumero(b.andar)) * sinal;
      if (ordem.coluna === "tipo")
        return comparador.compare(a.tipo, b.tipo) * sinal;
      if (ordem.coluna === "vistoria")
        return comparador.compare(a.vistoria ?? "", b.vistoria ?? "") * sinal;
      if (ordem.coluna === "situacao")
        return (
          comparador.compare(situacaoVisivel(a), situacaoVisivel(b)) * sinal
        );
      return comparador.compare(a.codigo, b.codigo) * sinal;
    });
  }, [filtradas, ordem, blocos]);

  const paginaResultado = paginaDe(emOrdem, pagina, porPagina);
  const haFiltro =
    termo || bloco !== TODAS || tipo !== TODAS || situacao !== TODAS;

  const cabecalho = (coluna: Coluna, rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={
        ordem?.coluna === coluna
          ? ordem.direcao === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
      >
        {rotulo}
        <span
          className={cn(
            "inline-flex opacity-50",
            ordem?.coluna === coluna && "opacity-100",
          )}
        >
          {ordem?.coluna !== coluna ? (
            <ArrowUpDown className="size-3.5" aria-hidden />
          ) : ordem.direcao === "desc" ? (
            <ArrowDown className="size-3.5" aria-hidden />
          ) : (
            <ArrowUp className="size-3.5" aria-hidden />
          )}
        </span>
      </button>
    </TableHead>
  );

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Salas"
          descricao="O código não muda: ele identifica a sala no mapa, nas grades e nas planilhas."
          info={{
            assunto: "salas cadastradas",
            texto: explicacoesCadastro.salas,
          }}
          acao={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onImportar}
              >
                <Upload />
                Importar blocos e salas
              </Button>
              <Button type="button" size="sm" onClick={() => setNova(true)}>
                <Plus />
                Nova sala
              </Button>
            </div>
          }
        />

        <div className="flex flex-wrap items-center gap-2.5 px-6 pt-5 pb-3.5">
          <div className="relative min-w-[220px] flex-1 max-w-[340px]">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar pelo código"
              aria-label="Buscar sala pelo código"
              className="h-9 bg-card pr-2.5 pl-8"
            />
          </div>
          <FilterSelect
            rotulo="Filtrar por bloco"
            legenda="Todos os blocos"
            valor={bloco}
            opcoes={Object.keys(blocos)}
            rotuloDe={(sigla) => blocos[sigla] ?? sigla}
            onChange={setBloco}
          />
          <FilterSelect
            rotulo="Filtrar por tipo"
            legenda="Todos os tipos"
            valor={tipo}
            opcoes={["Sala convencional", "Laboratório"]}
            onChange={setTipo}
          />
          <FilterSelect
            rotulo="Filtrar por situação"
            legenda="Todas as situações"
            valor={situacao}
            opcoes={SITUACOES}
            onChange={setSituacao}
          />
          {haFiltro ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setTermo("");
                setBloco(TODAS);
                setTipo(TODAS);
                setSituacao(TODAS);
              }}
            >
              Limpar filtros
            </Button>
          ) : null}
          <span className="text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">
            {filtradas.length} {filtradas.length === 1 ? "sala" : "salas"}
          </span>
        </div>

        {paginaResultado.itens.length === 0 ? (
          <EmptyState
            titulo="Nenhuma sala encontrada"
            texto="Mude a busca ou os filtros."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {cabecalho("codigo", "Código", "w-[14%]")}
                {!ocultas.bloco && cabecalho("bloco", "Bloco", "w-[18%]")}
                {!ocultas.andar && cabecalho("andar", "Andar", "w-[10%]")}
                {!ocultas.tipo && cabecalho("tipo", "Tipo", "w-[16%]")}
                {!ocultas.cadeiras &&
                  cabecalho("cadeiras", "Cadeiras", "w-[9%]")}
                {!ocultas.vistoria &&
                  cabecalho("vistoria", "Vistoria", "w-[14%]")}
                {!ocultas.situacao && cabecalho("situacao", "Situação")}
                <TableHead className="w-[110px]">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginaResultado.itens.map((sala) => (
                <TableRow
                  key={sala.codigo}
                  tabIndex={0}
                  onClick={() => setAberta(sala.codigo)}
                  onKeyDown={(e) => e.key === "Enter" && setAberta(sala.codigo)}
                  className="cursor-pointer"
                >
                  <TableCell className="font-mono font-semibold">
                    {sala.codigo}
                  </TableCell>
                  {!ocultas.bloco && (
                    <TableCell>{blocos[sala.bloco] ?? sala.bloco}</TableCell>
                  )}
                  {!ocultas.andar && <TableCell>{sala.andar}</TableCell>}
                  {!ocultas.tipo && (
                    <TableCell>
                      {sala.tipo}
                      {sala.lab ? (
                        <span className="block font-mono text-[11.5px] text-muted-foreground">
                          {sala.lab}
                        </span>
                      ) : null}
                    </TableCell>
                  )}
                  {!ocultas.cadeiras && (
                    <TableCell className="text-right tabular-nums">
                      {sala.cadeiras ?? (
                        <span className="text-muted-foreground">?</span>
                      )}
                    </TableCell>
                  )}
                  {!ocultas.vistoria && (
                    <TableCell className="text-[13px]">
                      {sala.vistoria ?? (
                        <span className="text-muted-foreground">pendente</span>
                      )}
                    </TableCell>
                  )}
                  {!ocultas.situacao && (
                    <TableCell>
                      <ChipSituacao sala={sala} />
                    </TableCell>
                  )}
                  <TableCell>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAberta(sala.codigo);
                      }}
                    >
                      Ver sala
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <Pagination
          porPagina={porPagina}
          opcoes={tamanhosPagina}
          onPorPagina={(n) => {
            setPorPagina(n);
            setPagina(1);
          }}
          onPagina={setPagina}
          paginaAtual={paginaResultado.paginaAtual}
          totalPaginas={paginaResultado.totalPaginas}
          faixa={faixaPaginacao(paginaResultado)}
        >
          <ColumnsMenu
            colunas={COLUNAS_OPCIONAIS}
            ocultas={ocultas}
            onMudar={setOcultas}
          />
        </Pagination>
      </SectionCard>

      {nova ? (
        <NewRoomDialog blocos={blocos} onFechar={() => setNova(false)} />
      ) : null}
      {aberta ? (
        <RoomDetailDialog
          sala={salas.find((s) => s.codigo === aberta)!}
          turmas={turmas}
          blocoNome={blocos[aberta.split("-")[0]] ?? aberta.split("-")[0]}
          onFechar={() => setAberta(null)}
        />
      ) : null}
    </>
  );
}

function ChipSituacao({ sala }: { sala: Sala }) {
  const situacao = situacaoVisivel(sala);
  if (situacao === "Ativa") return <StatusChip tom="ok">Ativa</StatusChip>;
  if (situacao === "Indisponível")
    return (
      <StatusChip tom="atencao">
        Indisponível até{" "}
        {sala.indisponivel && rotuloDataCurta(sala.indisponivel.ate)}
      </StatusChip>
    );
  return <StatusChip>Desativada</StatusChip>;
}

/** Nova sala: o código é montado na tela, e a recusa aparece antes de gravar. */
function NewRoomDialog({
  blocos,
  onFechar,
}: {
  blocos: Record<string, string>;
  onFechar: () => void;
}) {
  const siglas = Object.keys(blocos);
  return (
    <EntityDialog
      titulo="Nova sala"
      descricao="O código segue o padrão BLOCO-ANDAR-NÚMERO e não muda depois."
      botao="Cadastrar sala"
      campos={[
        {
          id: "bloco",
          rotulo: "Bloco",
          tipo: "select",
          valor: siglas[0],
          opcoes: siglas.map((s) => ({ valor: s, rotulo: blocos[s] })),
        },
        {
          id: "andar",
          rotulo: "Andar",
          tipo: "select",
          valor: "T",
          opcoes: ANDARES,
        },
        { id: "numero", rotulo: "Número", dica: "Ex.: 07" },
        {
          id: "tipo",
          rotulo: "Tipo",
          tipo: "select",
          valor: "Sala convencional",
          opcoes: [
            { valor: "Sala convencional", rotulo: "Sala convencional" },
            { valor: "Laboratório", rotulo: "Laboratório" },
          ],
        },
      ]}
      onSalvar={(v) => {
        const resultado = criarSala({
          bloco: v.bloco,
          andar: v.andar,
          numero: v.numero,
          tipo: v.tipo as TipoSala,
        });
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    >
      <Notice tom="info" titulo="Capacidade">
        {explicacoesCadastro.salaNova}
      </Notice>
    </EntityDialog>
  );
}

/**
 * A sala em uma caixa: o que ela é, o que a vistoria mediu, quem a usa como
 * referência e o que se escreve sobre ela. Desativar e mudar tipo são recusados
 * enquanto houver turma usando a sala — o cadastro não desfaz alocação de ninguém.
 */
function RoomDetailDialog({
  sala,
  turmas,
  blocoNome,
  onFechar,
}: {
  sala: Sala;
  turmas: Turma[];
  blocoNome: string;
  onFechar: () => void;
}) {
  const [modo, setModo] = useState<
    "ver" | "alterar" | "indisponibilidade" | "historico"
  >("ver");
  const [erro, setErro] = useState<string | null>(null);
  const donos = turmasDaSala(sala.codigo, turmas);
  const defeitos = defeitosDaSala(sala);
  const historico = historicoDe(`sala:${sala.codigo}`);

  if (modo === "alterar") {
    return (
      <EntityDialog
        titulo={`Alterar a ${sala.codigo}`}
        descricao="O código não muda: ele identifica a sala no mapa, nas grades e nas planilhas."
        campos={[
          {
            id: "tipo",
            rotulo: "Tipo",
            tipo: "select",
            valor: sala.tipo,
            bloqueado: donos.length > 0,
            opcoes: [
              { valor: "Sala convencional", rotulo: "Sala convencional" },
              { valor: "Laboratório", rotulo: "Laboratório" },
            ],
            ajuda: donos.length
              ? `A sala é de referência da ${donos.map((t) => t.codigo).join(", ")}: troque a sala dessas turmas antes de mudar o tipo.`
              : undefined,
          },
          {
            id: "lab",
            rotulo: "Nome no horário oficial",
            opcional: true,
            valor: sala.lab ?? "",
            dica: "Ex.: LAB. 1-02 (40)",
            ajuda:
              "Só para laboratórios: o nome que aparece no horário publicado.",
          },
        ]}
        onSalvar={(v) => {
          const resultado = alterarSala(
            sala.codigo,
            { tipo: v.tipo as TipoSala, lab: v.lab },
            turmas,
          );
          return resultado.ok ? null : resultado.motivo;
        }}
        onFechar={() => setModo("ver")}
      />
    );
  }

  if (modo === "indisponibilidade") {
    return (
      <IndisponibilidadeDialog sala={sala} onFechar={() => setModo("ver")} />
    );
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Sala {sala.codigo}</DialogTitle>
          <DialogDescription>
            {blocoNome} · {sala.andar} · {sala.tipo}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <dl className="grid gap-1.5 text-sm">
            <Dado
              rotulo="Capacidade"
              valor={
                sala.cadeiras == null
                  ? "desconhecida — falta a vistoria"
                  : `${sala.cadeiras} cadeiras`
              }
            />
            <Dado rotulo="Situação" valor={<ChipSituacao sala={sala} />} />
            <Dado
              rotulo="Vistoria"
              valor={sala.vistoria ? `feita em ${sala.vistoria}` : "pendente"}
            />
            <Dado
              rotulo="Itens com defeito"
              valor={defeitos.length ? defeitos.join(", ") : "nenhum"}
            />
          </dl>
          <dl className="grid gap-1.5 text-sm">
            <Dado
              rotulo="Itens registrados"
              valor={
                Object.keys(sala.itens).length
                  ? Object.entries(sala.itens)
                      .map(([nome, funciona]) =>
                        funciona ? nome : `${nome} (com defeito)`,
                      )
                      .join(", ")
                  : "nenhum"
              }
            />
            <Dado
              rotulo="Sala de referência de"
              valor={
                donos.length
                  ? donos.map((t) => `${t.codigo} (${t.turno})`).join(", ")
                  : "nenhuma turma"
              }
            />
            {sala.lab ? (
              <Dado rotulo="Nome no horário oficial" valor={sala.lab} />
            ) : null}
          </dl>
        </div>

        {sala.indisponivel ? (
          <Notice
            tom="atencao"
            titulo={`Indisponível de ${rotuloData(sala.indisponivel.de)} a ${rotuloData(sala.indisponivel.ate)}`}
          >
            {sala.indisponivel.motivo}
          </Notice>
        ) : null}

        {erro ? (
          <Notice tom="critico" titulo="A ação não foi feita.">
            {erro}
          </Notice>
        ) : null}

        {historico.length ? (
          <details className="rounded-xl border border-border px-4 py-3 text-[13px]">
            <summary className="cursor-pointer font-semibold">
              Histórico ({historico.length})
            </summary>
            <ul className="mt-2 grid gap-1 text-secondary-foreground">
              {historico.map((entrada, i) => (
                <li key={`${entrada.em}-${i}`}>
                  <b>{entrada.acao}</b>
                  {entrada.detalhe ? ` — ${entrada.detalhe}` : ""}
                  <span className="ml-1 text-muted-foreground">
                    · {entrada.em}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <DialogFooter className="flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setModo("alterar")}
          >
            Alterar
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (sala.indisponivel) {
                const r = encerrarIndisponibilidade(sala.codigo);
                setErro(r.ok ? null : r.motivo);
                if (r.ok) onFechar();
                return;
              }
              setModo("indisponibilidade");
            }}
          >
            {sala.indisponivel
              ? "Encerrar indisponibilidade"
              : "Registrar indisponibilidade"}
          </Button>
          <Button
            type="button"
            variant={sala.situacao === "Ativa" ? "destructive" : "outline"}
            onClick={() => {
              const r = alternarSituacaoSala(sala.codigo, turmas);
              if (!r.ok) {
                setErro(r.motivo);
                return;
              }
              onFechar();
            }}
          >
            {sala.situacao === "Ativa" ? "Desativar" : "Reativar"}
          </Button>
          <Button type="button" variant="ghost" onClick={onFechar}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11.5px] tracking-wide text-muted-foreground uppercase">
        {rotulo}
      </dt>
      <dd className="text-[14px]">{valor}</dd>
    </div>
  );
}

/**
 * Registrar a obra antes de ela começar: a tela mostra o que a janela atinge —
 * aulas que viram pendência e reservas que precisam trocar de sala — enquanto a
 * pessoa ainda escolhe as datas.
 */
function IndisponibilidadeDialog({
  sala,
  onFechar,
}: {
  sala: Sala;
  onFechar: () => void;
}) {
  const turmas = useTurmas();
  const [de, setDe] = useState("2026-05-04");
  const [ate, setAte] = useState("2026-05-15");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const validas = de && ate && ate >= de;
  const atingidos = validas
    ? usosAtingidos(sala.codigo, de, ate, turmas)
    : { aulas: [], reservas: [] };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Indisponibilidade da {sala.codigo}</DialogTitle>
          <DialogDescription>
            Obra, manutenção ou outro motivo. Nos dias da janela a sala sai das
            buscas e não aceita reserva.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="ind-de">De</Label>
            <Input
              id="ind-de"
              type="date"
              min={PRIMEIRO_DIA_LETIVO}
              max={ULTIMO_DIA_LETIVO}
              value={de}
              onChange={(e) => setDe(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ind-ate">Até</Label>
            <Input
              id="ind-ate"
              type="date"
              min={PRIMEIRO_DIA_LETIVO}
              max={ULTIMO_DIA_LETIVO}
              value={ate}
              onChange={(e) => setAte(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ind-motivo">Motivo</Label>
            <Input
              id="ind-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: troca do piso"
            />
          </div>
        </div>

        {!validas ? (
          <Notice tom="critico" titulo="Datas invertidas">
            A data final vem antes da inicial.
          </Notice>
        ) : atingidos.aulas.length || atingidos.reservas.length ? (
          <>
            <Notice
              tom="atencao"
              titulo={`Usos atingidos de ${rotuloData(de)} a ${rotuloData(ate)}`}
            >
              As aulas viram pendência até receberem outra sala; as reservas
              precisam trocar de sala ou ser canceladas.
            </Notice>
            <ul className="grid gap-1 rounded-xl border border-border px-4 py-3 text-[13px]">
              {atingidos.aulas.map((u) => (
                <li key={u.rotulo} className="flex justify-between gap-3">
                  <span>{u.rotulo}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {u.faixas} {u.faixas === 1 ? "faixa" : "faixas"}
                  </span>
                </li>
              ))}
              {atingidos.reservas.map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span>
                    Reserva: {r.finalidade} · {r.responsavel}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {rotuloData(r.data)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Notice tom="ok" titulo="Nada atingido">
            A sala não tem aulas nem reservas nesse intervalo.
          </Notice>
        )}

        {erro ? (
          <Notice tom="critico" titulo="A ação não foi feita.">
            {erro}
          </Notice>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => {
              const r = registrarIndisponibilidade(sala.codigo, {
                de,
                ate,
                motivo,
              });
              if (!r.ok) {
                setErro(r.motivo);
                return;
              }
              onFechar();
            }}
          >
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

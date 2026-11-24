"use client";

import { useEffect, useMemo, useState } from "react";
import type { cadastros } from "@aloca/contracts";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
  Upload,
} from "lucide-react";

import { ColumnsMenu } from "@/components/shared/columns-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { EntityDialog } from "@/components/shared/entity-dialog";
import { FilterSelect } from "@/components/shared/filter-select";
import { Notice } from "@/components/shared/notice";
import { Pagination } from "@/components/shared/pagination";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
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
import type { Sala } from "../allocation/rooms-data";
import { rotuloData, rotuloDataCurta } from "../calendar/calendar-logic";
import { TODAS } from "../shared/filter-neutral";
import { faixaPaginacao, paginaDe } from "../shared/pagination-logic";
import { cn } from "cn";

import {
  filtrarSalas,
  situacaoVisivel,
} from "./registry-logic";
import type { AcoesDeSalas } from "./acoes-de-salas";
import { blocosDaTela, salaDaTela } from "./room-adapter";
import { explicacoesCadastro } from "./registry-data";
import { historicoDe } from "./registry-store";
import { RoomInspections } from "./room-inspections";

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

/** A ação que não responde (servidor fora, sessão perdida) vira a falha na tela, sem prender o botão. */
async function semTravar<R>(fazer: () => Promise<R>): Promise<R | { ok: false; motivo: string }> {
  try {
    return await fazer();
  } catch (erro) {
    console.error(erro);
    return { ok: false, motivo: "Falha ao gravar no banco." };
  }
}

/** O semestre de trabalho do banco e o dia de hoje: a janela da indisponibilidade fica dentro dele. */
export type PeriodoDaIndisponibilidade = { inicio: string; fim: string; hoje: string };

export function RoomsTab({
  salas: salasDoBanco,
  blocos: blocosDoBanco,
  acoes,
  periodo,
}: {
  salas: cadastros.SalaDaLista[];
  blocos: cadastros.BlocoDaLista[];
  acoes: AcoesDeSalas;
  /** Nulo quando o semestre de trabalho não pôde ser lido: a janela fica sem limite. */
  periodo: PeriodoDaIndisponibilidade | null;
}) {
  const salas = useMemo(() => salasDoBanco.map(salaDaTela), [salasDoBanco]);
  const blocos = useMemo(() => blocosDaTela(blocosDoBanco), [blocosDoBanco]);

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
              <span className="text-[12.5px] text-muted-foreground">
                A importação volta quando gravar no banco.
              </span>
              <Button type="button" variant="outline" size="sm" disabled>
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

        {salas.length === 0 ? (
          <EmptyState
            titulo="Nenhuma sala cadastrada"
            texto="Cadastre a primeira sala em Nova sala, ou carregue as salas do campus com pnpm db:semente:salas."
          />
        ) : paginaResultado.itens.length === 0 ? (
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
        <NewRoomDialog blocos={blocosDoBanco} acoes={acoes} onFechar={() => setNova(false)} />
      ) : null}
      {aberta ? (
        <RoomDetailDialog
          sala={salas.find((s) => s.codigo === aberta)!}
          acoes={acoes}
          indisponibilidadeId={
            salasDoBanco.find((s) => s.codigo === aberta)?.indisponibilidade?.id ?? null
          }
          blocoNome={blocos[aberta.split("-")[0]] ?? aberta.split("-")[0]}
          periodo={periodo}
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

function NewRoomDialog({
  blocos,
  acoes,
  onFechar,
}: {
  blocos: cadastros.BlocoDaLista[];
  acoes: AcoesDeSalas;
  onFechar: () => void;
}) {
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
          valor: blocos[0]?.sigla,
          opcoes: blocos.map((b) => ({ valor: b.sigla, rotulo: b.nome })),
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
      onSalvar={async (v) => {
        const alvo = blocos.find((b) => b.sigla === v.bloco);
        if (!alvo) return "Escolha o bloco.";
        const resultado = await acoes.incluirSala({
          blocoId: alvo.id,
          andar: v.andar === "T" ? 0 : Number.parseInt(v.andar, 10),
          numero: v.numero,
          tipo: v.tipo === "Laboratório" ? "laboratorio" : "convencional",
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

function RoomDetailDialog({
  sala,
  acoes,
  indisponibilidadeId,
  blocoNome,
  periodo,
  onFechar,
}: {
  periodo: PeriodoDaIndisponibilidade | null;
  sala: Sala & { id: number };
  acoes: AcoesDeSalas;
  /** O id da indisponibilidade de hoje ou da próxima, no banco. */
  indisponibilidadeId: number | null;
  blocoNome: string;
  onFechar: () => void;
}) {
  const [modo, setModo] = useState<
    "ver" | "alterar" | "indisponibilidade" | "historico"
  >("ver");
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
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
            opcoes: [
              { valor: "Sala convencional", rotulo: "Sala convencional" },
              { valor: "Laboratório", rotulo: "Laboratório" },
            ],
            ajuda:
              "Uma sala que é referência de turma não muda de tipo: o serviço recusa e diz qual turma.",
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
        onSalvar={async (v) => {
          const resultado = await acoes.alterarSala({
            id: sala.id,
            tipo: v.tipo === "Laboratório" ? "laboratorio" : "convencional",
            nomeNoHorario: v.lab,
          });
          return resultado.ok ? null : resultado.motivo;
        }}
        onFechar={() => setModo("ver")}
      />
    );
  }

  if (modo === "indisponibilidade") {
    return (
      <IndisponibilidadeDialog sala={sala} acoes={acoes} periodo={periodo} onFechar={() => setModo("ver")} />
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
                  : "a lista completa fica na vistoria"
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

        <RoomInspections salaId={sala.id} acoes={acoes} />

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
            disabled={gravando}
            onClick={async () => {
              if (sala.indisponivel && indisponibilidadeId !== null) {
                setGravando(true);
                const r = await semTravar(() => acoes.encerrarIndisponibilidade(indisponibilidadeId));
                setGravando(false);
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
            disabled={gravando}
            onClick={async () => {
              setGravando(true);
              const r = await semTravar(() =>
                sala.situacao === "Ativa" ? acoes.desativarSala(sala.id) : acoes.reativarSala(sala.id),
              );
              setGravando(false);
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

/** O primeiro dia que a janela pode pegar: hoje, mas nunca antes do início do semestre. */
function primeiroDia(periodo: PeriodoDaIndisponibilidade | null): string {
  if (!periodo) return "";
  return periodo.hoje < periodo.inicio ? periodo.inicio : periodo.hoje;
}

function IndisponibilidadeDialog({
  sala,
  acoes,
  periodo,
  onFechar,
}: {
  sala: Sala & { id: number };
  acoes: AcoesDeSalas;
  periodo: PeriodoDaIndisponibilidade | null;
  onFechar: () => void;
}) {
  const [de, setDe] = useState(() => primeiroDia(periodo));
  const [ate, setAte] = useState(() => primeiroDia(periodo));
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const [gravando, setGravando] = useState(false);
  // A resposta guarda a janela que consultou; outra janela volta a "carregando".
  const [resposta, setResposta] = useState<{
    janela: string;
    resultado:
      | { estado: "erro"; motivo: string }
      | { estado: "pronta"; usos: cadastros.UsoAtingido[] };
  } | null>(null);
  const janela = `${de}|${ate}`;
  const previa =
    resposta?.janela === janela
      ? resposta.resultado
      : ({ estado: "carregando" } as const);

  const validas = Boolean(de && ate && ate >= de);

  // O que a janela atingiria vem do serviço, sem gravar nada.
  useEffect(() => {
    if (!validas) return;
    let atual = true;
    acoes
      .previaDaIndisponibilidade({ salaId: sala.id, de, ate })
      .then((r) => {
        if (!atual) return;
        setResposta({
          janela: `${de}|${ate}`,
          resultado: r.ok
            ? { estado: "pronta", usos: r.dados.itens }
            : { estado: "erro", motivo: r.motivo },
        });
      })
      .catch(() => {
        if (atual)
          setResposta({
            janela: `${de}|${ate}`,
            resultado: { estado: "erro", motivo: "Não foi possível consultar os usos agora." },
          });
      });
    return () => {
      atual = false;
    };
  }, [acoes, sala.id, de, ate, validas]);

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
              min={periodo?.inicio}
              max={periodo?.fim}
              value={de}
              onChange={(e) => setDe(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ind-ate">Até</Label>
            <Input
              id="ind-ate"
              type="date"
              min={periodo?.inicio}
              max={periodo?.fim}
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
        ) : previa.estado === "carregando" ? (
          <p className="text-[13px] text-muted-foreground">Consultando o que a janela atinge…</p>
        ) : previa.estado === "erro" ? (
          <Notice tom="critico" titulo="Não deu para consultar os usos atingidos.">
            {previa.motivo}
          </Notice>
        ) : previa.usos.length ? (
          <>
            <Notice
              tom="atencao"
              titulo={`Usos atingidos de ${rotuloData(de)} a ${rotuloData(ate)}`}
            >
              As aulas viram pendência até receberem outra sala; as reservas
              precisam trocar de sala ou ser canceladas.
            </Notice>
            <ul className="grid gap-1 rounded-xl border border-border px-4 py-3 text-[13px]">
              {previa.usos.map((u) => (
                <li key={`${u.tipo}:${u.referenciaId}`} className="flex justify-between gap-3">
                  <span>{u.rotulo}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {u.faixas} {u.faixas === 1 ? "faixa" : "faixas"}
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
            disabled={gravando}
            onClick={async () => {
              setGravando(true);
              const r = await semTravar(() =>
                acoes.marcarIndisponibilidade({ salaId: sala.id, de, ate, motivo }),
              );
              setGravando(false);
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

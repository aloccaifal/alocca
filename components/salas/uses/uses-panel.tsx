"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Search, Trash2, Upload } from "lucide-react";

import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { FilterSelect } from "@/components/salas/filter-select";
import { Pagination } from "@/components/salas/pagination";
import { Notice } from "@/components/salas/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

import { TODAS } from "../filter-neutral";
import { explicacoesAlocacao } from "../allocation/rooms-data";
import { useBlocos, useSalas } from "../registry/registry-store";
import { faixaPaginacao, paginaDe } from "../pagination-logic";
import {
  cursos,
  ordemTurno,
  turnos,
  type Turma,
  type Turno,
} from "../classes/classes-data";
import { useTurmas } from "../classes/store";
import {
  registrarDestinacao,
  registrarUsoFixo,
  removerDestinacao,
  removerUsoFixo,
  useAvisoUso,
  useDestinacoes,
  useUsosFixos,
} from "./uses-store";

const tamanhosPagina = [10, 25, 50];

type Coluna = "sala" | "turno" | "detalhe";
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" };

/** Clicar de novo inverte; clicar uma terceira vez volta à ordem do arquivo. */
function proximaOrdem(atual: Ordem | null, coluna: Coluna): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" };
  if (atual.direcao === "asc") return { coluna, direcao: "desc" };
  return null;
}

/** O que as duas tabelas têm em comum: sala, turno e o que foi reservado nela. */
type LinhaUso = { sala: string; turno: Turno; detalhe: string };

const emOrdemTurno = (turno: string) => ordemTurno.indexOf(turno as Turno);

/**
 * Uma das duas listas: sala, turno e o que ocupa, com busca, ordenação e
 * paginação iguais nas duas — a pessoa compara os lados sem trocar de gesto.
 */
function UseTable({
  titulo,
  descricao,
  explicacao,
  assunto,
  rotuloDetalhe,
  rotuloRemover,
  linhas,
  total,
  vazio,
  onRemover,
}: {
  titulo: string;
  descricao: string;
  explicacao: string;
  assunto: string;
  rotuloDetalhe: string;
  /** O que a linha é, no botão de remover: "uso fixo", "destinação". */
  rotuloRemover: string;
  linhas: LinhaUso[];
  /** Quantos existem antes dos filtros — a contagem do cabeçalho é "de M". */
  total: number;
  vazio: [string, string];
  onRemover: (linha: LinhaUso) => void;
}) {
  const [ordem, setOrdem] = useState<Ordem | null>({ coluna: "sala", direcao: "asc" });
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);

  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    const comparador = new Intl.Collator("pt-BR");
    return [...linhas].sort((a, b) => {
      if (ordem.coluna === "turno")
        return (emOrdemTurno(a.turno) - emOrdemTurno(b.turno)) * sinal;
      const campo = ordem.coluna === "sala" ? a.sala : a.detalhe;
      const outro = ordem.coluna === "sala" ? b.sala : b.detalhe;
      return comparador.compare(campo, outro) * sinal;
    });
  }, [linhas, ordem]);

  const paginaResultado = paginaDe(ordenadas, pagina, porPagina);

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
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
      >
        {rotulo}
        {ordem?.coluna === coluna ? (
          ordem.direcao === "asc" ? (
            <ArrowUp className="size-3.5" aria-hidden />
          ) : (
            <ArrowDown className="size-3.5" aria-hidden />
          )
        ) : null}
      </button>
    </TableHead>
  );

  return (
    <SectionCard>
      <SectionTitle
        titulo={titulo}
        descricao={descricao}
        info={{ assunto, texto: explicacao }}
        extra={
          <span className="text-[13px] text-muted-foreground">
            {linhas.length} de {total}
          </span>
        }
      />

      {paginaResultado.itens.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-[15px] font-semibold">{vazio[0]}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{vazio[1]}</p>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {cabecalho("sala", "Sala", "w-[22%]")}
              {cabecalho("turno", "Turno", "w-[16%]")}
              {cabecalho("detalhe", rotuloDetalhe)}
              <TableHead className="w-[52px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginaResultado.itens.map((linha) => (
              <TableRow key={`${linha.sala}-${linha.turno}`}>
                <TableCell className="font-mono">{linha.sala}</TableCell>
                <TableCell>{linha.turno}</TableCell>
                <TableCell>{linha.detalhe}</TableCell>
                <TableCell>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemover(linha)}
                    aria-label={`Remover ${rotuloRemover} da ${linha.sala} (${linha.turno})`}
                  >
                    <Trash2 />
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
      />
    </SectionCard>
  );
}

/**
 * Registro das duas coisas: a sala e o turno valem para o semestre inteiro. A
 * sala que é referência de uma turma nesse turno é recusada na hora — tirar a
 * sala de uma turma sem que ela tenha sido realocada não é o que esta tela faz.
 */
function NewUseDialog({
  tipo,
  turmas,
  onFechar,
}: {
  tipo: "uso" | "destinacao";
  turmas: Turma[];
  onFechar: () => void;
}) {
  const ativas = useSalas().filter((s) => s.situacao === "Ativa");
  const blocos = useBlocos();
  const [sala, setSala] = useState(ativas[0].codigo);
  const [turno, setTurno] = useState<Turno>("Manhã");
  const [atividade, setAtividade] = useState("");
  const [curso, setCurso] = useState(cursos[0]);
  const [erro, setErro] = useState<string | null>(null);

  function salvar() {
    if (tipo === "uso" && !atividade.trim()) {
      setErro("Diga que atividade dá uso à sala no turno.");
      return;
    }
    const resultado =
      tipo === "uso"
        ? registrarUsoFixo({ sala, turno, atividade: atividade.trim() }, turmas)
        : registrarDestinacao({ sala, turno, curso }, turmas);
    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }
    onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {tipo === "uso" ? "Novo uso fixo" : "Nova destinação"}
          </DialogTitle>
          <DialogDescription>
            {tipo === "uso"
              ? "Atividade não letiva que ocupa a sala em todas as faixas do turno."
              : "A sala fica guardada para o curso no turno, sem turma definida."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="uso-sala">Sala</Label>
            <Select value={sala} onValueChange={setSala}>
              <SelectTrigger id="uso-sala" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ativas.map((s) => (
                  <SelectItem key={s.codigo} value={s.codigo}>
                    {s.codigo} · {blocos[s.bloco]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="uso-turno">Turno</Label>
            <Select value={turno} onValueChange={(t) => setTurno(t as Turno)}>
              <SelectTrigger id="uso-turno" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {turnos.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {tipo === "uso" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="uso-atividade">Atividade</Label>
              <Input
                id="uso-atividade"
                value={atividade}
                onChange={(e) => setAtividade(e.target.value)}
                placeholder="Ex.: núcleo de estudos"
              />
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="uso-curso">Curso</Label>
              <Select value={curso} onValueChange={setCurso}>
                <SelectTrigger id="uso-curso" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {cursos.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {erro ? (
            <Notice tom="critico" titulo="A sala não pode ser reservada.">
              {erro}
            </Notice>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Usos fixos e destinações (protótipo `TELAS.usos`): turnos inteiros de salas
 * reservados no semestre. O que é registrado aqui sai das sugestões de alocação
 * e das salas livres de Encaixes — é a mesma loja que aquelas telas lêem.
 */
export function FixedUsesPanel() {
  const blocos = useBlocos();
  const turmas = useTurmas();
  const usos = useUsosFixos();
  const destinacoes = useDestinacoes();
  const aviso = useAvisoUso();

  const [termo, setTermo] = useState("");
  const [turno, setTurno] = useState<string>(TODAS);
  const [bloco, setBloco] = useState<string>(TODAS);
  const [novo, setNovo] = useState<"uso" | "destinacao" | null>(null);

  const passa = (sala: string, turnoDaLinha: string, detalhe: string) =>
    (!termo ||
      `${sala} ${detalhe}`.toLowerCase().includes(termo.trim().toLowerCase())) &&
    (turno === TODAS || turnoDaLinha === turno) &&
    (bloco === TODAS || sala.startsWith(`${bloco}-`));

  const usosVisiveis = usos
    .filter((u) => passa(u.sala, u.turno, u.atividade))
    .map((u) => ({ sala: u.sala, turno: u.turno, detalhe: u.atividade }));
  const destsVisiveis = destinacoes
    .filter((d) => passa(d.sala, d.turno, d.curso))
    .map((d) => ({ sala: d.sala, turno: d.turno, detalhe: d.curso }));

  const haFiltro = termo !== "" || turno !== TODAS || bloco !== TODAS;
  const limpar = () => {
    setTermo("");
    setTurno(TODAS);
    setBloco(TODAS);
  };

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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1 sm:max-w-[320px]">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar sala, atividade ou curso"
              aria-label="Buscar sala, atividade ou curso"
              className="h-9 bg-secondary pr-2.5 pl-8"
            />
          </div>
          <FilterSelect
            rotulo="Filtrar por turno"
            legenda="Todos os turnos"
            valor={turno}
            opcoes={turnos}
            onChange={setTurno}
          />
          <FilterSelect
            rotulo="Filtrar por bloco"
            legenda="Todos os blocos"
            valor={bloco}
            opcoes={Object.keys(blocos)}
            rotuloDe={(sigla) => blocos[sigla] ?? sigla}
            onChange={setBloco}
          />
          {haFiltro ? (
            <Button type="button" variant="ghost" size="sm" onClick={limpar}>
              Limpar filtros
            </Button>
          ) : null}

          <div className="ml-auto flex items-center gap-2.5">
            {/*
              Importar por planilha é ler arquivo e conciliar linha a linha — não
              há serviço que faça isso ainda. aria-disabled mantém o botão focável
              para o motivo abrir no teclado.
            */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  aria-disabled
                  variant="outline"
                  className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
                >
                  <Upload />
                  Importar planilha
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-64 text-[13px]">
                Ainda não há importação de planilha: sem o serviço que lê e
                concilia as linhas, o botão fica desativado.
              </TooltipContent>
            </Tooltip>
            <Button type="button" onClick={() => setNovo("uso")}>
              Novo uso fixo
            </Button>
            <Button type="button" variant="outline" onClick={() => setNovo("destinacao")}>
              Nova destinação
            </Button>
          </div>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-2">
          <UseTable
            titulo="Usos fixos não letivos"
            descricao="Atividades que dão uso à sala no turno todo."
            assunto="uso fixo não letivo"
            explicacao={explicacoesAlocacao.usoFixo}
            rotuloDetalhe="Atividade"
            rotuloRemover="uso fixo"
            linhas={usosVisiveis}
            total={usos.length}
            vazio={["Nenhum uso fixo", "Nada por aqui com esses filtros."]}
            onRemover={(linha) => removerUsoFixo(linha.sala, linha.turno)}
          />
          <UseTable
            titulo="Destinações"
            descricao="Salas guardadas para um curso no turno, sem turma definida."
            assunto="destinação"
            explicacao={explicacoesAlocacao.destinacao}
            rotuloDetalhe="Curso"
            rotuloRemover="destinação"
            linhas={destsVisiveis}
            total={destinacoes.length}
            vazio={["Nenhuma destinação", "Nada por aqui com esses filtros."]}
            onRemover={(linha) => removerDestinacao(linha.sala, linha.turno)}
          />
        </div>

        {novo ? <NewUseDialog tipo={novo} turmas={turmas} onFechar={() => setNovo(null)} /> : null}
      </div>
    </TooltipProvider>
  );
}

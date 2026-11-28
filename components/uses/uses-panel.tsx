"use client";

import { useMemo, useState } from "react";
import type { alocacao } from "@aloca/contracts";
import { ArrowDown, ArrowUp, Search, Trash2, Upload } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { FilterSelect } from "@/components/shared/filter-select";
import { Pagination } from "@/components/shared/pagination";
import { Notice } from "@/components/shared/notice";
import { ServiceImportDialog } from "@/components/import/service-import-dialog";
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
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { explicacoesAlocacao } from "../allocation/rooms-data";
import { FALHA_AO_GRAVAR, Recusa, useGravacao } from "../classes/class-data-dialogs";
import { TODAS } from "../shared/filter-neutral";
import { faixaPaginacao, paginaDe } from "../shared/pagination-logic";
import type { AcoesDeUsos } from "./acoes";

/** O que a página lê do banco para a tela: os registros do semestre e as opções dos diálogos. */
export type DadosDosUsos = {
  /** O semestre da tela; `null` quando a leitura falhou. A importação grava nele. */
  semestreId: number | null;
  usos: alocacao.UsoFixo[];
  destinacoes: alocacao.Destinacao[];
  /** As salas ativas, com o bloco, para escolher a sala. */
  salas: { id: number; codigo: string; bloco: { id: number; sigla: string; nome: string } }[];
  cursos: { id: number; sigla: string; nome: string }[];
  turnos: { id: number; nome: string }[];
};

const tamanhosPagina = [10, 25, 50];

type Coluna = "sala" | "turno" | "detalhe";
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" };

function proximaOrdem(atual: Ordem | null, coluna: Coluna): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" };
  if (atual.direcao === "asc") return { coluna, direcao: "desc" };
  return null;
}

type LinhaUso = { id: number; sala: string; turno: string; detalhe: string };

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
  ordemDosTurnos,
  gravando,
  onRemover,
}: {
  titulo: string;
  descricao: string;
  explicacao: string;
  assunto: string;
  rotuloDetalhe: string;
  /** "uso fixo" ou "destinação", para o nome dos botões. */
  rotuloRemover: string;
  linhas: LinhaUso[];
  total: number;
  vazio: [string, string];
  ordemDosTurnos: string[];
  gravando: boolean;
  onRemover: (linha: LinhaUso) => void;
}) {
  const [ordem, setOrdem] = useState<Ordem | null>({ coluna: "sala", direcao: "asc" });
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);
  // Remover apaga do banco: o primeiro clique só pergunta, no próprio botão.
  const [confirmando, setConfirmando] = useState<number | null>(null);

  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    const comparador = new Intl.Collator("pt-BR");
    return [...linhas].sort((a, b) => {
      if (ordem.coluna === "turno") return (ordemDosTurnos.indexOf(a.turno) - ordemDosTurnos.indexOf(b.turno)) * sinal;
      const campo = ordem.coluna === "sala" ? a.sala : a.detalhe;
      const outro = ordem.coluna === "sala" ? b.sala : b.detalhe;
      return comparador.compare(campo, outro) * sinal;
    });
  }, [linhas, ordem, ordemDosTurnos]);

  const paginaResultado = paginaDe(ordenadas, pagina, porPagina);

  const cabecalho = (coluna: Coluna, rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={ordem?.coluna === coluna ? (ordem.direcao === "asc" ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
      >
        {rotulo}
        {ordem?.coluna === coluna ? (
          ordem.direcao === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />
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
            {paginaResultado.itens.map((linha) => {
              const nome = `${rotuloRemover} da ${linha.sala} (${linha.turno})`;
              const pergunta = confirmando === linha.id;
              return (
                <TableRow key={linha.id}>
                  <TableCell className="font-mono">{linha.sala}</TableCell>
                  <TableCell>{linha.turno}</TableCell>
                  <TableCell>{linha.detalhe}</TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant={pergunta ? "destructive" : "ghost"}
                      size="sm"
                      disabled={gravando}
                      onClick={() => {
                        if (pergunta) {
                          setConfirmando(null);
                          onRemover(linha);
                        } else {
                          setConfirmando(linha.id);
                        }
                      }}
                      aria-label={pergunta ? `Confirmar remoção ${rotuloRemover === "destinação" ? "da" : "do"} ${nome}` : `Remover ${nome}`}
                    >
                      {pergunta ? "Confirmar" : <Trash2 />}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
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

function NewUseDialog({
  tipo,
  dados,
  acoes,
  onFechar,
}: {
  tipo: "uso" | "destinacao";
  dados: DadosDosUsos;
  acoes: AcoesDeUsos;
  onFechar: () => void;
}) {
  const [sala, setSala] = useState(String(dados.salas[0].id));
  const [turno, setTurno] = useState(String(dados.turnos[0]?.id ?? ""));
  const [atividade, setAtividade] = useState("");
  const [curso, setCurso] = useState(String(dados.cursos[0]?.id ?? ""));
  const [erro, setErro] = useState<string | null>(null);
  const { gravando, recusa, gravar } = useGravacao();

  async function salvar() {
    if (tipo === "uso" && !atividade.trim()) {
      setErro("Diga que atividade dá uso à sala no turno.");
      return;
    }
    setErro(null);
    const resultado = await gravar<unknown>(() =>
      tipo === "uso"
        ? acoes.registrarUso({ salaId: Number(sala), turnoId: Number(turno), atividade: atividade.trim() })
        : acoes.destinar({ salaId: Number(sala), turnoId: Number(turno), cursoId: Number(curso) }),
    );
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tipo === "uso" ? "Novo uso fixo" : "Nova destinação"}</DialogTitle>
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
                {dados.salas.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.codigo} · {s.bloco.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="uso-turno">Turno</Label>
            <Select value={turno} onValueChange={setTurno}>
              <SelectTrigger id="uso-turno" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {dados.turnos.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.nome}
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
                  {dados.cursos.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {erro ? <Recusa>{erro}</Recusa> : null}
          {recusa ? (
            <Notice tom="critico" titulo={tipo === "uso" ? "O uso fixo não foi gravado." : "A destinação não foi gravada."}>
              {recusa.motivo}
            </Notice>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={gravando} onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FixedUsesPanel({
  dados,
  acoes,
  erroDeLeitura,
}: {
  dados: DadosDosUsos;
  acoes: AcoesDeUsos;
  /** Quando a leitura falhou: o motivo aparece no lugar das listas vazias. */
  erroDeLeitura?: string;
}) {
  const [termo, setTermo] = useState("");
  const [turno, setTurno] = useState<string>(TODAS);
  const [bloco, setBloco] = useState<string>(TODAS);
  const [novo, setNovo] = useState<"uso" | "destinacao" | null>(null);
  const [importando, setImportando] = useState(false);
  const [erroDeRemocao, setErroDeRemocao] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState(false);

  const nomesDosTurnos = useMemo(() => dados.turnos.map((t) => t.nome), [dados.turnos]);
  const blocos = useMemo(() => {
    const porSigla = new Map<string, string>();
    for (const s of dados.salas) porSigla.set(s.bloco.sigla, s.bloco.nome);
    return porSigla;
  }, [dados.salas]);

  const passa = (sala: string, turnoDaLinha: string, detalhe: string) =>
    (!termo || `${sala} ${detalhe}`.toLowerCase().includes(termo.trim().toLowerCase())) &&
    (turno === TODAS || turnoDaLinha === turno) &&
    (bloco === TODAS || sala.startsWith(`${bloco}-`));

  const usosVisiveis = dados.usos
    .filter((u) => passa(u.sala.codigo, u.turno.nome, u.atividade))
    .map((u) => ({ id: u.id, sala: u.sala.codigo, turno: u.turno.nome, detalhe: u.atividade }));
  const destsVisiveis = dados.destinacoes
    .filter((d) => passa(d.sala.codigo, d.turno.nome, d.curso.nome))
    .map((d) => ({ id: d.id, sala: d.sala.codigo, turno: d.turno.nome, detalhe: d.curso.nome }));

  const haFiltro = termo !== "" || turno !== TODAS || bloco !== TODAS;
  const limpar = () => {
    setTermo("");
    setTurno(TODAS);
    setBloco(TODAS);
  };
  const semSalas = dados.salas.length === 0;

  async function remover(acao: () => ReturnType<AcoesDeUsos["removerUso"]>) {
    setRemovendo(true);
    setErroDeRemocao(null);
    try {
      const resultado = await acao();
      if (!resultado.ok) setErroDeRemocao(resultado.motivo);
    } catch (erro) {
      console.error(erro);
      setErroDeRemocao(FALHA_AO_GRAVAR);
    } finally {
      setRemovendo(false);
    }
  }

  // Sem ler o banco, listas vazias diriam que não há nada cadastrado: só o motivo aparece.
  if (erroDeLeitura) {
    return (
      <Notice tom="critico" titulo="Não deu para ler os usos fixos e as destinações.">
        {erroDeLeitura}
      </Notice>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {erroDeRemocao ? <Recusa>{erroDeRemocao}</Recusa> : null}

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1 sm:max-w-[320px]">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar sala, atividade ou curso"
              aria-label="Buscar sala, atividade ou curso"
              className="h-9 bg-secondary pr-2.5 pl-8"
            />
          </div>
          <FilterSelect rotulo="Filtrar por turno" legenda="Todos os turnos" valor={turno} opcoes={nomesDosTurnos} onChange={setTurno} />
          <FilterSelect
            rotulo="Filtrar por bloco"
            legenda="Todos os blocos"
            valor={bloco}
            opcoes={[...blocos.keys()]}
            rotuloDe={(sigla) => blocos.get(sigla) ?? sigla}
            onChange={setBloco}
          />
          {haFiltro ? (
            <Button type="button" variant="ghost" size="sm" onClick={limpar}>
              Limpar filtros
            </Button>
          ) : null}

          <div className="ml-auto flex flex-wrap items-center gap-2.5">
            <span className="text-[12.5px] text-muted-foreground">
              {semSalas ? "Cadastre salas ativas para registrar." : ""}
            </span>
            <Button type="button" variant="outline" disabled={dados.semestreId === null} onClick={() => setImportando(true)}>
              <Upload />
              Importar planilha
            </Button>
            <Button type="button" disabled={semSalas} onClick={() => setNovo("uso")}>
              Novo uso fixo
            </Button>
            <Button type="button" variant="outline" disabled={semSalas} onClick={() => setNovo("destinacao")}>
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
            total={dados.usos.length}
            vazio={["Nenhum uso fixo", "Nada por aqui com esses filtros."]}
            ordemDosTurnos={nomesDosTurnos}
            gravando={removendo}
            onRemover={(linha) => remover(() => acoes.removerUso(linha.id))}
          />
          <UseTable
            titulo="Destinações"
            descricao="Salas guardadas para um curso no turno, sem turma definida."
            assunto="destinação"
            explicacao={explicacoesAlocacao.destinacao}
            rotuloDetalhe="Curso"
            rotuloRemover="destinação"
            linhas={destsVisiveis}
            total={dados.destinacoes.length}
            vazio={["Nenhuma destinação", "Nada por aqui com esses filtros."]}
            ordemDosTurnos={nomesDosTurnos}
            gravando={removendo}
            onRemover={(linha) => remover(() => acoes.removerDestinacao(linha.id))}
          />
        </div>

        {novo && !semSalas ? <NewUseDialog tipo={novo} dados={dados} acoes={acoes} onFechar={() => setNovo(null)} /> : null}
        {importando && dados.semestreId !== null ? (
          <ServiceImportDialog cadastro="usos-fixos" semestreId={dados.semestreId} acoes={acoes.importacao} onFechar={() => setImportando(false)} />
        ) : null}
      </div>
    </TooltipProvider>
  );
}

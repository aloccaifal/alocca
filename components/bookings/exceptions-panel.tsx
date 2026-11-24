"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import type { disponibilidade } from "@aloca/contracts";

import { EmptyState } from "@/components/shared/empty-state";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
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
import type { Resultado } from "@/lib/server/resultado";
import { cn } from "cn";

import type { AcoesDaAgenda } from "../agenda/acoes";
import { DesfazerDialog } from "../agenda/undo-dialog";
import { rotuloData } from "../calendar/calendar-logic";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { rotuloDasFaixasResumidas } from "./booking-form-logic";
import {
  type FiltrosDasExcecoes,
  ROTULO_DA_EXCECAO,
  type SituacaoDaExcecao,
  type TipoDeExcecao,
  TIPOS_DE_EXCECAO,
  urlDasExcecoes,
} from "./exceptions-filters";

export type AcoesDasExcecoes = AcoesDaAgenda & {
  alterarMotivo: (pedido: disponibilidade.AlterarMotivoDaEventualidade) => Promise<Resultado<disponibilidade.EventualidadeDaLista>>;
};

type Dados = {
  semestre: { codigo: string; inicio: string; fim: string };
  excecoes: disponibilidade.EventualidadeDaLista[];
  contagem: Record<SituacaoDaExcecao, number>;
};

const SITUACOES: [SituacaoDaExcecao, string][] = [
  ["ativas", "Ativas"],
  ["desfeitas", "Desfeitas"],
  ["todas", "Todas"],
];

const seletor =
  "h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** O que a exceção libera: o turno inteiro da turma, ou as faixas da aula. */
function oQueLibera(e: disponibilidade.EventualidadeDaLista): string {
  if (e.tipo === "turma_fora") return `Turno da ${e.turno.nome.toLowerCase()} inteiro`;
  return `${e.disciplina ?? "Aula"} · ${rotuloDasFaixasResumidas(e.faixas)}`;
}

/** A data do registro no formato da tela, a partir do ISO com fuso. */
const diaDo = (iso: string) => rotuloData(iso.slice(0, 10));

/**
 * As exceções por data do semestre (UC35): turma fora numa data e aula que não vai ocorrer. Elas liberam a
 * sala só naquela data; alterar muda só o motivo, e desfazer devolve a aula à agenda (RF084).
 */
export function ExceptionsPanel({
  filtros,
  dados,
  erro,
  turmas,
  hoje,
  acoes,
}: {
  filtros: FiltrosDasExcecoes;
  /** Nulo quando a leitura foi recusada. */
  dados: Dados | null;
  erro?: string;
  /** As turmas do semestre, para a nova exceção; vazia sem acesso às turmas. */
  turmas: { id: number; nome: string }[];
  hoje: string;
  acoes: AcoesDasExcecoes;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [alterando, setAlterando] = useState<disponibilidade.EventualidadeDaLista | null>(null);
  const [desfazendo, setDesfazendo] = useState<number | null>(null);
  const [nova, setNova] = useState(false);

  function ir(proximos: Partial<FiltrosDasExcecoes>) {
    const url = urlDasExcecoes({ ...filtros, ...proximos });
    router.replace(url ? `${pathname}?${url}` : pathname, { scroll: false });
  }

  const lista = dados?.excecoes ?? [];

  return (
    <>
      <div className="flex justify-end">
        <Button type="button" onClick={() => setNova(true)}>
          <Plus />
          Nova exceção
        </Button>
      </div>

      <SectionCard>
        <div className="flex flex-wrap items-end gap-3 border-b px-4 py-3.5">
          <form
            role="search"
            className="flex items-end gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const texto = String(new FormData(e.currentTarget).get("q") ?? "").trim();
              ir({ busca: texto || undefined });
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-medium">
              Buscar turma ou motivo
              <input key={filtros.busca ?? ""} name="q" defaultValue={filtros.busca ?? ""} className={`${seletor} w-52`} />
            </label>
            <Button type="submit" variant="outline" size="sm" className="h-9" aria-label="Buscar">
              <Search />
            </Button>
          </form>

          <label className="flex flex-col gap-1 text-xs font-medium">
            Tipo
            <select
              className={seletor}
              value={filtros.tipo ?? ""}
              onChange={(e) => ir({ tipo: (e.target.value || undefined) as TipoDeExcecao | undefined })}
            >
              <option value="">Todos os tipos</option>
              {TIPOS_DE_EXCECAO.map((t) => (
                <option key={t} value={t}>
                  {ROTULO_DA_EXCECAO[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium">
            De
            <input type="date" className={seletor} value={filtros.de ?? ""} max={filtros.ate} onChange={(e) => ir({ de: e.target.value || undefined })} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Até
            <input type="date" className={seletor} value={filtros.ate ?? ""} min={filtros.de} onChange={(e) => ir({ ate: e.target.value || undefined })} />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {SITUACOES.map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={filtros.situacao === valor}
                onClick={() => ir({ situacao: valor })}
                className={cn(
                  "rounded-full border px-3 py-1 text-[13px]",
                  filtros.situacao === valor ? "border-primary bg-secondary text-secondary-foreground" : "border-border",
                )}
              >
                {rotulo} <b>{dados?.contagem[valor] ?? 0}</b>
              </button>
            ))}
          </div>
          {dados ? (
            <span className="text-xs text-muted-foreground">{lista.length === 1 ? "1 exceção" : `${lista.length} exceções`}</span>
          ) : null}
        </div>

        {!dados ? (
          <div className="p-4">
            <Notice tom="critico" titulo="Não deu para ler as exceções.">
              {erro ?? "Tente de novo."}
            </Notice>
          </div>
        ) : lista.length === 0 ? (
          <EmptyState titulo="Nenhuma exceção" texto="Nada por aqui com esses filtros." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Turma</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>O que libera</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((e) => {
                const podeMexer = e.situacao === "ativa" && e.podeDesfazer;
                return (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap tabular-nums">{rotuloData(e.data)}</TableCell>
                    <TableCell className="font-semibold">{e.turma.nome}</TableCell>
                    <TableCell>{ROTULO_DA_EXCECAO[e.tipo as TipoDeExcecao] ?? e.tipo}</TableCell>
                    <TableCell className="text-muted-foreground">{oQueLibera(e)}</TableCell>
                    <TableCell>{e.motivo}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {e.desfeita ? `Desfeita por ${e.desfeita.por} em ${diaDo(e.desfeita.em)}` : e.data < hoje ? "Já passou" : "Ativa"}
                    </TableCell>
                    <TableCell>
                      {podeMexer ? (
                        <div className="flex justify-end gap-1.5">
                          <Button type="button" variant="outline" size="sm" onClick={() => setAlterando(e)}>
                            Alterar motivo
                          </Button>
                          <Button type="button" variant="outline" size="sm" onClick={() => setDesfazendo(e.id)}>
                            Desfazer
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {alterando ? <AlterarMotivoDialog excecao={alterando} acoes={acoes} onFechar={() => setAlterando(null)} /> : null}
      {desfazendo !== null ? <DesfazerDialog id={desfazendo} acoes={acoes} onFechar={() => setDesfazendo(null)} /> : null}
      {nova ? (
        <NovaExcecaoDialog
          turmas={turmas}
          minimo={dados && dados.semestre.inicio > hoje ? dados.semestre.inicio : hoje}
          maximo={dados?.semestre.fim}
          acoes={acoes}
          onFechar={() => setNova(false)}
        />
      ) : null}
    </>
  );
}

function AlterarMotivoDialog({
  excecao,
  acoes,
  onFechar,
}: {
  excecao: disponibilidade.EventualidadeDaLista;
  acoes: AcoesDasExcecoes;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [motivo, setMotivo] = useState(excecao.motivo);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Alterar motivo da exceção</DialogTitle>
          <DialogDescription>
            {excecao.turma.nome} · {rotuloData(excecao.data)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="exc-motivo">Motivo</Label>
          <Input id="exc-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <p className="text-xs text-muted-foreground">
            Para mudar a data, a turma ou as faixas de horário, desfaça a exceção e registre outra.
          </p>
        </div>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={gravando || !motivo.trim()}
            onClick={async () => {
              const r = await gravar(() => acoes.alterarMotivo({ id: excecao.id, motivo: motivo.trim() }));
              if (r.ok) onFechar();
            }}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A turma fora numa data, para o turno inteiro dela (RF082). A aula que não ocorre se escolhe na agenda, pela faixa. */
function NovaExcecaoDialog({
  turmas,
  minimo,
  maximo,
  acoes,
  onFechar,
}: {
  turmas: { id: number; nome: string }[];
  minimo: string;
  maximo?: string;
  acoes: AcoesDasExcecoes;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [turmaId, setTurmaId] = useState("");
  const [data, setData] = useState("");
  const [motivo, setMotivo] = useState("");
  const pronta = Boolean(turmaId && data && motivo.trim());

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova exceção</DialogTitle>
          <DialogDescription>A turma não estará na sala nessa data: o turno inteiro dela fica livre.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="exc-turma">Turma</Label>
            <select id="exc-turma" className={seletor} value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
              <option value="">Escolha a turma</option>
              {turmas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="exc-data">Data</Label>
            <Input id="exc-data" type="date" min={minimo} max={maximo} value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="exc-motivo-nova">Motivo</Label>
            <Input
              id="exc-motivo-nova"
              placeholder="Visita técnica, jogos escolares…"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
          <Notice tom="info">
            Para uma aula só, registre pela{" "}
            <Link href="/salas/agenda" className="underline">
              agenda
            </Link>
            , na faixa da aula.
          </Notice>
        </div>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={gravando || !pronta}
            onClick={async () => {
              const r = await gravar(() => acoes.registrar({ tipo: "turma_fora", turmaId: Number(turmaId), data, motivo: motivo.trim() }));
              if (r.ok) onFechar();
            }}
          >
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

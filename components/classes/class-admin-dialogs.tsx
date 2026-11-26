"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { type alocacao, historico } from "@aloca/contracts";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { AcoesDaTurma } from "./acoes";
import { Recusa, type SalaParaEscolha, useGravacao } from "./class-data-dialogs";
import { codigoDaTurma } from "./logic";

export type CursoParaEscolha = { id: number; sigla: string; nome: string };

/** A turma do horário oficial sai do sistema pela próxima versão do horário, não por aqui. */
export const motivoNaoExclui =
  "A turma veio do horário oficial: ela sai quando uma nova versão do horário não a trouxer.";

/**
 * Nome, curso e reoferta da turma. O nome da turma do horário oficial fica travado: é por ele
 * que a próxima versão do horário acha a turma. O turno e o semestre não mudam.
 */
export function ClassDataDialog({
  turma,
  cursos,
  alterar,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  cursos: CursoParaEscolha[];
  alterar: AcoesDaTurma["alterarTurma"];
  onFechar: () => void;
}) {
  const router = useRouter();
  const doHorario = turma.origemCadastro !== "manual";
  const [nome, setNome] = useState(turma.nome);
  const [cursoId, setCursoId] = useState(String(turma.curso.id));
  const [reoferta, setReoferta] = useState(turma.reoferta);
  const { gravando, recusa, gravar } = useGravacao();
  // O curso desativado não está na lista, mas continua sendo o da turma até trocar.
  const opcoes = cursos.some((c) => c.id === turma.curso.id) ? cursos : [turma.curso, ...cursos];

  const novo = nome.trim();
  const mudou =
    novo !== turma.nome || Number(cursoId) !== turma.curso.id || reoferta !== turma.reoferta;

  async function salvar() {
    const resultado = await gravar(() =>
      alterar({ id: turma.id, nome: novo, cursoId: Number(cursoId), reoferta }),
    );
    if (!resultado.ok) return;
    onFechar();
    router.replace(resultado.dados.href);
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Dados da turma {codigoDaTurma(turma.nome)}</DialogTitle>
          <DialogDescription>
            Turno {turma.turno.nome.toLowerCase()} · semestre {turma.semestre.codigo}. O turno não
            muda: as aulas estão nas faixas dele.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="turma-nome">Nome da turma</Label>
            <Input
              id="turma-nome"
              value={nome}
              disabled={doHorario}
              onChange={(e) => setNome(e.target.value)}
            />
            {doHorario ? (
              <span className="text-xs text-muted-foreground">
                Veio do horário oficial: é pelo nome que a próxima versão do horário acha a turma.
              </span>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="turma-curso">Curso</Label>
            <Select value={cursoId} onValueChange={setCursoId}>
              <SelectTrigger id="turma-curso" className="w-full">
                <SelectValue placeholder="Escolha o curso" />
              </SelectTrigger>
              <SelectContent>
                {opcoes.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">
              O nível de ensino é o do curso.
            </span>
          </div>
          <Label htmlFor="turma-reoferta" className="flex items-center gap-2 text-[13px] font-normal">
            <Checkbox
              id="turma-reoferta"
              checked={reoferta}
              onCheckedChange={(marcado) => setReoferta(marcado === true)}
            />
            Reoferta
          </Label>
        </div>

        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!novo || !mudou || gravando} onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Excluir apaga a turma com as disciplinas, as aulas e as salas delas: pede confirmação. */
export function DeleteClassDialog({
  turma,
  excluir,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  excluir: AcoesDaTurma["excluirTurma"];
  onFechar: () => void;
}) {
  const router = useRouter();
  const { gravando, recusa, gravar } = useGravacao();
  const aulas = turma.disciplinas.reduce((n, d) => n + d.aulas.length, 0);

  async function confirmar() {
    const resultado = await gravar(() => excluir(turma.id));
    if (resultado.ok) router.replace("/alocacao/turmas");
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir a turma {codigoDaTurma(turma.nome)}?</DialogTitle>
          <DialogDescription>
            {aulas === 0
              ? "A turma ainda não tem aulas."
              : `Isso apaga a turma, ${turma.disciplinas.length === 1 ? "a disciplina" : `as ${turma.disciplinas.length} disciplinas`} e ${aulas === 1 ? "a aula" : `as ${aulas} aulas`}, com as salas.`}{" "}
            Não tem volta.
          </DialogDescription>
        </DialogHeader>

        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" disabled={gravando} onClick={confirmar}>
            <Trash2 className="size-4" />
            Excluir turma
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const quando = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Maceio",
  dateStyle: "short",
  timeStyle: "short",
});

/** Os campos da turma como o banco os grava, com o nome da tela. Os outros ficam de fora. */
const ROTULO_DO_CAMPO: Record<string, string> = {
  nome: "Nome",
  curso_id: "Curso",
  reoferta: "Reoferta",
  sala_referencia_id: "Sala de referência",
  estimativa_alunos: "Estimativa de alunos",
  de_ingresso: "Turma de ingresso",
  vagas_ofertadas: "Vagas ofertadas",
  turma_origem_id: "Turma de origem",
  aprovados_turma_origem: "Aprovados da origem",
  repetentes_no_ano: "Repetentes no ano",
};

/** Um valor do histórico na tela: o id do curso e da sala vira o nome, quando a tela o conhece. */
export function valorDoCampo(
  campo: string,
  v: unknown,
  nomes: { cursos: CursoParaEscolha[]; salas: SalaParaEscolha[] },
): string {
  if (v === null || v === undefined || v === "") return "vazio";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (campo === "curso_id") return nomes.cursos.find((c) => c.id === v)?.sigla ?? `curso ${v}`;
  if (campo === "sala_referencia_id") return nomes.salas.find((s) => s.id === v)?.codigo ?? `sala ${v}`;
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

/** O que mudou na turma, como o banco registrou (UC47): quem, quando e o quê. */
export function ClassHistoryDialog({
  turma,
  cursos,
  salas,
  ler,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  cursos: CursoParaEscolha[];
  salas: SalaParaEscolha[];
  ler: AcoesDaTurma["historicoDaTurma"];
  onFechar: () => void;
}) {
  const [estado, setEstado] = useState<
    | { tipo: "lendo" }
    | { tipo: "pronto"; itens: historico.EntradaDoHistorico[]; total: number }
    | { tipo: "falhou"; motivo: string }
  >({ tipo: "lendo" });

  useEffect(() => {
    let vale = true;
    ler(turma.id)
      .then((r) => {
        if (!vale) return;
        setEstado(r.ok ? { tipo: "pronto", itens: r.dados.itens, total: r.dados.total } : { tipo: "falhou", motivo: r.motivo });
      })
      .catch(() => vale && setEstado({ tipo: "falhou", motivo: "Não deu para ler o histórico." }));
    return () => {
      vale = false;
    };
  }, [ler, turma.id]);

  const campos = (e: historico.EntradaDoHistorico) =>
    e.campos
      .filter((c) => ROTULO_DO_CAMPO[c.campo])
      .map((c) =>
        e.acao === "alteracao"
          ? `${ROTULO_DO_CAMPO[c.campo]}: ${valorDoCampo(c.campo, c.antes, { cursos, salas })} → ${valorDoCampo(c.campo, c.depois, { cursos, salas })}`
          : `${ROTULO_DO_CAMPO[c.campo]}: ${valorDoCampo(c.campo, e.acao === "inclusao" ? c.depois : c.antes, { cursos, salas })}`,
      );

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Histórico da turma {codigoDaTurma(turma.nome)}</DialogTitle>
          <DialogDescription>
            As gravações nos dados da turma, da mais recente para a mais antiga. As das aulas e das
            disciplinas ficam no histórico completo, em Administração.
          </DialogDescription>
        </DialogHeader>

        {estado.tipo === "lendo" ? (
          <p role="status" className="text-sm text-muted-foreground">
            Lendo o histórico…
          </p>
        ) : estado.tipo === "falhou" ? (
          <Recusa>{estado.motivo}</Recusa>
        ) : estado.itens.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma gravação registrada para esta turma.</p>
        ) : (
          <ul className="grid max-h-[60vh] gap-3 overflow-y-auto text-[13px]">
            {estado.itens.map((e) => (
              <li key={e.id} className="border-b border-border pb-3 last:border-b-0">
                <div>
                  <b>{historico.ROTULO_DA_ACAO[e.acao]}</b>
                  {e.detalhe ? ` — ${e.detalhe}` : ""}
                  <span className="ml-1 text-muted-foreground">
                    · {e.usuario.nome} · {quando.format(new Date(e.em))}
                  </span>
                </div>
                {campos(e).length ? (
                  <ul className="mt-1 text-secondary-foreground">
                    {campos(e).map((linha) => (
                      <li key={linha}>{linha}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {estado.tipo === "pronto" && estado.total > estado.itens.length ? (
          <p className="text-xs text-muted-foreground">
            Mostrando as {estado.itens.length} mais recentes de {estado.total}.
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Notice } from "@/components/shared/notice";
import { StatusChip } from "@/components/shared/status-chip";
import type { TurmaConvertida } from "@/lib/horario-oficial/conversor";

export type DecisaoTurma = "aprovada" | "pulada";

/**
 * Chave de uma turma na mapa de decisões. Uma turma do PDF é um turno, e o mesmo código pode
 * aparecer com turno desconhecido (problema antes dos blocos) — daí o sufixo vazio.
 */
export function chaveTurma(t: TurmaConvertida): string {
  return `${t.codigo.toLowerCase()}|${t.turno ?? ""}`;
}

/**
 * Uma turma por vez: é a tela onde a pessoa decide. As aulas do resto do documento não são
 * renderizadas aqui — renderizar as 1382 de uma vez é o que travava a conferência antiga.
 */
export function ConferenciaTurma({
  turma,
  indice,
  total,
  decisao,
  onAprovar,
  onPular,
  onCadastrarCurso,
  modo = "decidir",
}: {
  turma: TurmaConvertida;
  indice: number;
  total: number;
  decisao: DecisaoTurma | null;
  onAprovar: (chave: string) => void;
  onPular: (chave: string) => void;
  onCadastrarCurso: (cursoNoPdf: string) => void;
  /** "decidir" antes de gravar; "inspecionar" depois de gravado, quando não há o que aprovar. */
  modo?: "decidir" | "inspecionar";
}) {
  const chave = chaveTurma(turma);
  const semCurso = turma.cursoSigla === null;

  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2 text-sm">
        <b className="text-base">{turma.codigo}</b>
        <span className="text-muted-foreground">
          {turma.turno ?? "turno não identificado"} · {turma.aulas.length}{" "}
          {turma.aulas.length === 1 ? "aula" : "aulas"} · {`página ${turma.pagina}`}
        </span>
        {turma.cursoSigla ? (
          <StatusChip tom="neutro">{turma.cursoSigla}</StatusChip>
        ) : (
          <StatusChip tom="atencao">curso não cadastrado</StatusChip>
        )}
        {decisao ? (
          <StatusChip tom={decisao === "aprovada" ? "ok" : "neutro"}>
            {decisao === "aprovada" ? "Aprovada" : "Pulada"}
          </StatusChip>
        ) : null}
        <span className="ml-auto tabular-nums text-muted-foreground">{`${indice} de ${total}`}</span>
      </header>

      {/* Sem o título como o PDF o escreve, um casamento errado pelo nome pareceria um acerto. */}
      <p className="text-xs text-muted-foreground">{`no PDF: “${turma.tituloVerbatim}”`}</p>

      {turma.motivo ? (
        <Notice tom={turma.situacao === "problema" ? "atencao" : "info"} titulo="Esta turma não está pronta">
          {turma.motivo}
        </Notice>
      ) : null}

      {semCurso && modo === "decidir" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onCadastrarCurso(turma.cursoNoPdf)}
          >
            {`Cadastrar curso ${turma.cursoNoPdf}`}
          </Button>
          <span className="text-xs text-muted-foreground">
            Cadastra agora e as aulas desta turma entram na conferência.
          </span>
        </div>
      ) : null}

      {turma.aulas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma aula nesta turma — aprovar não grava nada.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[46px]">Pg</TableHead>
              <TableHead className="w-[90px]">Dia</TableHead>
              <TableHead className="w-[60px]">Faixa</TableHead>
              <TableHead>Disciplina</TableHead>
              <TableHead>Docente</TableHead>
              <TableHead>Local</TableHead>
              <TableHead>Situação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {turma.aulas.map((a, i) => (
              <TableRow
                key={`${a.aula.dia}-${a.aula.faixa}-${i}`}
                className={a.estado === "revisar" ? "bg-warning-bg/60" : undefined}
              >
                <TableCell className="tabular-nums text-muted-foreground">{a.pagina}</TableCell>
                <TableCell>{a.aula.dia}</TableCell>
                <TableCell className="tabular-nums">{a.aula.faixa}</TableCell>
                <TableCell>{a.aula.disciplina}</TableCell>
                <TableCell className="text-[13px]">{a.aula.docente}</TableCell>
                <TableCell className="text-[13px]">{a.aula.local || "—"}</TableCell>
                <TableCell className="text-[13px]">
                  {a.estado === "revisar" ? (
                    <span className="text-warning-foreground">
                      a revisar
                      {a.nota ? <span className="ml-1 text-muted-foreground">· {a.nota}</span> : null}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {a.acao === "atualiza" ? "atualiza" : "inclui"}
                      {a.nota ? ` · ${a.nota}` : ""}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {modo === "decidir" ? (
        <footer className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => onAprovar(chave)}>
            Aprovar turma
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onPular(chave)}>
            Pular turma
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">
            {turma.aulas.length} {turma.aulas.length === 1 ? "aula" : "aulas"} nesta decisão
          </span>
        </footer>
      ) : (
        <p className="text-xs text-muted-foreground">
          Esta turma já foi gravada. O ajuste fino de cada aula é na tela de turmas.
        </p>
      )}
    </section>
  );
}

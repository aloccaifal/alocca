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
import type { ConvertedClass, ConvertedLesson } from "@/lib/official-schedule/converter";

export type ClassDecision = "aprovada" | "pulada";

/**
 * Chave de uma turma na mapa de decisões. Uma turma do PDF é um turno, e o mesmo código pode
 * aparecer com turno desconhecido (problema antes dos blocos) — daí o sufixo vazio.
 */
export function classKey(t: ConvertedClass): string {
  return `${t.codigo.toLowerCase()}|${t.turno ?? ""}`;
}

/**
 * Uma turma por vez: é a tela onde a pessoa decide. As aulas do resto do documento não são
 * renderizadas aqui — renderizar as 1382 de uma vez é o que travava a conferência antiga.
 */
export function ClassReview({
  schoolClass: turma,
  index: indice,
  total,
  decision: decisao,
  onApprove: onAprovar,
  onSkip: onPular,
  onRegisterCourse: onCadastrarCurso,
  onCorrect: onCorrigir,
  mode: modo = "decidir",
}: {
  schoolClass: ConvertedClass;
  index: number;
  total: number;
  decision: ClassDecision | null;
  onApprove: (key: string) => void;
  onSkip: (key: string) => void;
  onRegisterCourse: (courseInPdf: string) => void;
  /** Abre a correção da aula lida (RF023); sem ele, a tabela não oferece corrigir. */
  onCorrect?: (lesson: ConvertedLesson) => void;
  /** "decidir" antes de gravar; "inspecionar" depois de gravado, quando não há o que aprovar. */
  mode?: "decidir" | "inspecionar";
}) {
  const key = classKey(turma);
  const withoutCourse = turma.courseAcronym === null;
  const corrige = modo === "decidir" && onCorrigir !== undefined;

  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2 text-sm">
        <b className="text-base">{turma.codigo}</b>
        <span className="text-muted-foreground">
          {turma.turno ?? "turno não identificado"} · {turma.lessons.length}{" "}
          {turma.lessons.length === 1 ? "aula" : "aulas"} · {`página ${turma.pagina}`}
        </span>
        {turma.courseAcronym ? (
          <StatusChip tom="neutro">{turma.courseAcronym}</StatusChip>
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
      <p className="text-xs text-muted-foreground">{`no PDF: “${turma.verbatimTitle}”`}</p>

      {turma.reason ? (
        <Notice tom={turma.situacao === "problema" ? "atencao" : "info"} titulo="Esta turma não está pronta">
          {turma.reason}
        </Notice>
      ) : null}

      {withoutCourse && modo === "decidir" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onCadastrarCurso(turma.courseInPdf)}
          >
            {`Cadastrar curso ${turma.courseInPdf}`}
          </Button>
          <span className="text-xs text-muted-foreground">
            Cadastra agora e as aulas desta turma entram na conferência.
          </span>
        </div>
      ) : null}

      {turma.lessons.length === 0 ? (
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
              {corrige ? <TableHead className="w-[90px]" aria-label="corrigir" /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {turma.lessons.map((a, i) => (
              <TableRow
                key={`${a.lesson.dia}-${a.lesson.faixa}-${i}`}
                className={a.status === "revisar" ? "bg-warning-bg/60" : undefined}
              >
                <TableCell className="tabular-nums text-muted-foreground">{a.pagina}</TableCell>
                <TableCell>{a.lesson.dia}</TableCell>
                <TableCell className="tabular-nums">{a.lesson.faixa}</TableCell>
                {/* O texto do PDF quebra linha: docentes e laboratórios de dois grupos passavam da largura da tela. */}
                <TableCell className="whitespace-normal">{a.lesson.disciplina}</TableCell>
                <TableCell className="text-[13px] whitespace-normal">{a.lesson.docente}</TableCell>
                <TableCell className="text-[13px] whitespace-normal">{a.lesson.local || "—"}</TableCell>
                <TableCell className="text-[13px] whitespace-normal">
                  {a.corrigida ? <StatusChip tom="ok">corrigida</StatusChip> : null}
                  {a.status === "revisar" ? (
                    <span className="text-warning-foreground">
                      a revisar
                      {a.note ? <span className="ml-1 text-muted-foreground">· {a.note}</span> : null}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {a.action === "atualiza" ? "atualiza" : "inclui"}
                      {a.note ? ` · ${a.note}` : ""}
                    </span>
                  )}
                </TableCell>
                {corrige ? (
                  <TableCell>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7"
                      aria-label={`Corrigir ${a.lesson.disciplina || "a aula"} de ${a.lesson.dia}, ${a.lesson.faixa}ª aula`}
                      onClick={() => onCorrigir?.(a)}
                    >
                      Corrigir
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {modo === "decidir" ? (
        <footer className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => onAprovar(key)}>
            Aprovar turma
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onPular(key)}>
            Pular turma
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">
            {turma.lessons.length} {turma.lessons.length === 1 ? "aula" : "aulas"} nesta decisão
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

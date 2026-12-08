"use client";

import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/shared/status-chip";
import type { ConvertedLesson, PageProblem } from "@/lib/official-schedule/converter";

/** Uma célula que o leitor não reconheceu: como foi lida, e como está depois da correção. */
export type CelulaAConferir = {
  turma: string;
  turno: string | null;
  lida: ConvertedLesson;
  /** A mesma aula com a correção da prévia, se houver. */
  atual: ConvertedLesson;
};

const lidoNaCelula = (a: ConvertedLesson) =>
  [a.lesson.disciplina || "sem disciplina", a.lesson.docente, a.lesson.local === "fora" ? "fora da sala" : a.lesson.local]
    .filter(Boolean)
    .join(" · ");

/**
 * As células e as páginas que o leitor não reconheceu (RF022), com a página, a turma, o dia e a
 * faixa, para conferir antes de gravar. Na prévia, cada célula se corrige (RF023).
 */
export function CellsToCheck({
  celulas,
  paginas,
  onCorrigir,
}: {
  celulas: CelulaAConferir[];
  paginas: PageProblem[];
  /** Sem ele, a lista só mostra: a correção é antes da prévia do banco. */
  onCorrigir?: (celula: CelulaAConferir) => void;
}) {
  if (!celulas.length && !paginas.length) return null;
  return (
    <div className="grid gap-2">
      {celulas.length ? (
        <div className="grid gap-1">
          <p className="text-sm font-medium">
            {celulas.length === 1 ? "1 célula a conferir" : `${celulas.length} células a conferir`}
          </p>
          <div className="overflow-hidden rounded-md border border-border">
            <table className="w-full text-[13px]" aria-label="Células a conferir">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                  <th className="w-12 px-2 py-1.5">Pg</th>
                  <th className="w-28 px-2 py-1.5">Turma</th>
                  <th className="w-24 px-2 py-1.5">Dia</th>
                  <th className="w-16 px-2 py-1.5">Faixa</th>
                  <th className="px-2 py-1.5">Lido no PDF</th>
                  <th className="px-2 py-1.5">Motivo</th>
                  {onCorrigir ? <th className="w-24 px-2 py-1.5" aria-label="corrigir" /> : null}
                </tr>
              </thead>
              <tbody>
                {celulas.map((c) => (
                  <tr key={c.lida.id} className="border-b last:border-b-0 align-top">
                    <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{c.lida.pagina}</td>
                    <td className="px-2 py-1.5">{`${c.turma}${c.turno ? ` · ${c.turno}` : ""}`}</td>
                    <td className="px-2 py-1.5">{c.atual.lesson.dia}</td>
                    <td className="px-2 py-1.5 tabular-nums">{`${c.atual.lesson.faixa}ª`}</td>
                    <td className="px-2 py-1.5 whitespace-normal">{lidoNaCelula(c.atual)}</td>
                    <td className="px-2 py-1.5 whitespace-normal text-muted-foreground">
                      {c.atual.corrigida ? <StatusChip tom="ok">corrigida</StatusChip> : c.lida.note || "célula sem disciplina"}
                    </td>
                    {onCorrigir ? (
                      <td className="px-2 py-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7"
                          aria-label={`Corrigir a célula da ${c.turma}, ${c.lida.lesson.dia}, ${c.lida.lesson.faixa}ª aula`}
                          onClick={() => onCorrigir(c)}
                        >
                          Corrigir
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {paginas.length ? (
        <div className="grid gap-1">
          <p className="text-sm font-medium">
            {paginas.length === 1 ? "1 página não reconhecida" : `${paginas.length} páginas não reconhecidas`}
          </p>
          <div className="overflow-hidden rounded-md border border-border">
            <table className="w-full text-[13px]" aria-label="Páginas não reconhecidas">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                  <th className="w-12 px-2 py-1.5">Pg</th>
                  <th className="w-40 px-2 py-1.5">Turma</th>
                  <th className="px-2 py-1.5">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {paginas.map((p, i) => (
                  <tr key={`${p.pagina}-${i}`} className="border-b last:border-b-0">
                    <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{p.pagina}</td>
                    <td className="px-2 py-1.5">{p.schoolClass || "—"}</td>
                    <td className="px-2 py-1.5 whitespace-normal">{p.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

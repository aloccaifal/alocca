"use client";

import { useState } from "react";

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
import { dias, type Dia } from "@/components/classes/detail-data";
import type { ConversionContext, ConvertedLesson } from "@/lib/official-schedule/converter";
import { type Correcao, correcaoDe, correcaoPronta, type GrupoCorrigido } from "@/lib/official-schedule/corrections";

const campo = "h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm";

/**
 * Corrige uma aula lida antes de gravar (RF023): a disciplina, o docente, o dia, a faixa de horário
 * e o laboratório. A célula da turma dividida mostra um grupo por laboratório ou por disciplina, cada
 * um com o seu docente (RF021): a pessoa corrige cada um, tira o que o leitor inventou e inclui o que
 * ele juntou. A correção fica na prévia e vai para o banco na confirmação, no lugar do que o leitor leu.
 */
export function LessonCorrectionDialog({
  aula,
  turma,
  faixas,
  onAplicar,
  onFechar,
}: {
  aula: ConvertedLesson;
  /** O código da turma, como a página do PDF o traz. */
  turma: string;
  /** As faixas do semestre, por turno. */
  faixas: ConversionContext["timeSlots"];
  onAplicar: (correcao: Correcao) => void;
  onFechar: () => void;
}) {
  const [correcao, setCorrecao] = useState<Correcao>(() => correcaoDe(aula));
  const doTurno = faixas[aula.lesson.turno] ?? [];
  // A faixa lida que o semestre não tem continua na lista: a pessoa vê o que veio e escolhe outra.
  const opcoesDeFaixa = doTurno.some((f) => f.periodo === aula.lesson.faixa)
    ? doTurno
    : [{ periodo: aula.lesson.faixa, horario: "não existe no semestre" }, ...doTurno];
  const faixaValida = doTurno.some((f) => f.periodo === correcao.faixa);
  const pronta = correcaoPronta(correcao) && faixaValida;
  const dividida = correcao.grupos.length > 1;

  function mudar<K extends "dia" | "faixa">(chave: K, valor: Correcao[K]) {
    setCorrecao((c) => ({ ...c, [chave]: valor }));
  }
  function mudarGrupo(i: number, chave: keyof GrupoCorrigido, valor: string) {
    setCorrecao((c) => ({ ...c, grupos: c.grupos.map((g, k) => (k === i ? { ...g, [chave]: valor } : g)) }));
  }
  function tirarGrupo(i: number) {
    setCorrecao((c) => ({ ...c, grupos: c.grupos.filter((_, k) => k !== i) }));
  }
  function incluirGrupo() {
    setCorrecao((c) => ({ ...c, grupos: [...c.grupos, { disciplina: "", docente: "", lab: "" }] }));
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Corrigir aula lida</DialogTitle>
          <DialogDescription>
            {`${turma} · página ${aula.pagina} · ${aula.lesson.dia}, ${aula.lesson.faixa}ª aula da ${aula.lesson.turno.toLowerCase()}. A correção vale só para esta importação e é gravada na confirmação.`}
          </DialogDescription>
        </DialogHeader>

        {aula.note ? <p className="text-xs text-muted-foreground">{`Lido no PDF: ${aula.note}`}</p> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="correcao-dia">Dia</Label>
            <select
              id="correcao-dia"
              className={campo}
              value={correcao.dia}
              onChange={(e) => mudar("dia", e.target.value as Dia)}
            >
              {dias.map((d) => (
                <option key={d} value={d}>
                  {`${d}-feira`}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="correcao-faixa">Faixa de horário</Label>
            <select
              id="correcao-faixa"
              className={campo}
              value={correcao.faixa}
              onChange={(e) => mudar("faixa", Number(e.target.value))}
            >
              {opcoesDeFaixa.map((f) => (
                <option key={f.periodo} value={f.periodo}>
                  {`${f.periodo}ª aula · ${f.horario}`}
                </option>
              ))}
            </select>
            {faixaValida ? null : (
              <span className="text-xs text-warning-foreground">
                {`A ${aula.lesson.turno.toLowerCase()} não tem essa faixa no semestre. Escolha outra.`}
              </span>
            )}
          </div>
        </div>

        <div className="grid max-h-[50vh] gap-3 overflow-y-auto">
          {correcao.grupos.map((grupo, i) => (
            <fieldset
              key={i}
              aria-label={dividida ? `Grupo ${i + 1}` : undefined}
              className={dividida ? "grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-2"}
            >
              {dividida ? (
                <legend className="px-1 text-xs font-medium">
                  {`Grupo ${i + 1}`}
                </legend>
              ) : null}
              <div className="grid gap-1.5">
                <Label htmlFor={`correcao-disciplina-${i}`}>Disciplina</Label>
                <Input
                  id={`correcao-disciplina-${i}`}
                  value={grupo.disciplina}
                  autoComplete="off"
                  onChange={(e) => mudarGrupo(i, "disciplina", e.target.value)}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`correcao-docente-${i}`}>Docente</Label>
                <Input
                  id={`correcao-docente-${i}`}
                  value={grupo.docente}
                  autoComplete="off"
                  onChange={(e) => mudarGrupo(i, "docente", e.target.value)}
                />
                <span className="text-xs text-muted-foreground">Separe os nomes com /.</span>
              </div>

              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor={`correcao-laboratorio-${i}`}>Laboratório</Label>
                <Input
                  id={`correcao-laboratorio-${i}`}
                  value={grupo.lab}
                  autoComplete="off"
                  onChange={(e) => mudarGrupo(i, "lab", e.target.value)}
                />
                <span className="text-xs text-muted-foreground">
                  Como o horário escreve o laboratório. Em branco, a aula fica na sala de referência.
                </span>
              </div>

              {dividida ? (
                <div className="sm:col-span-2">
                  <Button type="button" variant="ghost" size="sm" className="h-7" onClick={() => tirarGrupo(i)}>
                    {`Tirar o grupo ${i + 1}`}
                  </Button>
                </div>
              ) : null}
            </fieldset>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={incluirGrupo}>
            Incluir grupo
          </Button>
          <span className="text-xs text-muted-foreground">
            Turma dividida na faixa: um grupo por laboratório ou por disciplina, cada um com o seu docente.
          </span>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!pronta} onClick={() => onAplicar(correcao)}>
            Aplicar à prévia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

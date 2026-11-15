"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "cn";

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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useSalas } from "../registry/registry-store";
import { chaveFaixa, conferirAula, type PropostaAula } from "./lesson-editor";
import { dias, docentePorDisciplina, horariosPorTurno } from "./detail-data";
import type { Dia } from "./detail-data";
import type { AulaGrade } from "./detail-logic";
import { excluirAula, salvarAula } from "./store";
import { ordemTurno, type Turma, type Turno } from "./classes-data";

/**
 * Diálogo de uma aula da grade: inclui, altera e exclui (RN03). É o único jeito
 * de escrever na grade nesta tela, e ele existe porque a grade é editável — não
 * um cartaz para olhar. A conferência roda a cada mudança: a pessoa lê o que a
 * aula dela vai ser antes de salvar, não depois de dar errado.
 */

/** O que a célula clicada diz sobre a aula que ela guarda. */
function propostaDe(aula: AulaGrade | null, turma: Turma): PropostaAula {
  if (!aula)
    return {
      disciplina: "",
      docente: "",
      alunos: null,
      local: "referencia",
      turno: turma.turno,
      dia: dias[0],
      faixas: [],
    }

  const vaga = aula.tipo === "vaga"
  return {
    disciplina: vaga ? "" : aula.disciplina,
    docente: vaga
      ? ""
      : aula.docente ?? docentePorDisciplina[aula.disciplina] ?? "",
    alunos: null,
    local:
      aula.tipo === "fora"
        ? "fora"
        : aula.tipo === "laboratorio"
          ? aula.sala ?? "referencia"
          : "referencia",
    turno: turma.turno,
    dia: aula.dia,
    faixas: [aula.periodo],
  }
}

function FieldSelect({
  rotulo,
  valor,
  opcoes,
  onChange,
  desabilitado = false,
}: {
  rotulo: string
  valor: string
  opcoes: { valor: string; rotulo: string }[]
  onChange: (valor: string) => void
  desabilitado?: boolean
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{rotulo}</Label>
      <Select value={valor} onValueChange={onChange} disabled={desabilitado}>
        <SelectTrigger aria-label={rotulo} className="bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function LessonDialog({
  turma,
  turmas,
  aula,
  disciplinas,
  onFechar,
}: {
  turma: Turma
  /** As turmas da aba: é nelas que a sala de referência está tomada ou livre. */
  turmas: Turma[]
  /** A faixa clicada. null = "Incluir aula" sem faixa escolhida ainda. */
  aula: AulaGrade | null
  /** Disciplinas que a turma já tem — a pessoa pode escolher ou escrever outra. */
  disciplinas: string[]
  onFechar: () => void
}) {
  const laboratorios = useSalas().filter(
    (s) => s.tipo === "Laboratório" && s.situacao === "Ativa",
  )
  const [proposta, setProposta] = useState<PropostaAula>(() =>
    propostaDe(aula, turma),
  );

  /*
    A aula em edição já tem a sua faixa: ela não é conflito consigo mesma. Uma
    faixa vaga clicada não é edição — a aula ainda não existe lá.
  */
  const substituindo =
    aula && aula.tipo !== "vaga" ? chaveFaixa(aula.dia, aula.periodo) : undefined;
  const conferida = { ...proposta, substituindo };
  const { bloqueio, aviso } = conferirAula({ turma, turmas, proposta: conferida });

  function mudar<K extends keyof PropostaAula>(campo: K, valor: PropostaAula[K]) {
    setProposta((p) => ({ ...p, [campo]: valor }));
  }

  function salvar() {
    if (salvarAula(turma.id, conferida)) onFechar();
  }

  function excluir() {
    if (aula && excluirAula(turma.id, chaveFaixa(aula.dia, aula.periodo))) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {aula && aula.tipo !== "vaga"
              ? `Aula de ${aula.disciplina}`
              : `Incluir aula na ${turma.codigo}`}
          </DialogTitle>
          <DialogDescription>
            {aula
              ? `${turma.codigo} · ${aula.dia.toLowerCase()}-feira, ${aula.periodo}ª aula da ${turma.turno.toLowerCase()}`
              : "A aula entra na grade da turma e recebe a sala de referência, exceto em laboratório ou fora da sala."}
          </DialogDescription>
        </DialogHeader>

        <datalist id="disciplinas-da-turma">
          {disciplinas.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="aula-disciplina">Disciplina</Label>
            <Input
              id="aula-disciplina"
              list="disciplinas-da-turma"
              value={proposta.disciplina}
              placeholder="Escolha ou digite"
              autoComplete="off"
              onChange={(e) => mudar("disciplina", e.target.value)}
            />
            <span className="text-xs text-muted-foreground">
              Uma disciplina nova passa a fazer parte da turma (RN02).
            </span>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="aula-docente">
              Docente <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Input
              id="aula-docente"
              value={proposta.docente}
              onChange={(e) => mudar("docente", e.target.value)}
            />
          </div>

          <FieldSelect
            rotulo="Turno"
            valor={proposta.turno}
            desabilitado={Boolean(substituindo)}
            opcoes={ordemTurno.map((t: Turno) => ({
              valor: t,
              rotulo: `${t} — ${t === turma.turno ? "turno da turma" : "contraturno"}`,
            }))}
            /*
              Trocar de turno muda quantas faixas há na semana: as escolhidas no
              turno anterior não significam nada no novo.
            */
            onChange={(t) =>
              setProposta((p) => ({ ...p, turno: t as Turno, faixas: [] }))
            }
          />

          <FieldSelect
            rotulo="Dia"
            valor={proposta.dia}
            opcoes={dias.map((d) => ({ valor: d, rotulo: `${d}-feira` }))}
            onChange={(d) => mudar("dia", d as Dia)}
          />

          <FieldSelect
            rotulo="Onde ocorre"
            valor={proposta.local}
            opcoes={[
              {
                valor: "referencia",
                rotulo: `Na sala de referência${
                  turma.sala ? ` (${turma.sala})` : " (a turma ainda não tem)"
                }`,
              },
              { valor: "fora", rotulo: "Fora da sala (ex.: Educação Física)" },
              ...laboratorios.map((s) => ({
                valor: s.codigo,
                rotulo: `Laboratório ${s.codigo} · ${s.cadeiras ?? "?"} cadeiras`,
              })),
            ]}
            onChange={(local) => mudar("local", local)}
          />

          <div className="grid gap-1.5">
            <Label htmlFor="aula-alunos">
              Quantidade de alunos da disciplina{" "}
              <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Input
              id="aula-alunos"
              type="number"
              min={1}
              value={proposta.alunos ?? ""}
              onChange={(e) =>
                mudar(
                  "alunos",
                  e.target.value === "" ? null : Number(e.target.value),
                )
              }
            />
            <span className="text-xs text-muted-foreground">
              Só quando difere da quantidade da turma.
            </span>
          </div>
        </div>

        <div>
          <span className="text-[13px] font-semibold text-foreground">
            Faixas de horário
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {horariosPorTurno[proposta.turno].map((faixa) => {
              const marcada = proposta.faixas.includes(faixa.periodo);
              return (
                <button
                  key={faixa.periodo}
                  type="button"
                  aria-pressed={marcada}
                  disabled={Boolean(substituindo)}
                  onClick={() =>
                    setProposta((p) => ({
                      ...p,
                      faixas: marcada
                        ? p.faixas.filter((f) => f !== faixa.periodo)
                        : [...p.faixas, faixa.periodo].sort((a, b) => a - b),
                    }))
                  }
                  className={cn(
                    "rounded-full border px-3 py-1 text-[12.5px] font-semibold",
                    marcada
                      ? "border-transparent bg-primary text-primary-foreground"
                      : "border-border bg-background hover:bg-secondary",
                    substituindo && "opacity-60",
                  )}
                >
                  {faixa.periodo}ª · {faixa.horario}
                </button>
              );
            })}
          </div>
        </div>

        {/*
          O que a conferência descobriu, escrito antes de salvar: o que impede, e
          o que a aula vai ser (sem sala, ou sem sala de referência ainda).
        */}
        {bloqueio ? (
          <p className="rounded-[10px] border border-destructive-border bg-destructive-bg px-3 py-2 text-[13px] text-destructive">
            {bloqueio}
          </p>
        ) : aviso ? (
          <p className="rounded-[10px] border border-info-border bg-info-bg px-3 py-2 text-[13px] text-info">
            {aviso}
          </p>
        ) : null}

        <DialogFooter>
          {aula && aula.tipo !== "vaga" ? (
            <Button
              type="button"
              variant="outline"
              className="me-auto text-destructive"
              onClick={excluir}
            >
              <Trash2 className="size-4" />
              Excluir aula
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" onClick={salvar} disabled={Boolean(bloqueio)}>
            {aula && aula.tipo !== "vaga" ? "Salvar" : "Incluir aula"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

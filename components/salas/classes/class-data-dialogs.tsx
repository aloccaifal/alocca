"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";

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

import { salaAtual, useSalas } from "../registry/registry-store";
import { gradeDaTurma } from "./detail-logic";
import {
  ajustarSalaDaDisciplina,
  alterarDisciplina,
  definirEstimativa,
  excluirDisciplina,
} from "./store";
import type { Turma } from "./classes-data";

/**
 * Os três diálogos que escrevem no que a turma é: quantos alunos ela tem, que
 * sala uma disciplina usa, e o que a disciplina se chama. Cada um guarda um dado
 * que já existe na loja da aba — nada aqui pede um serviço que não existe.
 */

/** Vale para todas as aulas da disciplina, não só a faixa escolhida. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[10px] border border-warning-border bg-warning-bg px-3 py-2 text-[13px] text-warning">
      {children}
    </p>
  )
}

export function EstimateDialog({
  turma,
  onFechar,
}: {
  turma: Turma
  onFechar: () => void
}) {
  const [alunos, setAlunos] = useState(String(turma.alunos ?? ""))
  const invalida = !(Number(alunos) > 0)

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Estimativa de alunos da {turma.codigo}</DialogTitle>
          <DialogDescription>
            Quantos alunos a turma deve ter no semestre. É o número que a sala de
            referência precisa sentar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-1.5">
          <Label htmlFor="estimativa-alunos">Estimativa de alunos</Label>
          <Input
            id="estimativa-alunos"
            type="number"
            min={1}
            value={alunos}
            onChange={(e) => setAlunos(e.target.value)}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={invalida}
            onClick={() => {
              if (definirEstimativa(turma.id, Number(alunos))) onFechar()
            }}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Sala só desta disciplina. A sala de referência continua a resposta padrão:
 * escolher de novo a sala da turma é o que desfaz o ajuste.
 */
export function RoomAdjustDialog({
  turma,
  disciplina,
  onFechar,
}: {
  turma: Turma
  disciplina: string
  onFechar: () => void
}) {
  const [sala, setSala] = useState(turma.ajustes?.[disciplina] ?? "referencia")
  const [alunos, setAlunos] = useState(
    turma.qtdDisciplina?.[disciplina] != null
      ? String(turma.qtdDisciplina[disciplina])
      : "",
  )

  const quantidade = alunos === "" ? (turma.alunos ?? 0) : Number(alunos)
  const salas = useSalas();
  const cadeiras = sala === "referencia" ? undefined : salaAtual(sala)?.cadeiras
  const acima = cadeiras != null && quantidade > cadeiras

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Ajustar sala de {disciplina}</DialogTitle>
          <DialogDescription>
            {turma.codigo} · o ajuste vale para todas as aulas da disciplina e
            prevalece mesmo se a sala de referência mudar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="ajuste-alunos">Quantidade de alunos da disciplina</Label>
            <Input
              id="ajuste-alunos"
              type="number"
              min={1}
              value={alunos}
              placeholder={turma.alunos != null ? String(turma.alunos) : ""}
              onChange={(e) => setAlunos(e.target.value)}
            />
            <span className="text-xs text-muted-foreground">
              Só quando difere da quantidade da turma.
            </span>
          </div>

          <div className="grid gap-1.5">
            <Label>Sala</Label>
            <Select value={sala} onValueChange={setSala}>
              <SelectTrigger aria-label="Sala" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="referencia">
                  Sala de referência{turma.sala ? ` (${turma.sala})` : ""}
                </SelectItem>
                {salas
                  .filter(
                    (s) =>
                      s.situacao === "Ativa" &&
                      s.tipo === "Sala convencional" &&
                      s.codigo !== turma.sala,
                  )
                  .map((s) => (
                    <SelectItem key={s.codigo} value={s.codigo}>
                      {s.codigo} · {s.cadeiras ?? "?"} cadeiras
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {acima ? (
          <Notice>
            {quantidade} alunos para {cadeiras} cadeiras. Ao salvar, a aula passa a
            constar acima da capacidade.
          </Notice>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (
                ajustarSalaDaDisciplina(turma.id, disciplina, {
                  sala,
                  alunos: alunos === "" ? null : Number(alunos),
                })
              )
                onFechar()
            }}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * O que a disciplina é: nome e docente. Renomear vale para todas as faixas dela;
 * excluir libera cada faixa, que volta a ser aula vaga.
 */
export function SubjectDialog({
  turma,
  disciplina,
  docente,
  onFechar,
}: {
  turma: Turma
  disciplina: string
  docente: string
  onFechar: () => void
}) {
  const [nome, setNome] = useState(disciplina)
  const [prof, setProf] = useState(docente)

  const novo = nome.trim()
  const duplicada =
    novo !== disciplina &&
    gradeDaTurma(turma).some(
      (a) => a.tipo !== "vaga" && a.disciplina.toLowerCase() === novo.toLowerCase(),
    )

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{disciplina}</DialogTitle>
          <DialogDescription>
            {turma.codigo} · o nome e o docente valem para todas as aulas da
            disciplina na semana.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="disciplina-nome">Nome da disciplina</Label>
            <Input
              id="disciplina-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="disciplina-docente">Docente</Label>
            <Input
              id="disciplina-docente"
              value={prof}
              onChange={(e) => setProf(e.target.value)}
            />
          </div>
        </div>

        {duplicada ? (
          <p className="rounded-[10px] border border-destructive-border bg-destructive-bg px-3 py-2 text-[13px] text-destructive">
            A turma já tem a disciplina {novo}. Duas disciplinas não podem ocupar o
            mesmo nome.
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="me-auto text-destructive"
            onClick={() => {
              if (excluirDisciplina(turma.id, disciplina)) onFechar()
            }}
          >
            <Trash2 className="size-4" />
            Excluir disciplina
          </Button>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!novo || duplicada}
            onClick={() => {
              if (alterarDisciplina(turma.id, disciplina, { nome: novo, docente: prof }))
                onFechar()
            }}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

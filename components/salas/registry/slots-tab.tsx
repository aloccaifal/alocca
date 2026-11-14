"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { Notice } from "@/components/salas/notice";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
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

import { horariosPorTurno } from "../classes/detail-data";
import { ordemTurno, type Turno } from "../classes/classes-data";

import { explicacoesCadastro } from "./registry-data";
import { salvarFaixas, useFaixasPreparacao } from "./registry-store";

/**
 * Turnos e faixas de horário. O semestre de trabalho não se edita: as aulas e as
 * reservas já registradas apontam para essas faixas. A edição vale para o semestre
 * em preparação, que é o próximo a entrar em vigor.
 */
export function SlotsTab() {
  const faixasPreparacao = useFaixasPreparacao();
  const [edicao, setEdicao] = useState<Turno | null>(null);

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Turnos e faixas de horário"
          descricao="A hora de início de cada aula do turno."
          info={{ assunto: "faixas de horário", texto: explicacoesCadastro.faixas }}
        />
        <div className="grid gap-5 px-5 py-4 lg:grid-cols-3">
          {ordemTurno.map((turno) => (
            <div key={turno}>
              <div className="flex items-center justify-between gap-2">
                <b className="text-[12px] tracking-[0.08em] text-primary uppercase">{turno}</b>
                <Button type="button" variant="outline" size="sm" onClick={() => setEdicao(turno)}>
                  Editar
                </Button>
              </div>
              <p className="mt-2 text-[12.5px] text-muted-foreground">2026.1 (semestre de trabalho)</p>
              <ul className="mt-1 grid gap-0.5 text-[13.5px]">
                {horariosPorTurno[turno].map((faixa) => (
                  <li key={faixa.periodo}>
                    <span className="text-muted-foreground">{faixa.periodo}ª aula</span>{" "}
                    <span className="font-mono">{faixa.horario}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12.5px] text-muted-foreground">2026.2 (em preparação)</p>
              <ul className="mt-1 grid gap-0.5 text-[13.5px]">
                {faixasPreparacao[turno].map((faixa) => {
                  const mudou =
                    horariosPorTurno[turno][faixa.periodo - 1]?.horario !== faixa.horario;
                  return (
                    <li key={faixa.periodo}>
                      <span className="text-muted-foreground">{faixa.periodo}ª aula</span>{" "}
                      <span className="font-mono">{faixa.horario}</span>
                      {mudou ? <span className="ml-1 text-[11.5px] text-warning">muda</span> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="px-5 pb-5">
          <Notice tom="info" titulo="Por que o semestre de trabalho não muda">
            {explicacoesCadastro.faixas}
          </Notice>
        </div>
      </SectionCard>

      {edicao ? <SlotsDialog turno={edicao} onFechar={() => setEdicao(null)} /> : null}
    </>
  );
}

function SlotsDialog({ turno, onFechar }: { turno: Turno; onFechar: () => void }) {
  const atuais = useFaixasPreparacao()[turno];
  const [horarios, setHorarios] = useState<string[]>(() => atuais.map((f) => f.horario));
  const [erro, setErro] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Faixas de horário da {turno.toLowerCase()}</DialogTitle>
          <DialogDescription>Valem a partir de 2026.2, o semestre em preparação.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          {horarios.map((horario, i) => (
            <div key={i} className="flex items-end gap-2">
              <span className="w-[64px] text-[13px] font-semibold">{i + 1}ª aula</span>
              <div className="grid flex-1 gap-1.5">
                <Label htmlFor={`faixa-${i}`} className="text-[12px]">
                  Início
                </Label>
                <Input
                  id={`faixa-${i}`}
                  value={horario}
                  placeholder="7h00"
                  onChange={(e) =>
                    setHorarios((atual) => atual.map((h, k) => (k === i ? e.target.value : h)))
                  }
                />
              </div>
              {horarios.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setHorarios((atual) => atual.filter((_, k) => k !== i))}
                >
                  Remover
                </Button>
              ) : null}
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => setHorarios((atual) => [...atual, ""])}
          >
            <Plus />
            Incluir faixa de horário
          </Button>

          {erro ? (
            <Notice tom="critico" titulo="Não deu para salvar.">
              {erro}
            </Notice>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => {
              const resultado = salvarFaixas(turno, horarios);
              if (!resultado.ok) {
                setErro(resultado.motivo);
                return;
              }
              onFechar();
            }}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

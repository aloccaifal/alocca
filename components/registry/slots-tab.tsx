"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { cadastros } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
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
import type { Resultado } from "@/lib/server/resultado";

import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { explicacoesCadastro } from "./registry-data";

type Turno = cadastros.TurnoComFaixas;

export type AcoesDeFaixas = {
  salvarFaixasPadrao: (pedido: cadastros.SalvarFaixasPadrao) => Promise<Resultado<cadastros.TurnoComFaixas>>;
};

/**
 * As faixas de horário padrão da instituição (UC04). Mudar o padrão vale para o semestre de trabalho e os
 * seguintes; os semestres encerrados guardam os horários que tinham.
 */
export function SlotsTab({ turnos, acoes }: { turnos: Turno[]; acoes: AcoesDeFaixas }) {
  const [edicao, setEdicao] = useState<Turno | null>(null);

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Turnos e faixas de horário"
          descricao="O início e o fim de cada aula do turno."
          info={{ assunto: "faixas de horário", texto: explicacoesCadastro.faixas }}
        />
        <div className="grid gap-5 px-6 py-5 lg:grid-cols-3">
          {turnos.map((turno) => (
            <div key={turno.id}>
              <div className="flex items-center justify-between gap-2">
                <b className="text-[12px] tracking-[0.08em] text-primary uppercase">{turno.nome}</b>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Editar a ${turno.nome.toLowerCase()}`}
                  onClick={() => setEdicao(turno)}
                >
                  Editar
                </Button>
              </div>
              <ListaDeFaixas faixas={turno.faixas} />
            </div>
          ))}
        </div>
        <div className="px-6 pb-5">
          <Notice tom="info" titulo="Onde as faixas valem">
            {explicacoesCadastro.faixas}
          </Notice>
        </div>
      </SectionCard>

      {edicao ? <SlotsDialog turno={edicao} acoes={acoes} onFechar={() => setEdicao(null)} /> : null}
    </>
  );
}

function ListaDeFaixas({ faixas }: { faixas: cadastros.FaixaDoTurno[] }) {
  if (faixas.length === 0) return <p className="mt-2 text-[13px] text-muted-foreground">Nenhuma faixa de horário.</p>;
  return (
    <ul className="mt-2 grid gap-0.5 text-[13.5px]">
      {faixas.map((f) => (
        <li key={f.ordem}>
          <span className="text-muted-foreground">{f.ordem}ª aula</span>{" "}
          <span className="font-mono">
            {f.inicio}–{f.fim}
          </span>
        </li>
      ))}
    </ul>
  );
}

function SlotsDialog({ turno, acoes, onFechar }: { turno: Turno; acoes: AcoesDeFaixas; onFechar: () => void }) {
  const { gravando, recusa, gravar } = useGravacao();
  const [faixas, setFaixas] = useState(() => turno.faixas.map(({ inicio, fim }) => ({ inicio, fim })));
  const mudar = (i: number, campo: "inicio" | "fim", valor: string) =>
    setFaixas((atual) => atual.map((f, k) => (k === i ? { ...f, [campo]: valor } : f)));

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Faixas de horário da {turno.nome.toLowerCase()}</DialogTitle>
          <DialogDescription>Valem para o semestre de trabalho e os seguintes.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {faixas.map((f, i) => (
            <div key={i} className="flex items-end gap-2">
              <span className="w-[64px] pb-2 text-[13px] font-semibold">{i + 1}ª aula</span>
              <Input aria-label={`Início da ${i + 1}ª aula`} type="time" value={f.inicio} onChange={(e) => mudar(i, "inicio", e.target.value)} />
              <Input aria-label={`Fim da ${i + 1}ª aula`} type="time" value={f.fim} onChange={(e) => mudar(i, "fim", e.target.value)} />
              {/* Só a última sai: as faixas são gravadas pela ordem, e tirar uma do meio mudaria o horário das aulas seguintes. */}
              {faixas.length > 1 && i === faixas.length - 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remover a ${i + 1}ª aula`}
                  onClick={() => setFaixas((atual) => atual.slice(0, -1))}
                >
                  Remover
                </Button>
              ) : null}
            </div>
          ))}
          {faixas.length < 8 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() => setFaixas((atual) => [...atual, { inicio: "", fim: "" }])}
            >
              <Plus />
              Incluir faixa de horário
            </Button>
          ) : null}
          {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={gravando}
            onClick={async () => {
              const r = await gravar(() => acoes.salvarFaixasPadrao({ turnoId: turno.id, faixas }));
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

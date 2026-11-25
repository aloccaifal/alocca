"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { cadastros, semestres } from "@aloca/contracts";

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

export type FaixasDoSemestre = {
  semestre: { id: number; codigo: string; situacao: semestres.Situacao };
  turnos: Turno[];
};

export type AcoesDeFaixas = {
  salvarFaixas: (pedido: cadastros.SalvarFaixas) => Promise<Resultado<cadastros.TurnoComFaixas>>;
};

const ROTULO: Record<semestres.Situacao, string> = {
  de_trabalho: "semestre de trabalho",
  em_preparacao: "em preparação",
  encerrado: "encerrado",
};

/**
 * Os turnos e as faixas de horário do banco (UC04): as do semestre de trabalho, que não mudam (as aulas
 * já estão nelas), e as do semestre em preparação, que é onde se muda.
 */
export function SlotsTab({ faixas, acoes }: { faixas: FaixasDoSemestre[]; acoes: AcoesDeFaixas }) {
  const [edicao, setEdicao] = useState<Turno | null>(null);
  const trabalho = faixas.find((f) => f.semestre.situacao === "de_trabalho");
  const preparacao = faixas.find((f) => f.semestre.situacao === "em_preparacao");
  const turnos = (preparacao ?? trabalho)?.turnos ?? [];

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Turnos e faixas de horário"
          descricao="O início e o fim de cada aula do turno."
          info={{ assunto: "faixas de horário", texto: explicacoesCadastro.faixas }}
        />
        <div className="grid gap-5 px-6 py-5 lg:grid-cols-3">
          {turnos.map((turno) => {
            const doTrabalho = trabalho?.turnos.find((t) => t.id === turno.id);
            const daPreparacao = preparacao?.turnos.find((t) => t.id === turno.id);
            return (
              <div key={turno.id}>
                <div className="flex items-center justify-between gap-2">
                  <b className="text-[12px] tracking-[0.08em] text-primary uppercase">{turno.nome}</b>
                  {preparacao ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Editar a ${turno.nome.toLowerCase()}`}
                      onClick={() => setEdicao(daPreparacao ?? turno)}
                    >
                      Editar
                    </Button>
                  ) : null}
                </div>
                {trabalho ? (
                  <ListaDeFaixas titulo={`${trabalho.semestre.codigo} (${ROTULO.de_trabalho})`} faixas={doTrabalho?.faixas ?? []} />
                ) : null}
                {preparacao ? (
                  <ListaDeFaixas
                    titulo={`${preparacao.semestre.codigo} (${ROTULO.em_preparacao})`}
                    faixas={daPreparacao?.faixas ?? []}
                    comparadas={doTrabalho?.faixas}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
        {turnos.length === 0 ? <p className="px-6 pb-5 text-sm text-muted-foreground">Nenhum semestre com faixas de horário.</p> : null}
        <div className="px-6 pb-5">
          {preparacao ? (
            <Notice tom="info" titulo="Por que o semestre de trabalho não muda">
              {explicacoesCadastro.faixas}
            </Notice>
          ) : (
            <Notice tom="atencao" titulo="Não há semestre em preparação.">
              As faixas do semestre de trabalho não mudam: as aulas já estão nelas. Crie o próximo semestre em Semestres para mudar
              as faixas dele.
            </Notice>
          )}
        </div>
      </SectionCard>

      {edicao && preparacao ? (
        <SlotsDialog turno={edicao} semestre={preparacao.semestre} acoes={acoes} onFechar={() => setEdicao(null)} />
      ) : null}
    </>
  );
}

function ListaDeFaixas({
  titulo,
  faixas,
  comparadas,
}: {
  titulo: string;
  faixas: cadastros.FaixaDoTurno[];
  /** As do semestre de trabalho: a faixa diferente é marcada. */
  comparadas?: cadastros.FaixaDoTurno[];
}) {
  return (
    <>
      <p className="mt-2 text-[12.5px] text-muted-foreground">{titulo}</p>
      <ul className="mt-1 grid gap-0.5 text-[13.5px]">
        {faixas.map((f) => {
          const antes = comparadas?.find((c) => c.ordem === f.ordem);
          const mudou = comparadas !== undefined && (!antes || antes.inicio !== f.inicio || antes.fim !== f.fim);
          return (
            <li key={f.ordem}>
              <span className="text-muted-foreground">{f.ordem}ª aula</span>{" "}
              <span className="font-mono">
                {f.inicio}–{f.fim}
              </span>
              {mudou ? <span className="ml-1 text-[11.5px] text-warning">muda</span> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function SlotsDialog({
  turno,
  semestre,
  acoes,
  onFechar,
}: {
  turno: Turno;
  semestre: { id: number; codigo: string };
  acoes: AcoesDeFaixas;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [faixas, setFaixas] = useState(() => turno.faixas.map(({ inicio, fim }) => ({ inicio, fim })));
  const mudar = (i: number, campo: "inicio" | "fim", valor: string) =>
    setFaixas((atual) => atual.map((f, k) => (k === i ? { ...f, [campo]: valor } : f)));

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Faixas de horário da {turno.nome.toLowerCase()}</DialogTitle>
          <DialogDescription>Valem em {semestre.codigo}, o semestre em preparação.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {faixas.map((f, i) => (
            <div key={i} className="flex items-end gap-2">
              <span className="w-[64px] pb-2 text-[13px] font-semibold">{i + 1}ª aula</span>
              <Input aria-label={`Início da ${i + 1}ª aula`} type="time" value={f.inicio} onChange={(e) => mudar(i, "inicio", e.target.value)} />
              <Input aria-label={`Fim da ${i + 1}ª aula`} type="time" value={f.fim} onChange={(e) => mudar(i, "fim", e.target.value)} />
              {faixas.length > 1 ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setFaixas((atual) => atual.filter((_, k) => k !== i))}>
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
              const r = await gravar(() => acoes.salvarFaixas({ semestreId: semestre.id, turnoId: turno.id, faixas }));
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

"use client";

import { useMemo, useState } from "react";

import { Notice } from "@/components/salas/notice";
import { StatusChip } from "@/components/salas/status-chip";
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
import { Label } from "@/components/ui/label";
import { cn } from "cn";

import { defeitosDaSala } from "../allocation/logic";
import { useTurmas } from "../classes/store";
import { useCatalogo, useDisciplinasFora, useSalas } from "../registry/registry-store";
import { useDestinacoes, useUsosFixos } from "../uses/uses-store";

import {
  explicacoesSemestres,
  gruposHeranca,
  type GrupoHeranca,
  type Semestre,
} from "./semester-data";
import { registrosHerdaveis, revisarHeranca, type RegistroHerdado } from "./semester-logic";
import { confirmarPreparacao } from "./semester-store";

/**
 * Preparar o semestre que vem: o que já estava certo no semestre anterior entra, e
 * o que não pode entrar fica de fora com o motivo escrito. Nada é escolhido por
 * você — cada registro aparece marcado, e desmarcar é seu.
 */
export function PreparationDialog({
  destino,
  origem,
  mesmoAnoLetivo,
  onFechar,
}: {
  destino: Semestre
  origem: string | null
  mesmoAnoLetivo: boolean
  onFechar: () => void
}) {
  const turmas = useTurmas();
  const salas = useSalas();
  const usos = useUsosFixos();
  const destinacoes = useDestinacoes();
  const disciplinasFora = useDisciplinasFora();
  const catalogo = useCatalogo();

  const registros = useMemo(
    () =>
      registrosHerdaveis({
        turmas,
        salas,
        usos,
        destinacoes,
        disciplinasFora,
        mesmoAnoLetivo,
      }),
    [turmas, salas, usos, destinacoes, disciplinasFora, mesmoAnoLetivo],
  );

  const [etapa, setEtapa] = useState<0 | 1>(0);
  const [desmarcados, setDesmarcados] = useState<Record<string, boolean>>({});
  const [erro, setErro] = useState<string | null>(null);

  const selecionados = useMemo(
    () =>
      gruposHeranca.flatMap((g) =>
        registros[g.chave].filter((r) => !desmarcados[`${g.chave}|${r.detalhe}`]),
      ),
    [registros, desmarcados],
  );

  const revisao = revisarHeranca(selecionados, { inicio: destino.inicio, fim: destino.fim, salas });
  const total = Object.values(registros).reduce((n, lista) => n + lista.length, 0);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Preparar {destino.codigo}
            {etapa === 0 ? " · o que herdar" : " · revisão"}
          </DialogTitle>
          <DialogDescription>
            {origem
              ? `Do semestre ${origem} para ${destino.codigo}, de ${destino.inicio} a ${destino.fim}.`
              : `Nenhum semestre anterior cadastrado: nada a herdar, só conferir o que já existe.`}
          </DialogDescription>
        </DialogHeader>

        {etapa === 0 ? (
          <div className="grid gap-5">
            <Notice tom="info" titulo="Nada entra sozinho.">
              {explicacoesSemestres.heranca}
            </Notice>
            {total === 0 ? (
              <Notice tom="info" titulo="Nada para herdar">
                O semestre anterior não tem salas de referência, usos fixos, destinações,
                disciplinas fora da sala ou vistorias registradas.
              </Notice>
            ) : (
              gruposHeranca.map((grupo) => (
                <div key={grupo.chave}>
                  <b className="text-[12px] tracking-[0.08em] text-primary uppercase">
                    {grupo.rotulo}
                  </b>
                  {registros[grupo.chave].length === 0 ? (
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      {grupo.chave === "turmas" && !mesmoAnoLetivo
                        ? "Os dois semestres não formam o ano letivo do técnico: a sala de referência não passa adiante."
                        : "Nenhum registro."}
                    </p>
                  ) : (
                    <ul className="mt-1 grid gap-1">
                      {registros[grupo.chave].map((r) => (
                        <li key={`${grupo.chave}|${r.detalhe}`} className="flex items-center gap-2.5">
                          <Checkbox
                            id={`her-${grupo.chave}-${r.detalhe}`}
                            checked={!desmarcados[`${grupo.chave}|${r.detalhe}`]}
                            onCheckedChange={(marcado) =>
                              setDesmarcados((atual) => ({
                                ...atual,
                                [`${grupo.chave}|${r.detalhe}`]: marcado !== true,
                              }))
                            }
                          />
                          <Label htmlFor={`her-${grupo.chave}-${r.detalhe}`} className="text-[13px] font-normal">
                            {r.detalhe}
                          </Label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            <Notice tom={revisao.recusas.length ? "atencao" : "ok"} titulo={`${revisao.aceitos.length} registros entram no ${destino.codigo}.`}>
              {revisao.recusas.length
                ? `${revisao.recusas.length} ${revisao.recusas.length === 1 ? "registro fica de fora" : "registros ficam de fora"} — a lista está abaixo.`
                : "Nada ficou de fora."}
            </Notice>

            {revisao.recusas.length ? (
              <ul className="grid gap-1 rounded-xl border border-border px-4 py-3 text-[13px]">
                {revisao.recusas.map((r) => (
                  <li key={r.registro} className="flex flex-wrap justify-between gap-2">
                    <span>{r.registro}</span>
                    <span className="text-muted-foreground">{r.motivo}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="grid gap-1 text-[13px] text-muted-foreground">
              <span>
                {catalogo.filter((i) => i.ativo).length} itens no catálogo de vistoria ·{" "}
                {salas.filter((s) => defeitosDaSala(s).length).length} salas com item com defeito
              </span>
            </div>
          </div>
        )}

        {erro ? (
          <Notice tom="critico" titulo="A preparação não foi confirmada.">
            {erro}
          </Notice>
        ) : null}

        <DialogFooter>
          {etapa === 1 ? (
            <Button type="button" variant="outline" onClick={() => setEtapa(0)}>
              Voltar
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={onFechar}>
              Cancelar
            </Button>
          )}
          {etapa === 0 ? (
            <Button type="button" onClick={() => setEtapa(1)}>
              Revisar
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => {
                const escolhas = gruposHeranca.reduce(
                  (acum, g) => ({
                    ...acum,
                    [g.chave]: revisao.aceitos
                      .filter((r: RegistroHerdado) => r.chave === g.chave)
                      .map((r) => r.detalhe),
                  }),
                  {} as Record<GrupoHeranca, string[]>,
                );
                const resultado = confirmarPreparacao(destino.codigo, {
                  origem: origem ?? "",
                  escolhas,
                  recusas: revisao.recusas,
                });
                if (!resultado.ok) {
                  setErro(resultado.motivo);
                  return;
                }
                onFechar();
              }}
            >
              Confirmar preparação
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Chip de contagem por grupo, usado na linha do semestre preparado. */
export function HerancaChip({ heranca }: { heranca: Semestre["heranca"] }) {
  if (!heranca) return null;
  const total = Object.values(heranca.escolhas).reduce((n, lista) => n + lista.length, 0);
  return (
    <span className={cn("inline-flex gap-1.5")}>
      <StatusChip tom="ok">
        {total} {total === 1 ? "registro herdado" : "registros herdados"}
      </StatusChip>
      {heranca.recusas.length ? (
        <StatusChip tom="atencao">{heranca.recusas.length} de fora</StatusChip>
      ) : null}
    </span>
  );
}

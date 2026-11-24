"use client";

import { useEffect, useState } from "react";
import { semestres } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Resultado } from "@/lib/server/resultado";

import { FALHA_AO_GRAVAR, Recusa, useGravacao } from "../classes/class-data-dialogs";
import { explicacoesSemestres } from "./semester-data";

export type AcoesDaHeranca = {
  previaDaHeranca: (semestreId: number) => Promise<Resultado<semestres.PreviaDaHeranca>>;
  herdar: (pedido: semestres.Herdar) => Promise<Resultado<semestres.ResultadoDaHeranca>>;
};

const total = (gravados: Record<semestres.GrupoDaHeranca, number>) => Object.values(gravados).reduce((a, b) => a + b, 0);

/**
 * A preparação do semestre (UC02; RF060, RF061): o serviço diz, registro por registro, o que o semestre
 * anterior deixa herdar. O que pode entrar sem aviso vem marcado; o que tem aviso (RN25) pede a escolha,
 * e escolher com o aviso à vista é a confirmação; o que não pode entrar fica de fora com o motivo.
 */
export function InheritanceDialog({
  semestre,
  acoes,
  onFechar,
}: {
  semestre: { id: number; codigo: string };
  acoes: AcoesDaHeranca;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [previa, setPrevia] = useState<{ dados: semestres.PreviaDaHeranca | null; motivo?: string } | null>(null);
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
  const [resultado, setResultado] = useState<semestres.ResultadoDaHeranca | null>(null);

  useEffect(() => {
    let vale = true;
    acoes
      .previaDaHeranca(semestre.id)
      .then((r) => {
        if (!vale) return;
        if (!r.ok) return setPrevia({ dados: null, motivo: r.motivo });
        setPrevia({ dados: r.dados });
        setEscolhidos(new Set(r.dados.registros.filter((x) => !x.motivo && !x.aviso).map((x) => x.chave)));
      })
      .catch((falha) => {
        console.error(falha);
        if (vale) setPrevia({ dados: null, motivo: FALHA_AO_GRAVAR });
      });
    return () => {
      vale = false;
    };
  }, [acoes, semestre.id]);

  const dados = previa?.dados ?? null;

  function alternar(chave: string) {
    setEscolhidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });
  }

  async function confirmar() {
    if (!dados) return;
    const lista = dados.registros.filter((r) => escolhidos.has(r.chave));
    const avisosVistos = Object.fromEntries(lista.filter((r) => r.aviso).map((r) => [r.chave, r.aviso as string]));
    const r = await gravar(() => acoes.herdar({ semestreId: semestre.id, escolhidos: lista.map((x) => x.chave), avisosVistos }));
    if (r.ok) setResultado(r.dados);
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Preparar {semestre.codigo}</DialogTitle>
          <DialogDescription>
            {dados ? `O que ${dados.origem.codigo} deixa herdar. ` : ""}
            {explicacoesSemestres.heranca}
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="grid gap-3">
            <Notice tom="ok" titulo={`${total(resultado.gravados) === 1 ? "1 registro herdado" : `${total(resultado.gravados)} registros herdados`} de ${dados?.origem.codigo}.`}>
              {semestres.GRUPOS_DA_HERANCA.filter((g) => resultado.gravados[g])
                .map((g) => `${semestres.ROTULO_DO_GRUPO_DA_HERANCA[g]}: ${resultado.gravados[g]}`)
                .join(" · ") || "Nada foi gravado."}
            </Notice>
            {resultado.recusas.length ? (
              <Notice tom="atencao" titulo="Ficaram de fora">
                <ul className="grid gap-0.5">
                  {resultado.recusas.map((r) => (
                    <li key={r.descricao}>
                      {r.descricao}: {r.motivo}
                    </li>
                  ))}
                </ul>
              </Notice>
            ) : null}
          </div>
        ) : !previa ? (
          <p className="text-sm text-muted-foreground">Lendo o semestre anterior…</p>
        ) : !dados ? (
          <Notice tom="critico" titulo="Não deu para preparar o semestre.">
            {previa.motivo}
          </Notice>
        ) : dados.registros.length === 0 ? (
          <p className="text-sm text-muted-foreground">O semestre anterior não tem nada para herdar.</p>
        ) : (
          <div className="grid max-h-[50vh] gap-4 overflow-y-auto">
            {semestres.GRUPOS_DA_HERANCA.map((grupo) => {
              const doGrupo = dados.registros.filter((r) => r.grupo === grupo);
              if (!doGrupo.length) return null;
              return (
                <fieldset key={grupo} className="grid gap-1.5">
                  <legend className="pb-1 text-[13px] font-semibold">{semestres.ROTULO_DO_GRUPO_DA_HERANCA[grupo]}</legend>
                  {doGrupo.map((r) => (
                    <label key={r.chave} className="flex items-start gap-2.5 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1"
                        aria-label={r.descricao}
                        checked={escolhidos.has(r.chave)}
                        disabled={Boolean(r.motivo)}
                        onChange={() => alternar(r.chave)}
                      />
                      <span className="grid">
                        <span className={r.motivo ? "text-muted-foreground line-through" : undefined}>{r.descricao}</span>
                        {r.motivo ? <span className="text-xs text-muted-foreground">{r.motivo}</span> : null}
                        {r.aviso ? <span className="text-xs text-warning">{r.aviso}</span> : null}
                      </span>
                    </label>
                  ))}
                </fieldset>
              );
            })}
          </div>
        )}

        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            {resultado ? "Fechar" : "Cancelar"}
          </Button>
          {!resultado && dados ? (
            <Button type="button" disabled={gravando || escolhidos.size === 0} onClick={() => void confirmar()}>
              Herdar {escolhidos.size === 1 ? "1 registro" : `${escolhidos.size} registros`}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

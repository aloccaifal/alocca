"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { semestres } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Resultado } from "@/lib/server/resultado";
import { cn } from "cn";

import { rotuloData } from "../calendar/calendar-logic";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";

type Grupo = semestres.GrupoDaHeranca;
type Registro = semestres.RegistroHerdavel;

export type AcoesDaPreparacao = {
  alterar: (pedido: semestres.AlterarSemestre) => Promise<Resultado<semestres.SemestreDaLista>>;
  herdar: (pedido: semestres.Herdar) => Promise<Resultado<semestres.ResultadoDaHeranca>>;
};

const ETAPAS = ["Dados do semestre", "Dados a herdar", "Revisão"] as const;
const GRUPOS = semestres.GRUPOS_DA_HERANCA;
const ROTULO = semestres.ROTULO_DO_GRUPO_DA_HERANCA;
/** No técnico, a sala de referência vale nos dois semestres do ano letivo (RN22): não se marca, só se revisa. */
const SEM_MARCAR: Grupo = "salas_de_referencia";

/**
 * A preparação do semestre, como no protótipo: as datas, o que herdar do semestre anterior categoria por
 * categoria e a revisão, com o que não pode entrar e por quê (UC02; RF060, RF061). O serviço disse, na
 * prévia, o motivo e o aviso de cada registro; escolher com o aviso à vista é a confirmação (RN25).
 */
export function PreparationWizard({
  destino,
  previa,
  acoes,
}: {
  destino: { id: number; codigo: string; inicio: string; fim: string; anoLetivo: string | null };
  previa: semestres.PreviaDaHeranca;
  acoes: AcoesDaPreparacao;
}) {
  const router = useRouter();
  const { gravando, recusa, gravar } = useGravacao();
  const [etapa, setEtapa] = useState(0);
  // Trocar a origem recarrega a prévia: até ela chegar, avançar ou confirmar usaria a origem anterior.
  const [trocandoOrigem, iniciarTroca] = useTransition();
  const [inicio, setInicio] = useState(destino.inicio);
  const [fim, setFim] = useState(destino.fim);
  const [erroDasDatas, setErroDasDatas] = useState<string | null>(null);
  const [ativa, setAtiva] = useState<Grupo>(GRUPOS[0]);
  // Tudo vem marcado, como no protótipo; o que não pode entrar aparece nas pendências da revisão.
  const [desmarcados, setDesmarcados] = useState<Set<string>>(new Set());

  const doGrupo = (g: Grupo) => previa.registros.filter((r) => r.grupo === g);
  const marcado = (r: Registro) => r.grupo === SEM_MARCAR || !desmarcados.has(r.chave);
  const selecionados = previa.registros.filter(marcado);
  const pendencias = selecionados.filter((r) => r.motivo);
  const aHerdar = selecionados.filter((r) => !r.motivo);

  function alternar(chaves: string[], marcar: boolean) {
    setDesmarcados((atual) => {
      const novo = new Set(atual);
      for (const chave of chaves) {
        if (marcar) novo.delete(chave);
        else novo.add(chave);
      }
      return novo;
    });
  }

  function avancar() {
    if (etapa === 0) {
      if (!inicio || !fim || fim <= inicio) return setErroDasDatas("Confira o início e o término do semestre.");
      setErroDasDatas(null);
    }
    setEtapa((e) => e + 1);
  }

  async function confirmar() {
    if (inicio !== destino.inicio || fim !== destino.fim) {
      const r = await gravar(() => acoes.alterar({ id: destino.id, inicio, fim }));
      if (!r.ok) return;
    }
    const avisosVistos = Object.fromEntries(aHerdar.filter((r) => r.aviso).map((r) => [r.chave, r.aviso as string]));
    const r = await gravar(() =>
      acoes.herdar({ semestreId: destino.id, origemId: previa.origem.id, escolhidos: aHerdar.map((x) => x.chave), avisosVistos }),
    );
    if (r.ok) router.push("/preparacao/semestres");
  }

  return (
    <div className="flex flex-col rounded-xl border bg-card shadow-sm">
      <ol aria-label="Etapas" className="flex gap-2 border-b px-6 py-3.5">
        {ETAPAS.map((nome, i) => (
          <li
            key={nome}
            aria-current={i === etapa ? "step" : undefined}
            className={cn(
              "flex flex-1 items-center gap-2 border-b-2 py-2 text-sm font-medium",
              i === etapa ? "border-primary text-primary" : "border-border text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs",
                i === etapa ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {i + 1}
            </span>
            {nome}
          </li>
        ))}
      </ol>

      <section className="grid min-w-0 gap-5 p-6">
        {etapa === 0 ? (
          <>
            <Contexto
              itens={[
                ["Herda de", previa.origem.codigo],
                ["Semestre em preparação", destino.codigo],
              ]}
            />
            {previa.origens.length > 1 ? (
              <div className="grid max-w-[320px] gap-1.5">
                <Label htmlFor="prep-origem">Herdar de</Label>
                <select
                  id="prep-origem"
                  value={previa.origem.id}
                  disabled={trocandoOrigem}
                  onChange={(e) => {
                    const origem = e.target.value;
                    iniciarTroca(() => router.replace(`?origem=${origem}`, { scroll: false }));
                  }}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                >
                  {previa.origens.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codigo}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  O padrão é o semestre imediatamente anterior. Se ele ainda está vazio, escolha outro.
                </p>
              </div>
            ) : null}
            <div className="grid max-w-[640px] gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="prep-inicio">Início</Label>
                <Input id="prep-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="prep-fim">Término</Label>
                <Input id="prep-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
              </div>
            </div>
            <p className="text-sm">
              Ano letivo do técnico: <b>{destino.anoLetivo ?? "não definido"}</b>
            </p>
            {erroDasDatas ? <Recusa>{erroDasDatas}</Recusa> : null}
          </>
        ) : etapa === 1 ? (
          <div className="grid items-start gap-5 md:grid-cols-[minmax(200px,280px)_minmax(0,1fr)]">
            <nav aria-label="Categorias de herança" className="grid rounded-lg border p-1.5">
              {GRUPOS.map((g) => {
                const lista = doGrupo(g);
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={g === ativa}
                    onClick={() => setAtiva(g)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-md px-3 py-3 text-left text-sm",
                      g === ativa ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                    )}
                  >
                    <b className="font-semibold">{ROTULO[g]}</b>
                    <span className="whitespace-nowrap text-xs">
                      {lista.filter(marcado).length} de {lista.length}
                    </span>
                  </button>
                );
              })}
            </nav>
            <Registros grupo={ativa} lista={doGrupo(ativa)} destino={destino} marcado={marcado} alternar={alternar} />
          </div>
        ) : (
          <>
            <h3 className="text-base font-semibold">Pendências ({pendencias.length})</h3>
            {pendencias.length ? (
              <>
                <p className="text-sm text-muted-foreground">Estes registros ficarão de fora, pendentes de correção.</p>
                <ul className="grid gap-2 rounded-lg bg-warning-bg px-7 py-3 text-sm">
                  {pendencias.map((p) => (
                    <li key={p.chave} className="list-disc">
                      <b className="block font-semibold">{p.descricao}</b>
                      <small className="text-muted-foreground">{p.motivo}</small>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma incompatibilidade identificada entre os registros selecionados.</p>
            )}
            <Contexto
              itens={[
                ["Semestre de destino", destino.codigo],
                ["Datas do semestre", `${rotuloData(inicio)} a ${rotuloData(fim)}`],
              ]}
            />
            <h3 className="text-base font-semibold">Registros a herdar ({aHerdar.length})</h3>
            {aHerdar.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum registro será copiado.</p> : null}
            {GRUPOS.map((g) => {
              const lista = aHerdar.filter((r) => r.grupo === g);
              if (!lista.length) return null;
              return (
                <details key={g} className="rounded-lg border px-3.5 py-2.5">
                  <summary className="cursor-pointer font-semibold">
                    {ROTULO[g]} <span className="float-right text-primary">{lista.length}</span>
                  </summary>
                  <ul className="mt-2 grid gap-1 pl-5 text-sm">
                    {lista.map((r) => (
                      <li key={r.chave} className="list-disc">
                        {r.descricao}
                        {r.aviso ? <span className="block text-xs text-warning">{r.aviso}</span> : null}
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}
          </>
        )}
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
      </section>

      <footer className="sticky bottom-0 z-[2] flex flex-wrap items-center gap-3 rounded-b-xl border-t bg-card px-6 py-3.5">
        <Button asChild variant="ghost">
          <Link href="/preparacao/semestres">Cancelar</Link>
        </Button>
        <span aria-live="polite" className="ml-auto text-[13px] text-muted-foreground">
          {etapa === 1 ? `${selecionados.length} selecionados` : `Passo ${etapa + 1} de 3`}
        </span>
        <div className="flex gap-2">
          {etapa ? (
            <Button type="button" variant="outline" disabled={gravando} onClick={() => setEtapa((e) => e - 1)}>
              Voltar
            </Button>
          ) : null}
          {etapa < 2 ? (
            <Button type="button" disabled={trocandoOrigem} onClick={avancar}>
              {trocandoOrigem ? "Lendo a origem…" : "Avançar"}
            </Button>
          ) : (
            <Button type="button" disabled={gravando || trocandoOrigem} onClick={() => void confirmar()}>
              Confirmar preparação
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

function Contexto({ itens }: { itens: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4 rounded-lg bg-accent/60 p-4">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo}>
          <small className="block text-muted-foreground">{rotulo}</small>
          <b className="font-semibold">{valor}</b>
        </div>
      ))}
    </div>
  );
}

function Registros({
  grupo,
  lista,
  destino,
  marcado,
  alternar,
}: {
  grupo: Grupo;
  lista: Registro[];
  destino: { codigo: string; anoLetivo: string | null };
  marcado: (r: Registro) => boolean;
  alternar: (chaves: string[], marcar: boolean) => void;
}) {
  const marcados = lista.filter(marcado).length;
  return (
    <section className="rounded-lg border p-4.5">
      <h2 className="mb-3 text-lg font-semibold">{ROTULO[grupo]}</h2>
      {lista.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {grupo === SEM_MARCAR
            ? "Disponível quando os dois semestres formam o mesmo ano letivo do técnico."
            : "Nenhum registro disponível no semestre anterior."}
        </p>
      ) : grupo === SEM_MARCAR ? (
        <>
          <Notice tom="info">
            <span className="inline-flex gap-2">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              No técnico, a sala de referência vale nos dois semestres do ano letivo {destino.anoLetivo ?? ""} (RN22). Estas salas
              continuam em {destino.codigo} sem precisar marcar; elas só passam pela revisão.
            </span>
          </Notice>
          <ul className="mt-3 grid gap-1.5 pl-5 text-sm">
            {lista.map((r) => (
              <li key={r.chave} className="list-disc">
                {r.descricao}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <fieldset className="grid">
          <legend className="sr-only">{ROTULO[grupo]}</legend>
          <label className="flex cursor-pointer items-center gap-2.5 py-2.5 text-sm font-semibold">
            <input
              type="checkbox"
              checked={marcados === lista.length}
              ref={(el) => {
                if (el) el.indeterminate = marcados > 0 && marcados < lista.length;
              }}
              onChange={(e) => alternar(lista.map((r) => r.chave), e.target.checked)}
            />
            Selecionar todos desta categoria
          </label>
          {lista.map((r) => (
            <label key={r.chave} className="flex cursor-pointer items-start gap-2.5 border-t py-2.5 text-sm">
              <input type="checkbox" className="mt-0.5" aria-label={r.descricao} checked={marcado(r)} onChange={(e) => alternar([r.chave], e.target.checked)} />
              <span className="grid">
                <span>{r.descricao}</span>
                {r.aviso ? <span className="text-xs text-warning">{r.aviso}</span> : null}
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}

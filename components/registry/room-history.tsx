"use client";

import { useEffect, useState } from "react";
import { historico } from "@aloca/contracts";

import type { AcoesDeSalas } from "./acoes-de-salas";

const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Maceio", dateStyle: "short" });

const valor = (v: unknown) => (v === null || v === undefined || v === "" ? "vazio" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** O histórico da sala como o banco o registrou (UC47): quem, quando e o que mudou. */
export function RoomHistory({ salaId, acoes }: { salaId: number; acoes: Pick<AcoesDeSalas, "historicoDaSala"> }) {
  const [entradas, setEntradas] = useState<{ salaId: number; itens: historico.EntradaDoHistorico[]; total: number } | null>(null);

  useEffect(() => {
    let vale = true;
    acoes
      .historicoDaSala(salaId)
      .then((r) => {
        if (vale && r.ok) setEntradas({ salaId, itens: r.dados.itens, total: r.dados.total });
      })
      .catch(() => {});
    return () => {
      vale = false;
    };
  }, [acoes, salaId]);

  const atual = entradas?.salaId === salaId ? entradas : null;
  if (!atual || atual.total === 0) return null;

  return (
    <details className="rounded-xl border border-border px-4 py-3 text-[13px]">
      <summary className="cursor-pointer font-semibold">Histórico ({atual.total})</summary>
      <ul className="mt-2 grid gap-1 text-secondary-foreground">
        {atual.itens.map((e) => (
          <li key={e.id}>
            <b>{historico.ROTULO_DA_ACAO[e.acao]}</b>
            {e.detalhe ? ` — ${e.detalhe}` : ""}
            {e.acao === "alteracao" && e.campos.length ? ` — ${e.campos.map((c) => `${c.campo}: ${valor(c.antes)} → ${valor(c.depois)}`).join("; ")}` : ""}
            <span className="ml-1 text-muted-foreground">
              · {e.usuario.nome} · {dia.format(new Date(e.em))}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

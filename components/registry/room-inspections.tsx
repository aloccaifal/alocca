"use client";

import { useEffect, useState } from "react";
import type { vistoria } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { rotuloData } from "../calendar/calendar-logic";
import type { AcoesDeSalas } from "./acoes-de-salas";

type Estado =
  | { estado: "carregando" }
  | { estado: "pronta"; vistorias: vistoria.VistoriaAnterior[] }
  | { estado: "erro"; motivo: string };

/** As vistorias concluídas da sala, da mais recente para a mais antiga, como o serviço as devolve (UC27). */
export function RoomInspections({
  salaId,
  acoes,
}: {
  salaId: number;
  acoes: Pick<AcoesDeSalas, "vistoriasDaSala">;
}) {
  const [resposta, setResposta] = useState<{ salaId: number; resultado: Estado } | null>(null);
  const atual: Estado =
    resposta?.salaId === salaId ? resposta.resultado : { estado: "carregando" };

  useEffect(() => {
    let vale = true;
    acoes
      .vistoriasDaSala(salaId)
      .then((r) => {
        if (!vale) return;
        setResposta({
          salaId,
          resultado: r.ok
            ? { estado: "pronta", vistorias: r.dados.itens }
            : { estado: "erro", motivo: r.motivo },
        });
      })
      .catch(() => {
        if (vale)
          setResposta({
            salaId,
            resultado: { estado: "erro", motivo: "Não foi possível ler as vistorias agora." },
          });
      });
    return () => {
      vale = false;
    };
  }, [acoes, salaId]);

  return (
    <section className="grid gap-2">
      <h3 id="vistorias-da-sala" className="text-[15px] font-semibold">
        Vistorias por semestre
      </h3>
      {atual.estado === "carregando" ? (
        <p className="text-sm text-muted-foreground">Carregando as vistorias…</p>
      ) : atual.estado === "erro" ? (
        <Notice tom="atencao" titulo="As vistorias não carregaram.">
          {atual.motivo}
        </Notice>
      ) : atual.vistorias.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma vistoria concluída.</p>
      ) : (
        <Table aria-labelledby="vistorias-da-sala">
          <TableHeader>
            <TableRow>
              <TableHead>Semestre</TableHead>
              <TableHead>Data</TableHead>
              <TableHead className="text-right">Cadeiras em condições de uso</TableHead>
              <TableHead>Itens com problema</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {atual.vistorias.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="font-semibold">{v.semestre}</TableCell>
                <TableCell>{v.data ? rotuloData(v.data) : "—"}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {v.cadeirasEmCondicoes ?? "?"}
                </TableCell>
                <TableCell>
                  {v.itensComProblema ? (
                    <span className="text-warning">
                      {v.itensComProblema === 1 ? "1 item" : `${v.itensComProblema} itens`}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">nenhum</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

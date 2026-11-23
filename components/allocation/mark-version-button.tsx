"use client";

import { useState } from "react";
import { CircleCheck } from "lucide-react";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useTotalDaImportacao } from "../backlog/store";
import {
  marcarVersaoDivulgada,
  responsavelAtual,
  useAvisoVersao,
  useMudancasPendentes,
  useVersaoDivulgada,
} from "./versions-store";

export function AvisoVersaoMapa() {
  const aviso = useAvisoVersao();
  if (!aviso) return null;

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-sm text-info"
    >
      <span>{aviso}</span>
    </div>
  );
}

export function MarcarVersaoButton({
  variante = "default",
  totalDePendencias,
}: {
  variante?: "default" | "outline";
  /** A contagem do servidor; sem ela (ainda chegando, ou sem permissão), só as da importação. */
  totalDePendencias?: number;
}) {
  const pendenciasTotal = (totalDePendencias ?? 0) + useTotalDaImportacao();
  const [aberta, setAberta] = useState(false);
  const [observacao, setObservacao] = useState("");
  const divulgada = useVersaoDivulgada();
  const mudancas = useMudancasPendentes().length;
  const nova = divulgada + 1;

  function fechar() {
    setAberta(false);
    setObservacao("");
  }

  function confirmar() {
    marcarVersaoDivulgada(observacao);
    fechar();
  }

  return (
    <>
      <Button type="button" variant={variante} onClick={() => setAberta(true)}>
        <CircleCheck />
        Marcar versão como divulgada
      </Button>

      {aberta ? (
        <Dialog open onOpenChange={(aberto) => !aberto && fechar()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Marcar a versão {nova} como divulgada</DialogTitle>
              <DialogDescription>
                Registra a versão com data, quem marcou e a lista de mudanças em
                relação à versão {divulgada}.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4">
              <Notice tom="info" titulo="O sistema não envia o mapa.">
                Exporte o PDF e envie à D.E e às coordenações. Esta ação só
                registra a versão, para as próximas listarem o que mudou.
              </Notice>

              {totalDePendencias === undefined ? (
                <Notice tom="atencao" titulo="Não deu para contar as pendências do servidor agora.">
                  A contagem ainda está chegando ou falhou. Confira a tela de Pendências antes de marcar.
                </Notice>
              ) : null}

              {pendenciasTotal > 0 ? (
                <Notice
                  tom="atencao"
                  titulo={`Ainda há ${pendenciasTotal} ${
                    pendenciasTotal === 1 ? "pendência" : "pendências"
                  }.`}
                >
                  Você pode marcar mesmo assim. As turmas e aulas pendentes
                  aparecem no mapa como “sem sala”.
                </Notice>
              ) : null}

              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">
                  Mudanças desde a versão {divulgada}
                </dt>
                <dd className="text-right font-semibold tabular-nums">
                  {mudancas}
                </dd>
                <dt className="text-muted-foreground">Registrada por</dt>
                <dd className="text-right font-semibold">{responsavelAtual()}</dd>
              </dl>

              <div className="grid gap-1.5">
                <Label htmlFor="obs-divulgacao" className="text-[12.5px]">
                  Observação para a versão (opcional)
                </Label>
                <Input
                  id="obs-divulgacao"
                  value={observacao}
                  placeholder="Ex.: enviada à D.E por e-mail; ajuste das turmas da noite"
                  onChange={(e) => setObservacao(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="button" onClick={confirmar}>
                Marcar versão {nova} como divulgada
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

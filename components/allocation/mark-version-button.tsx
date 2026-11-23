"use client";

import { useRef, useState } from "react";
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
import type { Resultado } from "@/lib/server/resultado";

import { useTotalDaImportacao } from "../backlog/store";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import type { ResumoDoMapa } from "../room-map/map-view";

/** O aviso do mapa em relação à última versão divulgada; some quando o mapa está em dia. */
export function AvisoVersaoMapa({ resumo }: { resumo?: ResumoDoMapa }) {
  if (!resumo) return null;
  const { situacao, versaoAtual, mudancas } = resumo;

  let texto: string | null = null;
  if (situacao === "sem_versao") texto = "O mapa ainda não foi divulgado: nenhuma versão registrada neste semestre.";
  else if (situacao === "com_mudancas" && mudancas)
    texto = `${mudancas} ${mudancas === 1 ? "mudança" : "mudanças"} desde a versão ${versaoAtual} ainda ${
      mudancas === 1 ? "não divulgada" : "não divulgadas"
    }.`;
  if (!texto) return null;

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-sm text-info"
    >
      <span>{texto}</span>
    </div>
  );
}

export function MarcarVersaoButton({
  variante = "default",
  totalDePendencias,
  resumo,
  divulgar,
}: {
  variante?: "default" | "outline";
  /** A contagem do servidor; sem ela (ainda chegando, ou sem permissão), só as da importação. */
  totalDePendencias?: number;
  /** O mapa em relação à última versão; sem ele (não deu para ler), o botão ainda divulga e o serviço decide. */
  resumo?: ResumoDoMapa;
  /** Registra a versão: devolve o motivo da recusa, por exemplo o mapa igual à última versão (RN42). */
  divulgar: (observacao: string) => Promise<Resultado<unknown>>;
}) {
  const pendenciasTotal = (totalDePendencias ?? 0) + useTotalDaImportacao();
  const [aberta, setAberta] = useState(false);
  const [observacao, setObservacao] = useState("");
  const { gravando, recusa, gravar, limpar } = useGravacao();
  const divulgada = resumo?.versaoAtual ?? null;
  const nova = (divulgada ?? 0) + 1;
  // O serviço recusa o mapa igual à última versão (RN42): o botão já diz isso.
  const semMudanca = resumo?.situacao === "igual_a_ultima";

  // Cada abertura do diálogo é uma sessão: a divulgação que termina depois de cancelar e reabrir é de
  // outra sessão e não fecha, nem limpa, o diálogo novo.
  const sessao = useRef(0);

  function fechar() {
    sessao.current += 1;
    setAberta(false);
    setObservacao("");
    limpar();
  }

  async function confirmar() {
    const minha = sessao.current;
    const resultado = await gravar(() => divulgar(observacao.trim()));
    if (minha !== sessao.current) {
      limpar();
      return;
    }
    if (resultado.ok) fechar();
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
                relação à {divulgada === null ? "situação anterior" : `versão ${divulgada}`}.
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

              {semMudanca ? (
                <Notice tom="atencao" titulo={`O mapa está igual à versão ${divulgada}.`}>
                  Não há mudança para divulgar. Altere o mapa antes de registrar uma versão nova.
                </Notice>
              ) : null}

              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">
                  {divulgada === null ? "Mudanças" : `Mudanças desde a versão ${divulgada}`}
                </dt>
                <dd className="text-right font-semibold tabular-nums">{resumo?.mudancas ?? "—"}</dd>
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

              {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="button" disabled={gravando || semMudanca} onClick={confirmar}>
                Marcar versão {nova} como divulgada
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { disponibilidade } from "@aloca/contracts";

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

import { rotuloData } from "../calendar/calendar-logic";
import { FALHA_AO_GRAVAR, Recusa, useGravacao } from "../classes/class-data-dialogs";
import { rotuloDasFaixasResumidas } from "../bookings/booking-form-logic";
import type { AcoesDaAgenda } from "./acoes";

/**
 * Desfazer a eventualidade (RF084). O serviço diz o que acontece: as aulas que voltam e os usos que já
 * estão nas faixas delas. Com uso à vista (RN40), desfazer é a confirmação: os usos vistos vão junto, e
 * um uso que a prévia não mostrou recusa o desfazer.
 */
export function DesfazerDialog({ id, acoes, onFechar }: { id: number; acoes: AcoesDaAgenda; onFechar: () => void }) {
  const { gravando, recusa, gravar } = useGravacao();
  const [previa, setPrevia] = useState<{ previa: disponibilidade.PreviaDoDesfazer | null; motivo?: string } | null>(null);
  const [conferencia, setConferencia] = useState(0);

  useEffect(() => {
    let vale = true;
    acoes
      .previaDoDesfazer(id)
      .then((r) => vale && setPrevia(r.ok ? { previa: r.dados } : { previa: null, motivo: r.motivo }))
      .catch((falha) => {
        console.error(falha);
        if (vale) setPrevia({ previa: null, motivo: FALHA_AO_GRAVAR });
      });
    return () => {
      vale = false;
    };
  }, [acoes, id, conferencia]);

  const dados = previa?.previa ?? null;

  async function desfazer() {
    if (!dados) return;
    const conflitosVistos = dados.conflitos.map((u) => ({ tipo: u.tipo, referenciaId: u.referenciaId, salaId: u.sala.id, faixaId: u.faixa.id }));
    const resultado = await gravar(() => acoes.desfazer({ id, conflitosVistos }));
    if (resultado.ok) return onFechar();
    // Recusado: pode haver uso novo que a prévia não mostrou (RN40). Confere de novo, e só se confirma
    // o que estiver à vista.
    setPrevia(null);
    setConferencia((n) => n + 1);
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desfazer a eventualidade</DialogTitle>
          <DialogDescription>
            {dados
              ? `${disponibilidade.ROTULO_DO_TIPO_DE_EVENTUALIDADE[dados.eventualidade.tipo]} de ${rotuloData(dados.eventualidade.data)}: a agenda volta ao horário e à alocação.`
              : "Conferindo o que muda…"}
          </DialogDescription>
        </DialogHeader>

        {previa?.motivo ? (
          <Notice tom="critico" titulo="Não deu para conferir.">
            {previa.motivo}
          </Notice>
        ) : null}

        {dados?.voltam.length ? (
          <ul className="grid gap-1 text-sm">
            {dados.voltam.map((v, i) => (
              <li key={i}>
                <b>{v.turma.nome}</b> · {v.disciplina} volta {v.sala ? `para a ${v.sala.codigo}` : "ao horário"} ({rotuloDasFaixasResumidas(v.faixas)})
              </li>
            ))}
          </ul>
        ) : null}

        {dados?.aviso ? (
          <Notice tom="atencao" titulo="A sala já tem uso nessas faixas.">
            {dados.aviso}
          </Notice>
        ) : null}
        {dados?.conflitos.map((u) => (
          <p key={`${u.tipo}-${u.referenciaId}-${u.sala.id}-${u.faixa.id}`} className="text-[12.5px] text-muted-foreground">
            {u.sala.codigo} · {u.faixa.ordem}ª aula: {u.descricao}
          </p>
        ))}

        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button type="button" variant="destructive" disabled={!dados || gravando} onClick={desfazer}>
            Desfazer eventualidade
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

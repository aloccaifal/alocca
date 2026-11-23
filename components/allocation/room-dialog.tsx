"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { alocacao } from "@aloca/contracts";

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
import { hrefDaTurma } from "@/lib/turmas/url";

import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { codigoDaTurma } from "../classes/logic";
import type { AcoesDaAlocacao, PedidoDePrevia } from "./acoes";

const cadeiras = (capacidade: number | null) =>
  capacidade === null ? "capacidade desconhecida" : `${capacidade} cadeiras`;

const quantidadeDe = (q: number | null) => (q === null ? "quantidade desconhecida" : `${q} alunos`);

function Lista({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <b className="text-[13.5px]">{titulo}</b>
      <ul className="grid max-h-36 gap-0.5 overflow-y-auto text-[13px] text-muted-foreground">{children}</ul>
    </div>
  );
}

/** A capacidade na prévia: acima ou desconhecida pede confirmação (RN25). */
function Capacidade({ previa }: { previa: alocacao.PreviaDaSala }) {
  const { quantidade, capacidade, situacao } = previa.capacidade;
  const conta = `${quantidadeDe(quantidade)} para ${cadeiras(capacidade)}`;
  if (situacao === "cabe") return <p className="text-[13px]">Capacidade: {conta}.</p>;
  return (
    <Notice
      tom="critico"
      titulo={situacao === "acima" ? "Acima da capacidade" : "Capacidade não conferida"}
    >
      {conta}. A gravação só sai com a sua confirmação, e a turma vira pendência.
    </Notice>
  );
}

/** O que muda com a sala escolhida, como o serviço calcula, antes de gravar (RN18). */
function Previa({ previa, codigo }: { previa: alocacao.PreviaDaSala; codigo: string }) {
  return (
    <div className="grid gap-2.5">
      <Capacidade previa={previa} />
      {previa.tambemEm ? (
        <Notice tom="info">
          A {previa.tambemEm.turma} do {previa.tambemEm.semestre} também recebe a {codigo}.
        </Notice>
      ) : null}
      {previa.avisos.map((aviso) => (
        <Notice key={aviso} tom="atencao">
          {aviso}
        </Notice>
      ))}
      <Lista titulo={`Recebem a ${codigo} (${previa.recebem.length})`}>
        {previa.recebem.length === 0 ? <li>Nenhuma aula.</li> : null}
        {previa.recebem.map((a) => (
          <li key={a.id}>
            {a.disciplina}: {a.quando}
          </li>
        ))}
      </Lista>
      {previa.semSala.length ? (
        <Notice tom="atencao" titulo={`Ficam sem sala por conflito (${previa.semSala.length})`}>
          <ul className="grid gap-0.5">
            {previa.semSala.map((a) => (
              <li key={a.id}>
                {a.disciplina}: {a.quando}
              </li>
            ))}
          </ul>
          Elas recebem sala em Encaixes.
        </Notice>
      ) : null}
      {previa.mantidas.length ? (
        <Lista titulo={`Continuam onde estão (${previa.mantidas.length})`}>
          {previa.mantidas.map((a) => (
            <li key={a.id}>
              {a.disciplina}: {a.quando}, na <span className="font-mono">{a.sala}</span>
            </li>
          ))}
        </Lista>
      ) : null}
    </div>
  );
}

/**
 * Passo 3: a prévia do serviço e a gravação. Na turma com sala, é troca a partir de uma data
 * (RN23), que começa na primeira em que a mudança pode valer. Acima da capacidade, ou com a
 * recusa RN25 na gravação, o botão pede a confirmação e reenvia com `confirmarCapacidade`.
 */
export function RoomDialog({
  turma,
  candidata,
  acoes,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  candidata: alocacao.SalaCandidata;
  acoes: AcoesDaAlocacao;
  onFechar: () => void;
}) {
  const router = useRouter();
  const atual = turma.salaReferencia;
  const { sala } = candidata;
  const codigo = codigoDaTurma(turma.nome);
  const [previa, setPrevia] = useState<Resultado<alocacao.PreviaDaSala> | null>(null);
  const [data, setData] = useState("");
  const [minimo, setMinimo] = useState<string | undefined>();
  const ultimoPedido = useRef(0);
  const { gravando, recusa, gravar, limpar } = useGravacao();

  /** Só a resposta do último pedido vale: a data pode mudar antes de a anterior voltar. */
  function pedirPrevia(aPartirDe?: string) {
    const n = ++ultimoPedido.current;
    const pedido: PedidoDePrevia = aPartirDe
      ? { turmaId: turma.id, salaId: sala.id, aPartirDe }
      : { turmaId: turma.id, salaId: sala.id };
    return acoes
      .previa(pedido)
      .catch((erro: unknown): Resultado<alocacao.PreviaDaSala> => {
        // Sem resposta (rede, servidor): a prévia vira falha, e o diálogo não fica calculando.
        console.error(erro);
        return { ok: false, motivo: "Não deu para calcular o que muda. Troque a data ou feche e abra de novo." };
      })
      .then((r) => {
        if (n !== ultimoPedido.current) return;
        setPrevia(r);
        if (r.ok && !aPartirDe) {
          setData(r.dados.desde);
          setMinimo(r.dados.desde);
        }
      });
  }

  useEffect(() => {
    void pedirPrevia();
    // Uma prévia ao abrir; as outras vêm da troca da data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function mudarData(valor: string) {
    setData(valor);
    limpar();
    if (!valor) return;
    setPrevia(null);
    void pedirPrevia(valor);
  }

  async function salvar(confirmarCapacidade: boolean) {
    const resultado = await gravar(() =>
      atual
        ? acoes.trocar({ turmaId: turma.id, salaId: sala.id, aPartirDe: data, confirmarCapacidade })
        : acoes.alocar({ turmaId: turma.id, salaId: sala.id, confirmarCapacidade }),
    );
    if (resultado.ok) router.push(hrefDaTurma(turma));
  }

  const pedeConfirmacao = (previa?.ok && previa.dados.precisaConfirmar) || recusa?.regra === "RN25";
  const podeGravar = previa?.ok === true && !gravando && (!atual || data !== "");

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{atual ? `Trocar a sala da ${codigo}` : `Alocar a ${codigo} na ${sala.codigo}`}</DialogTitle>
          <DialogDescription>
            {atual
              ? "Troca de sala a partir de uma data · antes dela, vale a sala anterior."
              : "Passo 3 de 3 · confira antes de salvar."}
          </DialogDescription>
        </DialogHeader>

        {atual ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <span className="text-[12.5px] font-bold text-muted-foreground">Sala atual</span>
              <b className="font-mono">{atual.codigo}</b>
            </div>
            <div className="grid gap-1.5">
              <span className="text-[12.5px] font-bold text-muted-foreground">Nova sala</span>
              <b className="font-mono">
                {sala.codigo} · {cadeiras(sala.capacidade)}
              </b>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="a-partir-de" className="text-[12.5px] font-bold text-muted-foreground">
                A partir de
              </Label>
              <Input
                id="a-partir-de"
                type="date"
                value={data}
                min={minimo}
                onChange={(e) => mudarData(e.target.value)}
                className="bg-background"
              />
              <span className="text-xs text-muted-foreground">
                Até a véspera, a turma continua na {atual.codigo}.
              </span>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Sala de referência</dt>
            <dd className="font-mono font-semibold">{sala.codigo}</dd>
            <dt className="text-muted-foreground">Capacidade</dt>
            <dd className="font-semibold">{cadeiras(sala.capacidade)}</dd>
          </dl>
        )}

        {previa === null ? (
          <p className="text-[13px] text-muted-foreground" role="status">
            Calculando o que muda…
          </p>
        ) : previa.ok ? (
          <Previa previa={previa.dados} codigo={sala.codigo} />
        ) : (
          <Recusa>{previa.motivo}</Recusa>
        )}

        {recusa ? (
          recusa.regra === "RN25" ? (
            <Notice tom="atencao">{recusa.motivo}</Notice>
          ) : (
            <Recusa>{recusa.motivo}</Recusa>
          )
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button type="button" disabled={!podeGravar} onClick={() => salvar(pedeConfirmacao)}>
            {pedeConfirmacao ? "Confirmar e salvar" : atual ? "Confirmar troca" : "Salvar alocação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

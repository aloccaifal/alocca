"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { disponibilidade } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
import { FilterSelect } from "@/components/shared/filter-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { linkDeReserva } from "../free-rooms/free-filters";
import { rotuloData } from "../calendar/calendar-logic";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { TODAS } from "../shared/filter-neutral";
import type { AcoesDaAgenda } from "./acoes";
import { tiposEventualidade, type TipoEventualidadeEscrita } from "./agenda-data";
import type { CelulaVisual } from "./agenda-view";

type Turno = { id: number; nome: string; faixas: { id: number; ordem: number; inicio: string; fim: string }[] };

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "1ª aula", "1ª e 2ª aulas", "1ª, 2ª e 3ª aulas". */
function rotuloDasAulas(ordens: number[]): string {
  const nomes = ordens.map((o) => `${o}ª`);
  if (nomes.length === 1) return `${nomes[0]} aula`;
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]} aulas`;
}

/**
 * As faixas da troca ficam seguidas (RF120): marca-se só a vizinha da primeira ou da última
 * escolhida, e desmarca-se só uma das pontas, sem deixar a troca sem faixa.
 */
function podeMudar(faixa: disponibilidade.FaixaResumida, escolhidas: disponibilidade.FaixaResumida[]): boolean {
  const ordens = escolhidas.map((f) => f.ordem);
  const primeira = Math.min(...ordens);
  const ultima = Math.max(...ordens);
  if (ordens.includes(faixa.ordem)) return ordens.length > 1 && (faixa.ordem === primeira || faixa.ordem === ultima);
  return faixa.ordem === primeira - 1 || faixa.ordem === ultima + 1;
}

/**
 * A ocorrência de uma sala numa faixa e data: o que há nela e, se é aula, o registro de uma eventualidade
 * só para esta data. As regras (dia sem aula, uma eventualidade por ocorrência, destino livre) são do
 * serviço; a tela escolhe o que registrar e mostra a recusa.
 */
export function OccurrenceDialog({
  sala,
  data,
  turno,
  faixa,
  faixasDaAula = [faixa],
  visual,
  soConsulta,
  turnos,
  acoes,
  onFechar,
  onDesfazer,
}: {
  sala: disponibilidade.SalaDaAgenda;
  data: string;
  turno: { id: number; nome: string };
  faixa: disponibilidade.FaixaResumida;
  /** As faixas desta sala e data com a mesma aula, na ordem: a troca pode levar as seguidas (RF120). */
  faixasDaAula?: disponibilidade.FaixaResumida[];
  visual: CelulaVisual;
  soConsulta: boolean;
  turnos: Turno[];
  acoes: AcoesDaAgenda;
  onFechar: () => void;
  /** Abre o desfazer da eventualidade que mexe nesta faixa. */
  onDesfazer: (id: number) => void;
}) {
  const { gravando, recusa, gravar, limpar } = useGravacao();
  const [tipo, setTipo] = useState<TipoEventualidadeEscrita>("naoocorre");
  const [motivo, setMotivo] = useState("");
  const [para, setPara] = useState<number | undefined>();
  const [destino, setDestino] = useState({ data, turnoId: turno.id, ordem: faixa.ordem, salaId: undefined as number | undefined });
  const [erro, setErro] = useState<string | null>(null);
  const [livres, setLivres] = useState<{ chave: string; salas: { id: number; codigo: string }[]; motivo?: string } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  // A troca começa na faixa clicada; as outras da mesma aula entram se forem seguidas.
  const daAula = faixasDaAula.some((f) => f.id === faixa.id) ? faixasDaAula : [faixa];
  const [idsDaTroca, setIdsDaTroca] = useState<number[]>([faixa.id]);
  const faixasDaTroca = daAula.filter((f) => idsDaTroca.includes(f.id));
  const faixasDoPedido = tipo === "troca" ? faixasDaTroca : [faixa];

  const aula = visual.aula;
  const dia = DIAS[new Date(`${data}T00:00:00Z`).getUTCDay()];
  const titulo = `${sala.codigo} · ${dia}, ${rotuloData(data)} · ${faixa.ordem}ª aula da ${turno.nome.toLowerCase()} (${faixa.inicio})`;
  const registra = Boolean(aula) && !visual.eventualidadeId && !soConsulta;

  const turnoDestino = turnos.find((t) => t.id === destino.turnoId) ?? turnos[0];
  const faixaDestino = turnoDestino?.faixas.find((f) => f.ordem === destino.ordem) ?? turnoDestino?.faixas[0];

  // As salas livres de onde a aula pode ir: a troca na mesma faixa, o remanejamento no destino.
  const consulta =
    registra && tipo === "troca"
      ? { data, faixaIds: faixasDaTroca.map((f) => f.id) }
      : registra && tipo === "rem" && faixaDestino
        ? { data: destino.data, faixaIds: [faixaDestino.id] }
        : null;
  const chave = JSON.stringify(consulta);

  // Outro destino descarta o resultado guardado: voltar a um destino antigo não reaproveita uma lista
  // que pode ter ficado velha. A mesma consulta (editar o motivo, por exemplo) mantém o que veio.
  const [chaveVista, setChaveVista] = useState(chave);
  if (chaveVista !== chave) {
    setChaveVista(chave);
    setLivres(null);
  }

  useEffect(() => {
    if (!consulta) return;
    let vale = true;
    acoes
      .salasLivres(consulta)
      .then((r) => vale && setLivres({ chave, salas: r.ok ? r.dados.salas.map((s) => ({ id: s.sala.id, codigo: s.sala.codigo })) : [], motivo: r.ok ? undefined : r.motivo }))
      .catch((falha) => {
        console.error(falha);
        if (vale) setLivres({ chave, salas: [], motivo: "Não deu para buscar as salas livres." });
      });
    return () => {
      vale = false;
    };
    // A consulta depende só dos dados; `chave` os serializa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, tentativa]);

  const atual = livres?.chave === chave ? livres : null;
  const candidatas = (atual?.salas ?? []).filter((s) => tipo !== "troca" || s.id !== sala.id);
  const escolhida = tipo === "troca" ? para : destino.salaId;

  async function registrar() {
    if (!aula) return;
    if (!motivo.trim()) return setErro("Diga o motivo, como visita técnica ou docente em capacitação.");
    if ((tipo === "troca" || tipo === "rem") && (escolhida === undefined || !candidatas.some((s) => s.id === escolhida))) {
      return setErro("Escolha a sala que recebe a aula.");
    }
    setErro(null);
    const m = motivo.trim();
    const pedido: disponibilidade.RegistrarEventualidade =
      tipo === "naoocorre"
        ? { tipo: "aula_nao_ocorre", aulaId: aula.aulaId, data, faixaIds: [faixa.id], motivo: m }
        : tipo === "fora"
          ? { tipo: "turma_fora", turmaId: aula.turma.id, data, turnoId: turno.id, motivo: m }
          : tipo === "troca"
            ? { tipo: "troca_na_data", aulaId: aula.aulaId, data, faixaIds: faixasDaTroca.map((f) => f.id), salaId: escolhida!, motivo: m }
            : { tipo: "remanejamento", aulaId: aula.aulaId, data, faixaIds: [faixa.id], dataDestino: destino.data, faixaDestinoIds: [faixaDestino!.id], salaId: escolhida!, motivo: m };
    const resultado = await gravar(() => acoes.registrar(pedido));
    if (resultado.ok) onFechar();
  }

  const salaPorId = (v: string) => candidatas.find((s) => String(s.id) === v)?.codigo ?? v;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{aula ? "Ocorrência · registre uma eventualidade só para esta data" : "Ocorrência nesta faixa"}</DialogDescription>
        </DialogHeader>

        {aula ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Turma</dt>
            <dd>{aula.turma.nome}</dd>
            <dt className="text-muted-foreground">Disciplina</dt>
            <dd>{aula.disciplina}</dd>
            <dt className="text-muted-foreground">Sala nesta data</dt>
            <dd className="font-mono">{sala.codigo}</dd>
          </dl>
        ) : (
          <p className="text-sm">
            {visual.texto}
            {visual.detalhe ? ` · ${visual.detalhe}` : ""}
          </p>
        )}

        {visual.maisUsos ? (
          <Notice tom="atencao" titulo="A faixa tem mais de um uso.">
            Há {visual.maisUsos + 1} usos nesta sala e faixa. Corrija um deles (RN52).
          </Notice>
        ) : null}

        {visual.eventualidadeId && !soConsulta ? (
          <Notice tom="info" titulo="Esta ocorrência tem uma eventualidade.">
            Cada ocorrência tem no máximo uma: para registrar outra, desfaça esta antes.
          </Notice>
        ) : null}

        {soConsulta ? (
          <Notice tom="info" titulo="Data passada: só consulta.">
            Eventualidade nenhuma muda o que já aconteceu.
          </Notice>
        ) : null}

        {registra ? (
          <>
            <fieldset className="grid gap-2">
              <legend className="text-[12.5px] text-muted-foreground">O que acontece nesta data?</legend>
              <RadioGroup value={tipo} onValueChange={(v) => setTipo(v as TipoEventualidadeEscrita)} className="grid gap-2">
                {tiposEventualidade.map((opcao) => (
                  <label
                    key={opcao.id}
                    className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60"
                  >
                    <RadioGroupItem value={opcao.id} aria-label={opcao.titulo} className="mt-0.5" />
                    <span className="grid">
                      <b className="font-medium">{opcao.titulo}</b>
                      <span className="text-[12.5px] text-muted-foreground">{opcao.descricao}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            </fieldset>

            {tipo === "troca" && daAula.length > 1 ? (
              <fieldset className="grid gap-1.5">
                <legend className="pb-1 text-[12.5px] text-muted-foreground">Faixas que trocam de sala (seguidas, da mesma aula)</legend>
                {daAula.map((f) => {
                  const marcada = idsDaTroca.includes(f.id);
                  return (
                    <label key={f.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={marcada}
                        disabled={!podeMudar(f, faixasDaTroca)}
                        onCheckedChange={() => {
                          limpar();
                          setPara(undefined);
                          setIdsDaTroca((ids) => (marcada ? ids.filter((id) => id !== f.id) : [...ids, f.id]));
                        }}
                      />
                      {f.ordem}ª aula ({f.inicio})
                    </label>
                  );
                })}
              </fieldset>
            ) : null}

            {tipo === "troca" ? (
              <FilterSelect
                rotulo="Sala que recebe a aula"
                legenda="Escolha a sala"
                valor={para === undefined ? TODAS : String(para)}
                opcoes={candidatas.map((s) => String(s.id))}
                rotuloDe={salaPorId}
                onChange={(v) => setPara(v === TODAS ? undefined : Number(v))}
              />
            ) : null}

            {tipo === "rem" ? (
              <div className="flex flex-wrap items-end gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="rem-data" className="text-[12.5px]">
                    Nova data
                  </Label>
                  <Input
                    id="rem-data"
                    type="date"
                    value={destino.data}
                    onChange={(e) => e.target.value && setDestino((d) => ({ ...d, data: e.target.value, salaId: undefined }))}
                    className="w-[168px]"
                  />
                </div>
                <FilterSelect
                  rotulo="Turno do destino"
                  legenda="Turno"
                  valor={String(destino.turnoId)}
                  opcoes={turnos.map((t) => String(t.id))}
                  rotuloDe={(v) => turnos.find((t) => String(t.id) === v)?.nome ?? v}
                  onChange={(v) => v !== TODAS && setDestino((d) => ({ ...d, turnoId: Number(v), ordem: 1, salaId: undefined }))}
                />
                <FilterSelect
                  rotulo="Faixa do destino"
                  legenda="Faixa"
                  valor={String(faixaDestino?.ordem ?? 1)}
                  opcoes={(turnoDestino?.faixas ?? []).map((f) => String(f.ordem))}
                  rotuloDe={(o) => `${o}ª aula`}
                  onChange={(v) => v !== TODAS && setDestino((d) => ({ ...d, ordem: Number(v), salaId: undefined }))}
                />
                <FilterSelect
                  rotulo="Sala no destino"
                  legenda="Escolha a sala"
                  valor={destino.salaId === undefined ? TODAS : String(destino.salaId)}
                  opcoes={candidatas.map((s) => String(s.id))}
                  rotuloDe={salaPorId}
                  onChange={(v) => setDestino((d) => ({ ...d, salaId: v === TODAS ? undefined : Number(v) }))}
                />
              </div>
            ) : null}
            {atual?.motivo ? (
              <>
                <Recusa>{atual.motivo}</Recusa>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLivres(null);
                    setTentativa((n) => n + 1);
                  }}
                >
                  Tentar de novo
                </Button>
              </>
            ) : null}

            <div className="grid gap-1.5">
              <Label htmlFor="ev-motivo" className="text-[12.5px]">
                Motivo
              </Label>
              <Input
                id="ev-motivo"
                value={motivo}
                placeholder="Ex.: docente em capacitação"
                onChange={(e) => {
                  limpar();
                  setMotivo(e.target.value);
                }}
              />
            </div>

            {erro ? (
              <p role="alert" className="text-[13px] text-destructive">
                {erro}
              </p>
            ) : null}
            {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
          </>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Fechar
          </Button>
          {visual.eventualidadeId && !soConsulta ? (
            <Button type="button" variant="destructive" onClick={() => onDesfazer(visual.eventualidadeId!)}>
              Desfazer
            </Button>
          ) : null}
          {registra ? (
            <Button type="button" disabled={gravando} onClick={registrar}>
              Registrar eventualidade
            </Button>
          ) : null}
          {!visual.ocupada && !soConsulta ? (
            <Button asChild>
              <Link href={linkDeReserva({ sala: sala.codigo, data, turno: turno.nome, faixas: [faixa.ordem] })}>Reservar esta faixa</Link>
            </Button>
          ) : null}
          {visual.reservaId && !soConsulta ? (
            <Button asChild variant="outline">
              <Link href={`/salas/reservas?reserva=${visual.reservaId}`}>Alterar reserva</Link>
            </Button>
          ) : null}
        </DialogFooter>

        {registra ? (
          <p className="text-[12.5px] text-muted-foreground">
            {tipo === "fora"
              ? `A eventualidade vale o turno da ${turno.nome} inteiro de ${rotuloData(data)}: no dia seguinte a turma volta à sala de sempre.`
              : `A eventualidade vale só ${faixasDoPedido.length > 1 ? "nas" : "na"} ${rotuloDasAulas(faixasDoPedido.map((f) => f.ordem))} de ${rotuloData(data)}: no dia seguinte a aula volta à sala de sempre.`}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

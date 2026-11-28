"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { disponibilidade } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "cn";

import { FALHA_AO_GRAVAR, Recusa, useGravacao } from "../classes/class-data-dialogs";
import { rotuloData } from "../calendar/calendar-logic";
import type { AcoesDeReservas } from "./acoes";
import type { NovoPrefill } from "./booking-filters";
import {
  decisoesDaPrevia,
  faixaIdsDe,
  podeGravar,
  quandoDoFormulario,
  retiradasEOutrasSalas,
  salasMenoresQueOsParticipantes,
  ROTULO_DO_MODO,
  type DecisaoDaData,
  type ModoDeDatas,
} from "./booking-form-logic";

type Turno = { id: number; nome: string; faixas: { id: number; ordem: number; inicio: string; fim: string }[] };
type SalaParaReservar = { id: number; codigo: string; capacidade: number | null };

const SELECT = "h-9 w-auto gap-2 rounded-lg bg-card px-3";

function inteiroPositivo(texto: string): number | undefined {
  return /^\d+$/.test(texto.trim()) && Number(texto) > 0 ? Number(texto) : undefined;
}

/**
 * A reserva nova ou a alteração de uma existente. O que a reserva faria, as datas livres, as com uso e
 * a capacidade, vem do serviço na prévia (RNF007); a tela não confere nada sozinha.
 */
export function BookingForm({
  reserva,
  prefill,
  turnos,
  salas,
  hoje,
  acoes,
  onFechar,
}: {
  /** A reserva que se altera; `null` na reserva nova. */
  reserva: disponibilidade.ReservaDaLista | null;
  prefill?: NovoPrefill;
  turnos: Turno[];
  /** `null` quando quem reserva não consulta os cadastros. */
  salas: SalaParaReservar[] | null;
  hoje: string;
  acoes: AcoesDeReservas;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar, limpar } = useGravacao();

  const turnoInicial =
    turnos.find((t) => t.id === reserva?.faixas[0]?.turnoId) ?? turnos.find((t) => t.nome === prefill?.turno) ?? turnos[0];
  const ordensIniciais = reserva
    ? reserva.faixas.map((f) => f.ordem)
    : prefill?.faixas.length
      ? prefill.faixas.filter((o) => turnoInicial.faixas.some((f) => f.ordem === o))
      : turnoInicial.faixas.slice(0, 2).map((f) => f.ordem);

  const [salaId, setSalaId] = useState<number | undefined>(
    reserva?.sala.id ?? salas?.find((s) => s.codigo === prefill?.sala)?.id ?? salas?.[0]?.id,
  );
  const [data, setData] = useState(reserva?.data ?? prefill?.data ?? hoje);
  const [turnoId, setTurnoId] = useState(turnoInicial.id);
  const [ordens, setOrdens] = useState<number[]>(ordensIniciais);
  const [escopo, setEscopo] = useState<"data" | "serie">("data");
  const [modo, setModo] = useState<ModoDeDatas>("uma_data");
  const [ate, setAte] = useState("");
  const [avulsas, setAvulsas] = useState<string[]>([]);
  const [novaAvulsa, setNovaAvulsa] = useState("");
  const [nome, setNome] = useState(reserva?.responsavel.nome ?? "");
  const [vinculo, setVinculo] = useState(reserva?.responsavel.vinculo ?? "");
  const [contato, setContato] = useState(reserva?.responsavel.contato ?? "");
  const [finalidade, setFinalidade] = useState<disponibilidade.Finalidade>(reserva?.finalidade ?? disponibilidade.FINALIDADES[0]);
  // Sem número sugerido: um padrão como 30 disparava o aviso de capacidade nas salas menores.
  const [participantes, setParticipantes] = useState(reserva ? String(reserva.participantesPrevistos) : "");
  const [confirmou, setConfirmou] = useState(false);
  const [escolhidas, setEscolhidas] = useState<Record<string, DecisaoDaData>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [resposta, setResposta] = useState<{ chave: string; previa: disponibilidade.PreviaDaReserva | null; motivo?: string } | null>(null);

  const turno = turnos.find((t) => t.id === turnoId) ?? turnos[0];
  const faixaIds = faixaIdsDe(turno, ordens);
  const convidados = inteiroPositivo(participantes);
  const editando = reserva !== null;
  const quando = editando ? null : quandoDoFormulario({ modo, data, ate, avulsas });

  // O pedido da prévia; `null` enquanto o formulário não está completo.
  const pedido = (() => {
    if (!salaId || !faixaIds.length) return null;
    const comParticipantes = convidados === undefined ? {} : { participantesPrevistos: convidados };
    if (reserva) {
      return escopo === "data"
        ? data
          ? ({ escopo: "data", id: reserva.id, salaId, data, faixaIds, ...comParticipantes } as const)
          : null
        : ({ escopo: "serie", id: reserva.id, salaId, faixaIds, ...comParticipantes } as const);
    }
    return quando ? { salaId, faixaIds, quando, ...comParticipantes } : null;
  })();
  const chave = JSON.stringify(pedido);

  useEffect(() => {
    if (!pedido) return;
    let vale = true;
    const espera = setTimeout(async () => {
      try {
        const r = reserva
          ? await acoes.previaDaAlteracao(pedido as disponibilidade.PedidoDePreviaDaAlteracao)
          : await acoes.previa(pedido as disponibilidade.PedidoDePreviaDaReserva);
        if (vale) setResposta(r.ok ? { chave, previa: r.dados } : { chave, previa: null, motivo: r.motivo });
      } catch (falha) {
        console.error(falha);
        if (vale) setResposta({ chave, previa: null, motivo: FALHA_AO_GRAVAR });
      }
    }, 200);
    return () => {
      vale = false;
      clearTimeout(espera);
    };
    // A prévia depende só do pedido; `chave` é ele serializado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const atual = resposta?.chave === chave ? resposta : null;
  const previa = atual?.previa ?? null;
  const decisoes = decisoesDaPrevia(previa, escolhidas);
  const pode = podeGravar({ previa, decisoes, confirmouCapacidade: confirmou, apenasLivres: editando });
  const conferindo = pedido !== null && atual === null;

  async function salvar() {
    if (!nome.trim()) return setErro("Diga quem pediu a reserva: a pessoa ou o setor.");
    if (!vinculo.trim()) return setErro("Diga o vínculo do responsável, como docente ou setor do campus.");
    if (convidados === undefined) return setErro("Informe quantos participantes são esperados, um número maior que zero.");
    if (!salaId || !pedido || !pode) return;
    setErro(null);
    const dados = {
      responsavelNome: nome.trim(),
      responsavelVinculo: vinculo.trim(),
      ...(contato.trim() ? { responsavelContato: contato.trim() } : {}),
      finalidade,
      participantesPrevistos: convidados,
      confirmarCapacidade: confirmou,
    };
    const resultado = await gravar<unknown>(async () => {
      if (!reserva) return acoes.registrar({ salaId, faixaIds, quando: quando!, ...retiradasEOutrasSalas(decisoes), ...dados });
      return acoes.alterar(
        escopo === "data"
          ? { escopo: "data", id: reserva.id, salaId, data, faixaIds, ...dados }
          : { escopo: "serie", id: reserva.id, salaId, faixaIds, ...dados },
      );
    });
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{reserva ? `Alterar reserva da ${reserva.sala.codigo}` : "Nova reserva"}</DialogTitle>
          <DialogDescription>
            O sistema confere se a sala está livre em cada data e se comporta os participantes.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {salas === null ? (
            <Notice tom="atencao" titulo="A lista de salas precisa do acesso aos cadastros.">
              Este perfil não consulta os cadastros, então não dá para escolher a sala.
            </Notice>
          ) : null}

          {reserva?.serie ? (
            <fieldset className="grid gap-2">
              <legend className="text-[12.5px] text-muted-foreground">O que alterar</legend>
              <RadioGroup value={escopo} onValueChange={(v) => setEscopo(v as "data" | "serie")} className="grid gap-2">
                <label className="flex items-center gap-2.5 text-sm">
                  <RadioGroupItem value="data" aria-label="Só esta data" />
                  Só esta data (ela sai da série)
                </label>
                <label className="flex items-center gap-2.5 text-sm">
                  <RadioGroupItem value="serie" aria-label="Esta e as seguintes da série" />
                  Esta e as seguintes da série, de hoje em diante
                </label>
              </RadioGroup>
            </fieldset>
          ) : null}

          <div className="flex flex-wrap items-end gap-4">
            <div className="grid gap-1.5">
              <Label className="text-[12.5px]">Sala</Label>
              <Select value={salaId === undefined ? "" : String(salaId)} onValueChange={(v) => setSalaId(Number(v))}>
                <SelectTrigger size="sm" className={SELECT} aria-label="Escolha a sala" disabled={!salas}>
                  <SelectValue placeholder="Sala" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {(salas ?? []).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.codigo} · {s.capacidade ?? "?"} cadeiras
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!editando || escopo === "data" ? (
              <div className="grid gap-1.5">
                <Label htmlFor="res-data" className="text-[12.5px]">
                  {editando ? "Data" : "Primeira data"}
                </Label>
                <Input id="res-data" type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="w-[168px]" />
              </div>
            ) : null}
            <div className="grid gap-1.5">
              <Label className="text-[12.5px]">Turno</Label>
              <Select
                value={String(turno.id)}
                onValueChange={(v) => {
                  setTurnoId(Number(v));
                  setOrdens([1]);
                }}
              >
                <SelectTrigger size="sm" className={SELECT} aria-label="Turno">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {turnos.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-1.5">
            <span className="text-[12.5px] text-muted-foreground">Faixas de horário</span>
            <div className="flex flex-wrap gap-1.5">
              {turno.faixas.map((f) => {
                const marcada = ordens.includes(f.ordem);
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={marcada}
                    onClick={() => setOrdens((o) => (marcada ? o.filter((x) => x !== f.ordem) : [...o, f.ordem].sort((x, y) => x - y)))}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors",
                      marcada
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/70",
                    )}
                  >
                    {f.ordem}ª · {f.inicio}
                  </button>
                );
              })}
            </div>
          </div>

          {!editando ? (
            <fieldset className="grid gap-2">
              <legend className="text-[12.5px] text-muted-foreground">Datas</legend>
              <RadioGroup value={modo} onValueChange={(v) => setModo(v as ModoDeDatas)} className="flex flex-wrap gap-3">
                {(Object.keys(ROTULO_DO_MODO) as ModoDeDatas[]).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value={m} aria-label={ROTULO_DO_MODO[m]} />
                    {ROTULO_DO_MODO[m]}
                  </label>
                ))}
              </RadioGroup>

              {modo === "toda_semana" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="res-ate" className="text-[12.5px]">
                    Repetir no mesmo dia da semana até
                  </Label>
                  <Input id="res-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="w-[168px]" />
                </div>
              ) : null}

              {modo === "datas_avulsas" ? (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="res-mais" className="text-[12.5px]">
                      Outra data
                    </Label>
                    <Input id="res-mais" type="date" value={novaAvulsa} onChange={(e) => setNovaAvulsa(e.target.value)} className="w-[168px]" />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (!novaAvulsa) return;
                      setAvulsas((a) => [...new Set([...a, novaAvulsa])].sort((x, y) => x.localeCompare(y)));
                      setNovaAvulsa("");
                    }}
                  >
                    <Plus />
                    Incluir data
                  </Button>
                  <div className="flex flex-wrap gap-1.5">
                    {avulsas.map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-label={`Retirar ${rotuloData(d)}`}
                        onClick={() => setAvulsas((a) => a.filter((x) => x !== d))}
                        className="rounded-lg border px-2 py-1 text-[12px]"
                      >
                        {rotuloData(d)} ✕
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </fieldset>
          ) : null}

          <div className="flex flex-wrap items-end gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="res-resp" className="text-[12.5px]">
                Responsável
              </Label>
              <Input id="res-resp" value={nome} placeholder="Pessoa ou setor" onChange={(e) => setNome(e.target.value)} className="w-[220px]" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="res-vinculo" className="text-[12.5px]">
                Vínculo
              </Label>
              <Input id="res-vinculo" value={vinculo} placeholder="Docente, setor…" onChange={(e) => setVinculo(e.target.value)} className="w-[170px]" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="res-contato" className="text-[12.5px]">
                Contato
              </Label>
              <Input id="res-contato" value={contato} placeholder="Ramal ou e-mail" onChange={(e) => setContato(e.target.value)} className="w-[170px]" />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div className="grid gap-1.5">
              <Label className="text-[12.5px]">Finalidade</Label>
              <Select value={finalidade} onValueChange={(v) => setFinalidade(v as disponibilidade.Finalidade)}>
                <SelectTrigger size="sm" className={SELECT} aria-label="Finalidade">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {disponibilidade.FINALIDADES.map((f) => (
                    <SelectItem key={f} value={f}>
                      {disponibilidade.ROTULO_DA_FINALIDADE[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="res-part" className="text-[12.5px]">
                Participantes
              </Label>
              <Input id="res-part" type="number" min={1} value={participantes} onChange={(e) => setParticipantes(e.target.value)} className="w-[120px]" />
            </div>
          </div>

          <div className="grid gap-2 rounded-xl border bg-secondary/40 p-3">
            <h3 className="text-[13px] font-semibold">Conferência</h3>
            {conferindo ? <p className="text-[12.5px] text-muted-foreground">Conferindo com o servidor…</p> : null}
            {atual?.motivo ? (
              <Notice tom="critico" titulo="Não deu para conferir a reserva.">
                {atual.motivo}
              </Notice>
            ) : null}
            {previa ? (
              <Conferencia
                previa={previa}
                decisoes={decisoes}
                editando={editando}
                confirmou={confirmou}
                onConfirmou={setConfirmou}
                onDecidir={(d, v) => setEscolhidas((e) => ({ ...e, [d]: v }))}
              />
            ) : null}
            {erro ? (
              <p role="alert" className="text-[13px] text-destructive">
                {erro}
              </p>
            ) : null}
            {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!pode || gravando}
            onClick={() => {
              limpar();
              void salvar();
            }}
          >
            {reserva ? "Salvar alteração" : "Salvar reserva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Conferencia({
  previa,
  decisoes,
  editando,
  confirmou,
  onConfirmou,
  onDecidir,
}: {
  previa: disponibilidade.PreviaDaReserva;
  decisoes: Record<string, DecisaoDaData>;
  editando: boolean;
  confirmou: boolean;
  onConfirmou: (v: boolean) => void;
  onDecidir: (data: string, v: DecisaoDaData) => void;
}) {
  const comUso = previa.datas.filter((d) => !d.livre);
  const menores = salasMenoresQueOsParticipantes(previa, decisoes);
  return (
    <>
      {previa.avisos.map((aviso) => (
        <Notice key={aviso} tom="atencao">
          {aviso}
        </Notice>
      ))}
      {previa.datas.length > 1 ? (
        <p className="text-[12.5px] text-muted-foreground">
          {previa.livres} de {previa.datas.length} datas livres: {previa.datas.map((d) => rotuloData(d.data)).join(" · ")}
        </p>
      ) : previa.livres === 1 ? (
        <Notice tom="ok" titulo="A sala está livre nessa data.">{""}</Notice>
      ) : null}

      {comUso.map((d) => (
        <div key={d.data} className="grid gap-1.5 rounded-lg border bg-card p-2.5">
          <div className="text-[13px]">
            <b>{rotuloData(d.data)}</b>{" "}
            {d.diaSemAula ? `é dia sem aula (${d.diaSemAula}).` : `a sala já tem uso: ${[...new Set(d.conflitos.map((c) => c.descricao))].join("; ")}.`}
          </div>
          {editando ? null : (
            <Select value={String(decisoes[d.data] ?? "retirar")} onValueChange={(v) => onDecidir(d.data, v === "retirar" ? "retirar" : Number(v))}>
              <SelectTrigger size="sm" className={SELECT} aria-label={rotuloData(d.data)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="retirar">Retirar esta data da reserva</SelectItem>
                {d.outrasSalas.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    Usar a {s.codigo} só nesta data ({s.capacidade ?? "?"} cadeiras)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      ))}

      {previa.precisaConfirmar || menores.length ? (
        <div className="grid gap-2">
          {previa.precisaConfirmar ? (
            <Notice tom="atencao" titulo="Os participantes passam da capacidade da sala.">
              {previa.capacidade.participantes} participantes para {previa.capacidade.capacidade} cadeiras. A reserva só grava com a sua confirmação.
            </Notice>
          ) : null}
          {menores.length ? (
            <Notice tom="atencao" titulo="Os participantes passam da capacidade da outra sala.">
              {previa.capacidade.participantes} participantes para {menores.map((s) => `${s.codigo} (${s.capacidade} cadeiras)`).join(", ")}. A reserva só grava com a sua confirmação.
            </Notice>
          ) : null}
          <label className="flex items-center gap-2 text-[13px]">
            <Checkbox checked={confirmou} onCheckedChange={(v) => onConfirmou(v === true)} aria-label="Confirmo e quero reservar assim mesmo" />
            Confirmo e quero reservar assim mesmo
          </label>
        </div>
      ) : null}
    </>
  );
}

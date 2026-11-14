"use client";

import { useState } from "react";
import Link from "next/link";

import { Notice } from "@/components/salas/notice";
import { FilterSelect } from "@/components/salas/filter-select";
import { Button } from "@/components/ui/button";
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

import { horariosPorTurno } from "../classes/detail-data";
import { turnos, type Turma, type Turno } from "../classes/classes-data";
import {
  ULTIMO_DIA_LETIVO,
  PRIMEIRO_DIA_LETIVO,
  DATA_HOJE,
} from "../calendar/calendar-data";
import {
  nomeDoDia,
  rotuloData,
  rotuloFaixas,
} from "../calendar/calendar-logic";
import {
  registrarExcecao,
  registrarRemanejamento,
  registrarTrocaPontual,
  desfazerExcecao,
  desfazerRemanejamento,
  desfazerTroca,
  type ResultadoEventualidade,
} from "../calendar/eventuality-store";
import {
  reservavelNaCelula,
  salasLivresEm,
  type CelulaOcupacao,
} from "../calendar/occupancy-logic";
import {
  tiposEventualidade,
  type TipoEventualidadeEscrita,
} from "./agenda-data";

function descricaoDaCelula(celula: CelulaOcupacao): string {
  switch (celula.tipo) {
    case "sem-aula":
      return `Dia sem aula: ${celula.texto}. A sala está livre e só aceita reservas.`
    case "indisponivel":
      return `A sala está indisponível nesta data (${celula.detalhe ?? celula.texto}).`
    case "reserva":
      return `Reserva: ${celula.texto} de ${celula.detalhe ?? "sem responsável"}.`
    case "fixo":
      return `Uso fixo no turno: ${celula.texto}.`
    case "fora":
      return `A turma da sala está fora nesta faixa (${celula.texto}), e a sala fica livre.`
    case "vaga":
      return "Aula vaga nesta faixa: a sala está livre."
    default:
      return "Faixa livre nesta data."
  }
}

/**
 * A ocorrência de uma sala numa faixa de um dia. É a única tela onde se desmente
 * o horário sem mexer nele: o que for registrado aqui vale só naquela data.
 */
export function OccurrenceDialog({
  sala,
  turno,
  data,
  periodo,
  celula,
  turmas,
  onFechar,
}: {
  sala: string;
  turno: Turno;
  data: string;
  periodo: number;
  celula: CelulaOcupacao;
  turmas: Turma[];
  onFechar: () => void;
}) {
  const [tipo, setTipo] = useState<TipoEventualidadeEscrita>("naoocorre");
  const [motivo, setMotivo] = useState("");
  const [para, setPara] = useState("");
  const [destino, setDestino] = useState({
    data,
    turno: turno as Turno,
    faixa: periodo,
    sala: "",
  });
  const [erro, setErro] = useState<string | null>(null);

  const passado = data < DATA_HOJE;
  const disciplina = (celula.detalhe ?? "").replace(" · encaixe", "");
  const horario = horariosPorTurno[turno].find((a) => a.periodo === periodo)?.horario;
  const dia = nomeDoDia(data);
  const titulo = `${sala} · ${dia ? `${dia}-feira, ` : ""}${rotuloData(data)} · ${periodo}ª aula da ${turno.toLowerCase()} (${horario})`;

  const reservas = new URLSearchParams({
    nova: "1",
    sala,
    data,
    turno,
    faixas: String(periodo),
  });

  /* Só entram as salas livres na faixa pedida — a pessoa não escolhe às cegas. */
  const candidatas = (
    tipo === "troca"
      ? salasLivresEm({ data, turno, faixas: [periodo], turmas }).livres
      : salasLivresEm({
          data: destino.data,
          turno: destino.turno,
          faixas: [destino.faixa],
          turmas,
        }).livres
  )
    .map((l) => l.sala.codigo)
    /*
     * Na troca a aula não pode ir para a sala de onde ela sai. No remanejamento a
     * própria sala é candidato: no outro dia, ou em outra faixa, ela pode estar
     * livre — e é para ela que a turma costuma voltar.
     */
    .filter((codigo) => tipo !== "troca" || codigo !== sala);

  function salvar(): void {
    const semMotivo = motivo.trim().length === 0
    if (tipo === "troca" && !para) {
      setErro("Nenhuma sala escolhida.");
      return
    }
    if (tipo === "rem" && (!destino.sala || !candidatas.includes(destino.sala))) {
      setErro("Nenhuma sala livre nessas faixas de horário.");
      return
    }
    let resultado: ResultadoEventualidade = { ok: true };
    if (tipo === "naoocorre" || tipo === "fora") {
      if (semMotivo) {
        setErro("Diga o motivo — é o que aparece na agenda para quem consultar.");
        return
      }
      resultado = registrarExcecao({
        data,
        turma: celula.turma ?? "",
        turno,
        tipo:
          tipo === "fora" ? "Turma fora numa data" : "Aula que não vai ocorrer",
        faixas: tipo === "fora" ? [] : [periodo],
        aTurnoTodo: tipo === "fora",
        motivo: motivo.trim(),
      });
    } else if (tipo === "troca") {
      resultado = registrarTrocaPontual({
        turma: celula.turma ?? "",
        disciplina,
        data,
        turno,
        faixas: [periodo],
        de: sala,
        para,
        motivo: motivo.trim(),
      });
    } else {
      resultado = registrarRemanejamento({
        turma: celula.turma ?? "",
        disciplina,
        data,
        turno,
        faixa: periodo,
        sala,
        dataDestino: destino.data,
        turnoDestino: destino.turno,
        faixaDestino: destino.faixa,
        salaDestino: destino.sala,
        motivo: motivo.trim(),
      });
    }
    if (!resultado.ok) {
      setErro(resultado.motivo);
      return
    }
    onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {celula.turma
              ? "Ocorrência · registre uma eventualidade só para esta data"
              : "Ocorrência nesta faixa"}
          </DialogDescription>
        </DialogHeader>

        {celula.turma ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Turma</dt>
            <dd>{celula.turma}</dd>
            <dt className="text-muted-foreground">Disciplina</dt>
            <dd>{disciplina}</dd>
            <dt className="text-muted-foreground">Sala nesta data</dt>
            <dd className="font-mono">{sala}</dd>
          </dl>
        ) : (
          <p className="text-sm">{descricaoDaCelula(celula)}</p>
        )}

        {celula.eventualidadeId && celula.turma ? (
          <Notice tom="info" titulo="Esta ocorrência já tem uma eventualidade.">
            {celula.texto}
            {celula.detalhe ? ` · ${celula.detalhe}` : ""}. Cada ocorrência tem no
            máximo uma eventualidade: para registrar outra, desfaça esta antes.
          </Notice>
        ) : null}

        {passado ? (
          <Notice tom="info" titulo="Data passada: só consulta.">
            Eventualidade nenhuma muda o que já aconteceu.
          </Notice>
        ) : null}

        {celula.turma && !celula.eventualidadeId && !passado ? (
          <>
            <fieldset className="grid gap-2">
              <legend className="text-[12.5px] text-muted-foreground">
                O que acontece nesta data?
              </legend>
              <RadioGroup
                value={tipo}
                onValueChange={(v) => setTipo(v as TipoEventualidadeEscrita)}
                className="grid gap-2"
              >
                {tiposEventualidade.map((opcao) => (
                  <label
                    key={opcao.id}
                    className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60"
                  >
                    <RadioGroupItem
                      value={opcao.id}
                      aria-label={opcao.titulo}
                      className="mt-0.5"
                    />
                    <span className="grid">
                      <b className="font-medium">{opcao.titulo}</b>
                      <span className="text-[12.5px] text-muted-foreground">
                        {opcao.descricao}
                      </span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            </fieldset>

            {tipo === "troca" ? (
              <FilterSelect
                rotulo="Sala que recebe a aula"
                legenda="Escolha a sala"
                valor={para}
                opcoes={candidatas}
                onChange={setPara}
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
                    min={PRIMEIRO_DIA_LETIVO}
                    max={ULTIMO_DIA_LETIVO}
                    onChange={(e) =>
                      e.target.value &&
                      setDestino((d) => ({
                        ...d,
                        data: e.target.value,
                        /* A sala escolhida vale para a data escolhida: mudou o dia, reescolhe. */
                        sala: "",
                      }))
                    }
                    className="w-[168px]"
                  />
                </div>
                <FilterSelect
                  rotulo="Turno do destino"
                  legenda="Turno"
                  valor={destino.turno}
                  opcoes={turnos}
                  onChange={(v) =>
                    setDestino((d) => ({ ...d, turno: v as Turno, sala: "" }))
                  }
                />
                <FilterSelect
                  rotulo="Faixa do destino"
                  legenda="Faixa"
                  valor={String(destino.faixa)}
                  opcoes={horariosPorTurno[destino.turno].map((a) => String(a.periodo))}
                  rotuloDe={(p) => `${p}ª aula`}
                  onChange={(v) =>
                    setDestino((d) => ({ ...d, faixa: Number(v), sala: "" }))
                  }
                />
                <FilterSelect
                  rotulo="Sala no destino"
                  legenda="Escolha a sala"
                  valor={destino.sala}
                  opcoes={candidatas}
                  onChange={(codigo) => setDestino((d) => ({ ...d, sala: codigo }))}
                />
              </div>
            ) : null}

            <div className="grid gap-1.5">
              <Label htmlFor="ev-motivo" className="text-[12.5px]">
                Motivo
              </Label>
              <Input
                id="ev-motivo"
                value={motivo}
                placeholder="Ex.: docente em capacitação"
                onChange={(e) => setMotivo(e.target.value)}
              />
            </div>

            {erro ? (
              <p role="alert" className="text-[13px] text-destructive">
                {erro}
              </p>
            ) : null}
          </>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Fechar
          </Button>
          {celula.eventualidadeId && celula.turma && !passado ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const id = celula.eventualidadeId!;
                if (id.startsWith("excecao") || /^e\d+$/.test(id)) desfazerExcecao(id);
                else if (id.startsWith("troca")) desfazerTroca(id);
                else desfazerRemanejamento(id);
                onFechar();
              }}
            >
              Desfazer
            </Button>
          ) : null}
          {celula.turma && !celula.eventualidadeId && !passado ? (
            <Button type="button" onClick={salvar}>
              Registrar eventualidade
            </Button>
          ) : null}
          {!celula.turma && reservavelNaCelula(celula) && !passado ? (
            <Button asChild>
              <Link href={`/salas/reservas?${reservas.toString()}`}>
                Reservar esta faixa
              </Link>
            </Button>
          ) : null}
          {celula.tipo === "reserva" && celula.reservaId && !passado ? (
            <Button asChild variant="outline">
              <Link href={`/salas/reservas?reserva=${celula.reservaId}`}>
                Alterar reserva
              </Link>
            </Button>
          ) : null}
        </DialogFooter>

        {celula.turma && !passado ? (
          <p className="text-[12.5px] text-muted-foreground">
            A eventualidade vale {rotuloFaixas(turno, [periodo])} de{" "}
            {rotuloData(data)} — no dia seguinte a aula volta à sala de sempre.
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

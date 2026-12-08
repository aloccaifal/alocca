"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "cn";

import { alocacao, type cadastros } from "@aloca/contracts";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chaveDoNome } from "@/lib/turmas/nome";

import type { AcoesDaTurma } from "./acoes";
import { Recusa, useGravacao, type SalaParaEscolha } from "./class-data-dialogs";
import type { Turno } from "./classes-data";
import { rotuloDoHorario } from "./db-view";
import { dias, type Dia } from "./detail-data";
import type { AulaGrade } from "./detail-logic";
import { propostaDoBanco, type PropostaAula } from "./lesson-editor";
import { codigoDaTurma } from "./logic";

const SABADO = "Sábado" as Dia;

/**
 * A aula da célula, com todas as faixas dela e o turno delas (o contraturno, se for o
 * caso); a vaga traz só o dia e a faixa clicada, no turno da turma.
 */
function propostaDe(aula: AulaGrade | null, turma: alocacao.TurmaDetalhada): PropostaAula {
  const base = {
    disciplina: "",
    docente: "",
    alunos: null,
    local: "referencia",
    turno: turma.turno.nome as Turno,
    dia: aula?.dia ?? dias[0],
    faixas: aula ? [aula.periodo] : [],
  };
  if (!aula || aula.aulaId === undefined) return base;

  for (const d of turma.disciplinas) {
    const doBanco = d.aulas.find((a) => a.id === aula.aulaId);
    if (doBanco)
      return {
        ...base,
        disciplina: d.disciplina.nome,
        docente: d.docentes.join(" / "),
        local: doBanco.laboratorioNoHorario ?? "referencia",
        turno: (doBanco.faixas[0]?.turno ?? turma.turno.nome) as Turno,
        faixas: doBanco.faixas.map((f) => f.ordem).sort((a, b) => a - b),
      };
  }
  return base;
}

function FieldSelect({
  rotulo,
  valor,
  opcoes,
  onChange,
}: {
  rotulo: string;
  valor: string;
  opcoes: { valor: string; rotulo: string }[];
  onChange: (valor: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{rotulo}</Label>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger aria-label={rotulo} className="bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * O aviso da página quando a aula gravada ficou sem sala, com o motivo do serviço (RN24). Na aula de
 * laboratório, a sala ocupada é o laboratório, e o aviso diz qual (RF023).
 */
export function avisoSemSala(disciplina: string, motivo: alocacao.MotivoSemSala, laboratorio?: string | null): string {
  const porque =
    motivo === "sala_ocupada" && laboratorio ? `Laboratório ${laboratorio} ocupado` : alocacao.ROTULO_DO_MOTIVO_SEM_SALA[motivo];
  return `A aula de ${disciplina} ficou sem sala: ${porque}. Ela recebe sala em Encaixes.`;
}

/**
 * Inclui, altera ou exclui uma aula da turma. Quem confere choque e sala é o serviço: o
 * diálogo só exige a disciplina e uma faixa, e mostra a recusa como veio.
 */
export function LessonDialog({
  turma,
  turnos,
  aula,
  salas,
  salvar,
  excluir,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  /** Os turnos do semestre com as faixas: o da turma e os de contraturno. */
  turnos: cadastros.TurnoComFaixas[];
  /** A célula clicada; `null` para incluir pelo botão. */
  aula: AulaGrade | null;
  /** As salas ativas do cadastro; aqui entram os laboratórios com nome no horário. */
  salas: SalaParaEscolha[];
  salvar: AcoesDaTurma["salvarAula"];
  excluir: AcoesDaTurma["excluirAula"];
  /** Com a mensagem, se a aula ficou sem sala. */
  onFechar: (aviso?: string) => void;
}) {
  const [original] = useState<PropostaAula>(() => propostaDe(aula, turma));
  const [proposta, setProposta] = useState<PropostaAula>(original);
  const { gravando, recusa, gravar } = useGravacao();
  // Excluir apaga a aula do banco: o primeiro clique só avisa.
  const [confirmando, setConfirmando] = useState(false);

  const aulaId = aula?.aulaId;
  const existente = aulaId !== undefined;
  const codigo = codigoDaTurma(turma.nome);
  const laboratorios = salas.filter((s) => s.tipo === "laboratorio" && s.nomeNoHorario);
  // O laboratório que a aula já tem e não é o nome no horário de um laboratório do cadastro continua na lista.
  const labDaAula =
    original.local !== "referencia" && !laboratorios.some((s) => s.nomeNoHorario === original.local) ? original.local : null;
  const daTurma = turma.disciplinas.find(
    (d) => chaveDoNome(d.disciplina.nome) === chaveDoNome(proposta.disciplina),
  );
  const faixas = turnos.find((t) => t.nome === proposta.turno)?.faixas ?? [];
  // Salvar sem mudança alteraria a aula à toa: ela viraria manual e sairia das importações do PDF.
  const mudou =
    !existente ||
    chaveDoNome(proposta.disciplina) !== chaveDoNome(original.disciplina) ||
    proposta.turno !== original.turno ||
    proposta.dia !== original.dia ||
    proposta.faixas.join(",") !== original.faixas.join(",") ||
    proposta.local !== original.local;
  const pronta = proposta.disciplina.trim() !== "" && proposta.faixas.length > 0 && mudou;

  function mudar<K extends keyof PropostaAula>(campo: K, valor: PropostaAula[K]) {
    setProposta((p) => ({ ...p, [campo]: valor }));
  }

  async function gravarAula() {
    const p = propostaDoBanco(proposta, {
      turmaId: turma.id,
      disciplinas: turma.disciplinas.map((d) => ({ id: d.id, disciplina: d.disciplina.nome })),
      turnos,
      aulaId,
    });
    const resultado = await gravar(() => salvar(p));
    if (!resultado.ok) return;
    const { motivoSemSala } = resultado.dados;
    const laboratorio = p.laboratorioNoHorario
      ? (laboratorios.find((s) => s.nomeNoHorario === p.laboratorioNoHorario)?.codigo ?? p.laboratorioNoHorario)
      : null;
    onFechar(motivoSemSala ? avisoSemSala(daTurma?.disciplina.nome ?? p.disciplina, motivoSemSala, laboratorio) : undefined);
  }

  async function tirar() {
    if (aulaId === undefined) return;
    const resultado = await gravar(() => excluir(aulaId));
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {existente && aula ? `Aula de ${aula.disciplina}` : `Incluir aula na ${codigo}`}
          </DialogTitle>
          <DialogDescription>
            {aula
              ? `${codigo} · ${aula.dia.toLowerCase()}-feira, ${aula.periodo}ª aula da ${proposta.turno.toLowerCase()}`
              : "A aula entra na grade da turma e recebe a sala de referência, exceto em laboratório."}
          </DialogDescription>
        </DialogHeader>

        <datalist id="disciplinas-da-turma">
          {turma.disciplinas.map((d) => (
            <option key={d.id} value={d.disciplina.nome} />
          ))}
        </datalist>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="aula-disciplina">Disciplina</Label>
            <Input
              id="aula-disciplina"
              list="disciplinas-da-turma"
              value={proposta.disciplina}
              placeholder="Escolha ou digite"
              autoComplete="off"
              onChange={(e) => mudar("disciplina", e.target.value)}
            />
            <span className="text-xs text-muted-foreground">
              Uma disciplina nova passa a fazer parte da turma (RN02).
            </span>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="aula-docente">
              Docente <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Input
              id="aula-docente"
              // O docente de uma disciplina que a turma já tem muda em Disciplinas e salas.
              value={daTurma ? daTurma.docentes.join(" / ") : proposta.docente}
              disabled={Boolean(daTurma)}
              onChange={(e) => mudar("docente", e.target.value)}
            />
            <span className="text-xs text-muted-foreground">
              {daTurma
                ? "O docente de uma disciplina da turma muda em Disciplinas e salas."
                : "Separe os nomes com /."}
            </span>
          </div>

          <FieldSelect
            rotulo="Turno"
            valor={proposta.turno}
            opcoes={turnos.map((t) => ({
              valor: t.nome,
              rotulo: `${t.nome} — ${t.nome === turma.turno.nome ? "turno da turma" : "contraturno"}`,
            }))}
            // As faixas são de um turno só: trocar o turno limpa as marcadas.
            onChange={(t) => setProposta((p) => ({ ...p, turno: t as Turno, faixas: [] }))}
          />

          <FieldSelect
            rotulo="Dia"
            valor={proposta.dia}
            // O sábado só aparece na aula que já é de sábado: a grade nova é de segunda a sexta.
            opcoes={(original.dia === SABADO ? [...dias, SABADO] : [...dias]).map((d) => ({
              valor: d,
              rotulo: d === SABADO ? d : `${d}-feira`,
            }))}
            onChange={(d) => mudar("dia", d as Dia)}
          />

          {/* Na aula que já existe, outro laboratório leva a aula para ele (RF023). */}
          <FieldSelect
            rotulo="Onde ocorre"
            valor={proposta.local}
            opcoes={[
              {
                valor: "referencia",
                rotulo: `Na sala de referência${
                  turma.salaReferencia
                    ? ` (${turma.salaReferencia.codigo})`
                    : " (a turma ainda não tem)"
                }`,
              },
              ...(labDaAula ? [{ valor: labDaAula, rotulo: `${labDaAula} (como está no horário)` }] : []),
              ...laboratorios.map((s) => ({
                valor: s.nomeNoHorario as string,
                rotulo: `Laboratório ${s.codigo} · ${s.capacidade === null ? "capacidade desconhecida" : `${s.capacidade} cadeiras`}`,
              })),
            ]}
            onChange={(local) => mudar("local", local)}
          />
        </div>

        <div>
          <span className="text-[13px] font-semibold text-foreground">
            Faixas de horário da {proposta.turno.toLowerCase()}
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {faixas.map((faixa) => {
              const marcada = proposta.faixas.includes(faixa.ordem);
              return (
                <button
                  key={faixa.id}
                  type="button"
                  aria-pressed={marcada}
                  onClick={() =>
                    setProposta((p) => ({
                      ...p,
                      faixas: marcada
                        ? p.faixas.filter((f) => f !== faixa.ordem)
                        : [...p.faixas, faixa.ordem].sort((a, b) => a - b),
                    }))
                  }
                  className={cn(
                    "rounded-full border px-3 py-1 text-[12.5px] font-semibold",
                    marcada
                      ? "border-transparent bg-primary text-primary-foreground"
                      : "border-border bg-background hover:bg-secondary",
                  )}
                >
                  {faixa.ordem}ª · {rotuloDoHorario(faixa.inicio)}
                </button>
              );
            })}
          </div>
        </div>

        {confirmando ? (
          <p className="rounded-[10px] border border-warning-border bg-warning-bg px-3 py-2 text-[13px] text-warning">
            Isso apaga a aula da grade e a sala dela, e não tem volta.
          </p>
        ) : null}
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          {existente ? (
            <Button
              type="button"
              variant="outline"
              className="me-auto text-destructive"
              disabled={gravando}
              onClick={confirmando ? tirar : () => setConfirmando(true)}
            >
              <Trash2 className="size-4" />
              {confirmando ? "Confirmar exclusão" : "Excluir aula"}
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={() => onFechar()}>
            Cancelar
          </Button>
          <Button type="button" onClick={gravarAula} disabled={!pronta || gravando}>
            {existente ? "Salvar" : "Incluir aula"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

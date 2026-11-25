"use client";

import { useState } from "react";
import { FileSpreadsheet, ListChecks, Plus, Search, TriangleAlert } from "lucide-react";
import { horario } from "@aloca/contracts";

import { EmptyState } from "@/components/shared/empty-state";
import { FilterChip } from "@/components/shared/filter-chip";
import { MetricCard } from "@/components/shared/metric-card";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip, type Tom } from "@/components/shared/status-chip";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { motivoDaPendencia } from "../backlog/derive";
import { rotuloData } from "../calendar/calendar-logic";

const TOM: Record<horario.TipoDeMudanca, Tom> = { em_conflito: "critico", alterada: "info", incluida: "ok", removida: "neutro" };

/** "1ª" ou "1ª–2ª". */
export const rotuloDasFaixas = (ordens: number[]) => (ordens.length > 1 ? `${ordens[0]}ª–${ordens[ordens.length - 1]}ª` : `${ordens[0]}ª`);

/**
 * O que a nova versão do horário muda, como o serviço diz (RF026, RF027): na prévia, antes de gravar, e
 * logo depois da importação. A alterada inclui a em conflito: a que ficou sem a sala que tinha.
 */
export function VersionChanges({ resultado, titulo }: { resultado: horario.ResultadoDaImportacao; titulo?: string }) {
  const [tipo, setTipo] = useState<horario.TipoDeMudanca | "">("");
  const [termo, setTermo] = useState("");

  const base = resultado.mudancas;
  const conta = (t: horario.TipoDeMudanca) => base.filter((m) => m.tipo === t).length;
  const busca = termo.trim().toLowerCase();
  const lista = base.filter(
    (m) => (!tipo || m.tipo === tipo) && (!busca || `${m.turma.nome} ${m.disciplina}`.toLowerCase().includes(busca)),
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          icone={ListChecks}
          valor={base.length}
          rotulo="mudanças nesta versão"
          assunto="mudanças"
          explicacao="Aula que entrou, saiu ou mudou de disciplina, docente ou horário em relação à grade que estava valendo."
        />
        <MetricCard
          icone={TriangleAlert}
          valor={conta("em_conflito")}
          rotulo="aulas em conflito"
          assunto="conflitos"
          explicacao="A aula mudou de faixa e a sala que tinha está ocupada na nova: ficou sem sala. É o que impede divulgar o mapa."
          tom={conta("em_conflito") ? "alerta" : "neutro"}
        />
        <MetricCard icone={Plus} valor={conta("incluida")} rotulo="aulas incluídas" assunto="inclusões" explicacao="Faixa que estava vaga, ou turma que o horário não tinha." />
        <MetricCard
          icone={FileSpreadsheet}
          valor={conta("alterada") + conta("em_conflito")}
          rotulo="aulas alteradas"
          assunto="alterações"
          explicacao="A mesma disciplina passou para outro dia, faixa ou laboratório. Inclui as aulas em conflito."
        />
      </div>

      {resultado.pendencias.length ? (
        <Notice tom="atencao" titulo={resultado.pendencias.length === 1 ? "1 aula do arquivo não entra." : `${resultado.pendencias.length} aulas do arquivo não entram.`}>
          {resultado.pendencias.map((p) => (
            <span key={`${p.turma}|${p.disciplina}|${p.dia}|${p.faixas.join(",")}`} className="block">
              {`${p.turma} · ${p.disciplina} · ${p.dia} ${rotuloDasFaixas(p.faixas)}: ${motivoDaPendencia[p.motivo]}`}
            </span>
          ))}
        </Notice>
      ) : null}

      {resultado.eventualidadesSemOcorrencia.length ? (
        <Notice tom="atencao" titulo="Eventualidades que ficam sem a aula: viram pendência até serem desfeitas (RN57).">
          {resultado.eventualidadesSemOcorrencia.map((e) => (
            <span key={e.id} className="block">
              {`${rotuloData(e.data)} · ${e.turma.nome} · ${e.descricao}`}
            </span>
          ))}
        </Notice>
      ) : null}

      <SectionCard>
        <SectionTitle
          titulo={titulo ?? `Versão ${resultado.versao} · vale a partir de ${rotuloData(resultado.inicio)}`}
          descricao={`${resultado.mantidas} mantidas · ${resultado.encerradas} encerradas · ${resultado.novas} novas.`}
          extra={
            <span className="text-[13px] text-muted-foreground">
              {lista.length} de {base.length} mudanças
            </span>
          }
        />
        <div className="flex flex-wrap items-center gap-2.5 px-6 pt-5 pb-3.5">
          <div className="relative min-w-[220px] max-w-[340px] flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar turma ou disciplina"
              aria-label="Buscar turma ou disciplina"
              className="h-9 bg-card pr-2.5 pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <FilterChip rotulo="Todas" quantidade={base.length} ativo={tipo === ""} onClick={() => setTipo("")} />
            {horario.TIPOS_DE_MUDANCA.map((t) => (
              <FilterChip key={t} rotulo={horario.ROTULO_DA_MUDANCA[t]} quantidade={conta(t)} ativo={tipo === t} onClick={() => setTipo(t)} />
            ))}
          </div>
        </div>
        {lista.length === 0 ? (
          <EmptyState
            titulo={base.length === 0 ? "Nenhuma mudança" : "Nenhuma mudança com esse filtro"}
            texto={base.length === 0 ? "O arquivo não muda nada na grade que está valendo." : "Mude a busca ou o tipo de mudança."}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[14%]">Mudança</TableHead>
                <TableHead className="w-[14%]">Turma</TableHead>
                <TableHead className="w-[20%]">Disciplina</TableHead>
                <TableHead className="w-[24%]">Antes</TableHead>
                <TableHead>Depois</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((m, i) => (
                <TableRow key={`${m.tipo}|${m.turma.id}|${m.disciplina}|${i}`}>
                  <TableCell>
                    <StatusChip tom={TOM[m.tipo]}>{horario.ROTULO_DA_MUDANCA[m.tipo]}</StatusChip>
                  </TableCell>
                  <TableCell className="font-semibold">{m.turma.nome}</TableCell>
                  <TableCell>{m.disciplina}</TableCell>
                  <TableCell className="text-muted-foreground">{m.antes ?? "—"}</TableCell>
                  <TableCell>{m.depois ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { FileSpreadsheet, ListChecks, Plus, Search, TriangleAlert } from "lucide-react";

import { MetricCard } from "@/components/salas/metric-card";
import { Notice } from "@/components/salas/notice";
import { ImportDialog } from "@/components/salas/import/import-dialog";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip, type Tom } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "cn";

import { configHorarioOficial, mudancasFiltradas, tiposMudanca, type TipoMudanca } from "./schedule-logic";
import { explicacoesHorario } from "./schedule-data";
import { useAvisoHorario, useImportesHorario, ultimaVersao } from "./schedule-store";

const TOM_POR_TIPO: Record<string, Tom> = {
  "Em conflito": "critico",
  Alterada: "info",
  Incluída: "ok",
  Removida: "neutro",
}

/**
 * O horário que a coordenação publica. A importação escreve na grade e registra a
 * versão com o que mudou; a segunda aba é a conferência dessa versão antes de
 * alguém confiar na grade nova.
 */
export function SchedulePanel({ abaInicial = "importacao" }: { abaInicial?: string }) {
  const aviso = useAvisoHorario();
  const importes = useImportesHorario();
  const [aba, setAba] = useState(abaInicial);
  const [aberta, setAberta] = useState(false);

  return (
    <>
      {aviso ? (
        <div role="status" className="mb-4">
          <Notice tom="ok" titulo="O horário gravou.">
            {aviso}
          </Notice>
        </div>
      ) : null}

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList>
          <TabsTrigger value="importacao">Importação</TabsTrigger>
          <TabsTrigger value="versao">Nova versão do horário</TabsTrigger>
        </TabsList>

        <TabsContent value="importacao">
          <SectionCard>
            <SectionTitle
              titulo="Importar o horário oficial"
              descricao="Uma linha por aula. Nada entra na grade antes da prévia ser confirmada."
              info={{ assunto: "laboratórios", texto: explicacoesHorario.laboratorios }}
              acao={
                <Button type="button" size="sm" onClick={() => setAberta(true)}>
                  Importar por planilha
                </Button>
              }
            />
            <div className="px-5 pb-5">
              <Notice tom="info" titulo="O que a planilha precisa trazer">
                {explicacoesHorario.tela}
              </Notice>
            </div>
          </SectionCard>

          <SectionCard>
            <SectionTitle titulo="Importações deste semestre" />
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[28%]">Arquivo</TableHead>
                  <TableHead className="w-[30%]">Curso e turno</TableHead>
                  <TableHead className="w-[22%]">Enviado em</TableHead>
                  <TableHead>Versão</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {importes.map((imp) => (
                  <TableRow key={`${imp.arquivo}-${imp.versao}`}>
                    <TableCell className="font-mono text-[13px]">{imp.arquivo}</TableCell>
                    <TableCell>{imp.cursoTurno}</TableCell>
                    <TableCell className="text-[13px]">
                      {imp.em} <span className="text-muted-foreground">por {imp.por}</span>
                    </TableCell>
                    <TableCell>
                      <StatusChip tom={imp.versao > 1 ? "info" : "neutro"}>versão {imp.versao}</StatusChip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SectionCard>
        </TabsContent>

        <TabsContent value="versao">
          <ChangesTab />
        </TabsContent>
      </Tabs>

      {aberta ? (
        <ImportDialog cfg={configHorarioOficial()} onFechar={() => setAberta(false)} onGravado={() => setAberta(false)} />
      ) : null}
    </>
  );
}

/**
 * O que a última versão mudou. Cada linha diz o que estava e o que passou a estar;
 * o que virou conflito tem caminho para Encaixes, porque é lá que se resolve sala.
 */
function ChangesTab() {
  const versao = ultimaVersao();
  const [tipo, setTipo] = useState<TipoMudanca | "">("");
  const [termo, setTermo] = useState("");

  const base = versao.mudancas;
  const lista = mudancasFiltradas(base, { tipo, termo });
  const conflitos = base.filter((m) => m.tipo === "Em conflito").length;

  return (
    <>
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
          valor={conflitos}
          rotulo="aulas em conflito"
          assunto="conflitos"
          explicacao="Duas turmas passaram a ocupar a mesma sala no mesmo dia e faixa. É o que impede divulgar o mapa."
          tom={conflitos ? "alerta" : "neutro"}
        />
        <MetricCard
          icone={Plus}
          valor={versao.incluidas}
          rotulo="aulas incluídas"
          assunto="inclusões"
          explicacao="Faixa que estava vaga, ou turma que o horário não tinha."
        />
        <MetricCard
          icone={FileSpreadsheet}
          valor={versao.alteradas}
          rotulo="aulas alteradas"
          assunto="alterações"
          explicacao="A mesma faixa passou a dizer outra disciplina, outro docente ou outro horário."
        />
      </div>

      <SectionCard>
        <SectionTitle
          titulo={`Versão ${versao.versao} · ${versao.em}`}
          descricao={`${explicacoesHorario.mudancas} Trazida por ${versao.por}.`}
          extra={
            <span className="text-[13px] text-muted-foreground">
              {lista.length} de {base.length} mudanças
            </span>
          }
        />

        <div className="flex flex-wrap items-center gap-2.5 px-5 pb-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[280px]">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar turma ou disciplina"
              aria-label="Buscar turma ou disciplina"
              className="h-9 bg-secondary pr-2.5 pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip rotulo={`Todas ${base.length}`} ativo={tipo === ""} onClick={() => setTipo("")} />
            {tiposMudanca.map((t) => (
              <Chip
                key={t}
                rotulo={`${t} ${base.filter((m) => m.tipo === t).length}`}
                ativo={tipo === t}
                onClick={() => setTipo(t)}
              />
            ))}
          </div>
        </div>

        {lista.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-[15px] font-semibold">
              {base.length === 0 ? "Nenhuma mudança registrada" : "Nenhuma mudança com esse filtro"}
            </p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {base.length === 0
                ? "Importe o horário oficial para ver aqui o que ele mudou na grade."
                : "Mude a busca ou o tipo de mudança."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[14%]">Mudança</TableHead>
                <TableHead className="w-[12%]">Turma</TableHead>
                <TableHead className="w-[22%]">Disciplina</TableHead>
                <TableHead className="w-[24%]">Antes</TableHead>
                <TableHead>Depois</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((m, i) => (
                <TableRow key={`${m.turma}-${m.disc}-${i}`}>
                  <TableCell>
                    <StatusChip tom={TOM_POR_TIPO[m.tipo] ?? "neutro"}>{m.tipo}</StatusChip>
                  </TableCell>
                  <TableCell className="font-semibold">{m.turma}</TableCell>
                  <TableCell>{m.disc}</TableCell>
                  <TableCell className="text-[13px] text-muted-foreground">{m.antes}</TableCell>
                  <TableCell className="text-[13px]">
                    {m.depois}
                    {m.tipo === "Em conflito" ? (
                      <Button type="button" variant="outline" size="sm" className="ml-2" asChild>
                        <Link href="/alocacao/encaixes">Encaixes</Link>
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </>
  );
}

function Chip({ rotulo, ativo, onClick }: { rotulo: string; ativo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "rounded-md px-3 py-1 text-[12.5px] transition-colors",
        ativo ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:bg-secondary",
      )}
    >
      {rotulo}
    </button>
  );
}

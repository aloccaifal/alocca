"use client";

import Link from "next/link";
import { useState } from "react";
import {
  FileSpreadsheet,
  ListChecks,
  Plus,
  Search,
  TriangleAlert,
} from "lucide-react";

import { MetricCard } from "@/components/shared/metric-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChip } from "@/components/shared/filter-chip";
import { Notice } from "@/components/shared/notice";
import { FileDrop } from "@/components/shared/file-drop";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip, type Tom } from "@/components/shared/status-chip";
import { WizardSteps } from "@/components/shared/wizard-steps";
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
import { registrarPendenciasDaImportacao } from "@/components/backlog/store";
import { importarHorarioAction } from "@/lib/official-schedule/actions";
import { planilhaPayload, type SemestreDaImportacao } from "@/lib/official-schedule/payload";

import {
  conferirLinhas,
  lerPlanilha,
  linhasValidas,
  planilhaModelo,
  type ConfigImportacao,
  type LinhaConferida,
  type LinhaPlanilha,
} from "../import/spreadsheet";

import {
  configHorarioOficial,
  contarMudancas,
  gravarPlanilhaNaTela,
  mudancasFiltradas,
  tiposMudanca,
  type LinhaHorario,
  type TipoMudanca,
} from "./schedule-logic";
import { explicacoesHorario, periodoDoHorario } from "./schedule-data";
import { hydrateFromDatabase } from "./hydrate-schedule";
import { PdfImportFlow, SEM_SEMESTRE } from "./pdf-import-flow";
import {
  useScheduleNotice,
  useScheduleImports,
  latestVersion,
} from "./schedule-store";

const TONE_BY_TYPE: Record<string, Tom> = {
  "Em conflito": "critico",
  Alterada: "info",
  Incluída: "ok",
  Removida: "neutro",
};

const STEPS = ["Selecionar arquivo", "Conferir prévia"];

type TurnosDoSemestre = { nome: string; faixas: { ordem: number; inicio: string; fim: string }[] }[];

export function SchedulePanel({
  initialTab: abaInicial = "importacao",
  turnos = null,
  semestre = null,
}: {
  initialTab?: string;
  /** O semestre de trabalho do banco; nulo sem um, e então a importação não grava. */
  semestre?: SemestreDaImportacao | null;
  /** As faixas de horário do semestre no banco, para a planilha; nulas sem acesso a elas. */
  turnos?: TurnosDoSemestre | null;
}) {
  const notice = useScheduleNotice();
  const [tab, setTab] = useState(abaInicial);

  return (
    <>
      {notice ? (
        <div role="status" className="mb-4">
          <Notice tom="ok" titulo="O horário gravou.">
            {notice}
          </Notice>
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="importacao">Importação</TabsTrigger>
          <TabsTrigger value="versao">Nova versão do horário</TabsTrigger>
        </TabsList>

        <TabsContent value="importacao">
          <ImportTab turnos={turnos} semestre={semestre} />
        </TabsContent>

        <TabsContent value="versao">
          <ChangesTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ImportTab({ turnos, semestre }: { turnos: TurnosDoSemestre | null; semestre: SemestreDaImportacao | null }) {
  const cfg = configHorarioOficial();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const importRecords = useScheduleImports();

  const [step, setStep] = useState<0 | 1>(0);
  const [file, setFile] = useState("");
  const [rows, setRows] = useState<LinhaPlanilha[] | null>(null);
  const [error, setError] = useState("");
  // O PDF não passa pelo leitor de planilha: vira diálogo próprio, com conferência à parte.
  const [pdf, setPdf] = useState<File | null>(null);

  function receive(receivedFile: File | undefined) {
    if (!receivedFile) return;
    if (/\.pdf$/i.test(receivedFile.name)) {
      setError("");
      setPdf(receivedFile);
      return;
    }
    if (!/\.csv$/i.test(receivedFile.name)) {
      setError(
        "Envie o PDF do horário oficial ou um CSV (UTF-8) no formato da planilha modelo.",
      );
      setRows(null);
      setFile(receivedFile.name);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError("Não foi possível abrir o arquivo.");
    reader.onload = () => {
      const result = lerPlanilha(String(reader.result ?? ""), cfg);
      if (result.erro) {
        setError(result.erro);
        setRows(null);
      } else {
        setError("");
        setRows(result.linhas!);
      }
      setFile(receivedFile.name);
    };
    reader.readAsText(receivedFile, "utf-8");
  }

  function useExample() {
    setError("");
    setFile("horario_oficial_exemplo.csv");
    setRows(
      cfg.exemplo.map((raw, i) => ({
        n: i + 2,
        bruta: Object.fromEntries(
          Object.entries(raw).map(([chave, valor]) => [
            chave,
            String(valor ?? ""),
          ]),
        ),
      })),
    );
  }

  // O modelo em CSV vive aqui, junto de quem o lê: sem isso, a tela precisaria de um segundo
  // botão no cabeçalho abrindo outro diálogo de planilha.
  function downloadTemplate() {
    try {
      const url = URL.createObjectURL(
        new Blob([planilhaModelo(cfg)], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = cfg.arquivoModelo;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("O navegador bloqueou o download da planilha modelo.");
    }
  }

  function discard() {
    setSaveError("");
    setStep(0);
    setFile("");
    setRows(null);
    setError("");
    setPdf(null);
  }

  const checked = step === 1 && rows ? conferirLinhas(cfg, rows) : [];
  const valid = linhasValidas(checked);

  // A planilha grava no banco pela mesma importação do PDF. O banco manda: se recusa, nada muda na tela.
  async function saveSpreadsheet() {
    if (!turnos || !semestre) return;
    const payload = planilhaPayload(valid, file, turnos, semestre);
    if ("error" in payload) {
      setSaveError(payload.error);
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const result = await importarHorarioAction(payload);
      if (!result.ok) {
        setSaveError(result.motivo);
        return;
      }
      gravarPlanilhaNaTela(valid, file, result.dados.versao);
      registrarPendenciasDaImportacao(result.dados.pendencias ?? []);
      await hydrateFromDatabase({ history: false });
      discard();
    } catch (e) {
      console.error(e);
      setSaveError("Não gravou no banco: o servidor não respondeu. Tente de novo.");
    } finally {
      setSaving(false);
    }
  }
  const withProblem = checked.filter((c) => c.resultado.problema);

  return (
    <>
      {/* O PDF traz as próprias etapas (Arquivo → Processando → Conferir → Gravar); duas barras
          de progresso na mesma tela fariam a pessoa duvidar de qual delas ela está seguindo. */}
      {pdf ? (
        <PdfImportFlow arquivo={pdf} onDiscard={() => setPdf(null)} semestre={semestre} />
      ) : (
        <WizardSteps etapas={STEPS} atual={step} />
      )}

      {!pdf && step === 0 ? (
        <SectionCard>
          <div className="grid gap-3.5 px-6 py-5">
            <FileDrop
              rotulo="Arraste o horário oficial aqui"
              dica="O PDF que o aSc exporta, ou a planilha modelo em CSV (UTF-8)."
              aceito=".pdf,.csv"
              onArquivo={receive}
            />

            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={useExample}
              >
                Usar planilha de exemplo
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={downloadTemplate}
              >
                Baixar planilha modelo
              </Button>
            </div>

            {error ? (
              <Notice tom="critico" titulo="O arquivo não pôde ser usado.">
                {error}
              </Notice>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-4">
            <span className="mr-auto text-sm text-muted-foreground">
              {file || "Nenhum arquivo selecionado"}
            </span>
            <div className="flex items-center gap-2">
              {file ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={discard}
                >
                  Remover
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={!rows}
                onClick={() => setStep(1)}
              >
                Importar
              </Button>
            </div>
          </div>
        </SectionCard>
      ) : null}

      {!pdf && step === 1 ? (
        <>
          <Notice
            tom="ok"
            titulo={`Planilha lida: ${checked.length} linhas.`}
          >
            Confira antes de gravar. Nada entra na grade até você confirmar.
          </Notice>

          {cfg.resumo && valid.length ? (
            <ul className="grid gap-1 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-[13px] text-info-foreground">
              {cfg.resumo(valid).map((phrase) => (
                <li key={phrase}>{phrase}</li>
              ))}
            </ul>
          ) : null}

          {withProblem.length ? (
            <Notice
              tom="atencao"
              titulo={`${withProblem.length} ${withProblem.length === 1 ? "linha não pode ser gravada" : "linhas não podem ser gravadas"}.`}
            >
              O que está certo entra; o que tem problema continua na planilha da
              pessoa, que corrige e importa de novo.
            </Notice>
          ) : null}

          {!semestre ? (
            <Notice tom="atencao" titulo="A planilha não tem onde gravar.">
              {SEM_SEMESTRE}
            </Notice>
          ) : !turnos ? (
            <Notice tom="atencao" titulo="A planilha precisa das faixas de horário do semestre.">
              O horário de cada aula vem das faixas cadastradas no banco, e elas não puderam ser lidas. Peça o
              acesso aos cadastros, ou importe pelo PDF.
            </Notice>
          ) : null}

          {saveError ? (
            <Notice tom="critico" titulo="A planilha não foi gravada.">
              {saveError}
            </Notice>
          ) : null}

          <SectionCard>
            <SectionTitle
              titulo="Prévia da importação"
              descricao="Clique em Gravar para escrever só o que está certo."
              extra={
                <span className="text-[13px] text-muted-foreground">
                  {file}
                </span>
              }
            />
            <div className="max-h-[420px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-[64px]">Linha</TableHead>
                    {cfg.colunas.map((c) => (
                      <TableHead key={c}>{c}</TableHead>
                    ))}
                    <TableHead>Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checked.map((c) => (
                    <PreviewRow key={c.n} cfg={cfg} checked={c} />
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={discard}
              >
                Descartar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!valid.length || !turnos || !semestre || saving}
                onClick={() => void saveSpreadsheet()}
              >
                Gravar {valid.length}{" "}
                {valid.length === 1 ? "linha válida" : "linhas válidas"}
              </Button>
            </div>
          </SectionCard>
        </>
      ) : null}

      <SectionCard>
        <SectionTitle titulo="Importações deste semestre" />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[28%]">Arquivo</TableHead>
              <TableHead className="w-[30%]">Páginas</TableHead>
              <TableHead className="w-[22%]">Enviado em</TableHead>
              <TableHead>Versão</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {importRecords.map((imp) => (
              <TableRow key={`${imp.arquivo}-${imp.versao}`}>
                <TableCell className="font-mono text-[13px]">
                  {imp.arquivo}
                </TableCell>
                <TableCell>
                  {imp.paginas === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    `${imp.paginas} ${imp.paginas === 1 ? "página" : "páginas"}`
                  )}
                </TableCell>
                <TableCell className="text-[13px]">
                  {imp.em}{" "}
                  <span className="text-muted-foreground">por {imp.por}</span>
                </TableCell>
                <TableCell>
                  <StatusChip tom={imp.versao > 1 ? "info" : "neutro"}>
                    versão {imp.versao}
                  </StatusChip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SectionCard>
    </>
  );
}

function PreviewRow({
  cfg,
  checked: conferida,
}: {
  cfg: ConfigImportacao<LinhaHorario>;
  checked: LinhaConferida<LinhaHorario>;
}) {
  const { resultado: result } = conferida;
  return (
    <TableRow
      className={result.problema ? "bg-destructive-bg/60" : undefined}
    >
      <TableCell className="tabular-nums text-muted-foreground">
        {conferida.n}
      </TableCell>
      {cfg.celulas(conferida.linha).map((cell, i) => (
        <TableCell key={`${conferida.n}-${i}`}>{cell}</TableCell>
      ))}
      <TableCell>
        {result.problema ? (
          <span className="text-[13px] font-semibold text-destructive">
            {result.problema}
          </span>
        ) : (
          <span className="text-[13px]">
            {result.acao === "atualiza"
              ? "Atualiza o que existe"
              : "Será incluída"}
            {result.nota ? (
              <span className="ml-1 text-muted-foreground">
                · {result.nota}
              </span>
            ) : null}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

function ChangesTab() {
  const version = latestVersion();
  const [type, setType] = useState<TipoMudanca | "">("");
  const [term, setTerm] = useState("");

  const base = version.mudancas;
  const list = mudancasFiltradas(base, { tipo: type, termo: term });
  const count = contarMudancas(base);
  const conflicts = count.conflitos;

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
          valor={conflicts}
          rotulo="aulas em conflito"
          assunto="conflitos"
          explicacao="Duas turmas passaram a ocupar a mesma sala no mesmo dia e faixa. É o que impede divulgar o mapa."
          tom={conflicts ? "alerta" : "neutro"}
        />
        <MetricCard
          icone={Plus}
          valor={count.incluidas}
          rotulo="aulas incluídas"
          assunto="inclusões"
          explicacao="Faixa que estava vaga, ou turma que o horário não tinha."
        />
        <MetricCard
          icone={FileSpreadsheet}
          valor={count.alteradas}
          rotulo="aulas alteradas"
          assunto="alterações"
          explicacao="A mesma faixa passou a dizer outra disciplina, outro docente ou outro horário. Inclui as aulas em conflito."
        />
      </div>

      <SectionCard>
        <SectionTitle
          titulo={`Versão ${version.versao} · ${version.em}`}
          descricao={`Horário oficial ${periodoDoHorario} · versão ${version.versao} comparada com a versão ${version.versao - 1}. ${explicacoesHorario.mudancas} Trazida por ${version.por}.`}
          extra={
            <span className="text-[13px] text-muted-foreground">
              {list.length} de {base.length} mudanças
            </span>
          }
        />

        <div className="flex flex-wrap items-center gap-2.5 px-6 pt-5 pb-3.5">
          <div className="relative min-w-[220px] flex-1 max-w-[340px]">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Buscar turma ou disciplina"
              aria-label="Buscar turma ou disciplina"
              className="h-9 bg-card pr-2.5 pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <FilterChip
              rotulo="Todas"
              quantidade={base.length}
              ativo={type === ""}
              onClick={() => setType("")}
            />
            {tiposMudanca.map((t) => (
              <FilterChip
                key={t}
                rotulo={t}
                quantidade={base.filter((m) => m.tipo === t).length}
                ativo={type === t}
                onClick={() => setType(t)}
              />
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <EmptyState
            titulo={
              base.length === 0
                ? "Nenhuma mudança registrada"
                : "Nenhuma mudança com esse filtro"
            }
            texto={
              base.length === 0
                ? "Importe o horário oficial para ver aqui o que ele mudou na grade."
                : "Mude a busca ou o tipo de mudança."
            }
          />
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
              {list.map((m, i) => (
                <TableRow key={`${m.turma}-${m.disc}-${i}`}>
                  <TableCell>
                    <StatusChip tom={TONE_BY_TYPE[m.tipo] ?? "neutro"}>
                      {m.tipo}
                    </StatusChip>
                  </TableCell>
                  <TableCell className="font-semibold">{m.turma}</TableCell>
                  <TableCell>{m.disc}</TableCell>
                  <TableCell className="text-[13px] text-muted-foreground">
                    {m.antes}
                  </TableCell>
                  <TableCell className="text-[13px]">
                    {m.depois}
                    {m.tipo === "Em conflito" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="ml-2"
                        asChild
                      >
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

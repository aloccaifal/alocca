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
  mudancasFiltradas,
  tiposMudanca,
  type LinhaHorario,
  type TipoMudanca,
} from "./schedule-logic";
import { explicacoesHorario, periodoDoHorario } from "./schedule-data";
import { ImportarPdfFluxo } from "./importar-pdf-fluxo";
import {
  useAvisoHorario,
  useImportesHorario,
  ultimaVersao,
} from "./schedule-store";

const TOM_POR_TIPO: Record<string, Tom> = {
  "Em conflito": "critico",
  Alterada: "info",
  Incluída: "ok",
  Removida: "neutro",
};

const ETAPAS = ["Selecionar arquivo", "Conferir prévia"];

export function SchedulePanel({
  abaInicial = "importacao",
}: {
  abaInicial?: string;
}) {
  const aviso = useAvisoHorario();
  const [aba, setAba] = useState(abaInicial);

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
          <ImportacaoTab />
        </TabsContent>

        <TabsContent value="versao">
          <ChangesTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ImportacaoTab() {
  const cfg = configHorarioOficial();
  const importes = useImportesHorario();

  const [etapa, setEtapa] = useState<0 | 1>(0);
  const [arquivo, setArquivo] = useState("");
  const [linhas, setLinhas] = useState<LinhaPlanilha[] | null>(null);
  const [erro, setErro] = useState("");
  // O PDF não passa pelo leitor de planilha: vira diálogo próprio, com conferência à parte.
  const [pdf, setPdf] = useState<File | null>(null);

  function receber(arquivoRecebido: File | undefined) {
    if (!arquivoRecebido) return;
    if (/\.pdf$/i.test(arquivoRecebido.name)) {
      setErro("");
      setPdf(arquivoRecebido);
      return;
    }
    if (!/\.csv$/i.test(arquivoRecebido.name)) {
      setErro(
        "Envie o PDF do horário oficial ou um CSV (UTF-8) no formato da planilha modelo.",
      );
      setLinhas(null);
      setArquivo(arquivoRecebido.name);
      return;
    }
    const leitor = new FileReader();
    leitor.onerror = () => setErro("Não foi possível abrir o arquivo.");
    leitor.onload = () => {
      const resultado = lerPlanilha(String(leitor.result ?? ""), cfg);
      if (resultado.erro) {
        setErro(resultado.erro);
        setLinhas(null);
      } else {
        setErro("");
        setLinhas(resultado.linhas!);
      }
      setArquivo(arquivoRecebido.name);
    };
    leitor.readAsText(arquivoRecebido, "utf-8");
  }

  function usarExemplo() {
    setErro("");
    setArquivo("horario_oficial_exemplo.csv");
    setLinhas(
      cfg.exemplo.map((bruta, i) => ({
        n: i + 2,
        bruta: Object.fromEntries(
          Object.entries(bruta).map(([chave, valor]) => [
            chave,
            String(valor ?? ""),
          ]),
        ),
      })),
    );
  }

  // O modelo em CSV vive aqui, junto de quem o lê: sem isso, a tela precisaria de um segundo
  // botão no cabeçalho abrindo outro diálogo de planilha.
  function baixarModelo() {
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
      setErro("O navegador bloqueou o download da planilha modelo.");
    }
  }

  function descartar() {
    setEtapa(0);
    setArquivo("");
    setLinhas(null);
    setErro("");
    setPdf(null);
  }

  const conferidas = etapa === 1 && linhas ? conferirLinhas(cfg, linhas) : [];
  const validas = linhasValidas(conferidas);
  const comProblema = conferidas.filter((c) => c.resultado.problema);

  return (
    <>
      {/* O PDF traz as próprias etapas (Arquivo → Processando → Conferir → Gravar); duas barras
          de progresso na mesma tela fariam a pessoa duvidar de qual delas ela está seguindo. */}
      {pdf ? (
        <ImportarPdfFluxo arquivo={pdf} onDescartar={() => setPdf(null)} />
      ) : (
        <WizardSteps etapas={ETAPAS} atual={etapa} />
      )}

      {!pdf && etapa === 0 ? (
        <SectionCard>
          <div className="grid gap-3.5 px-6 py-5">
            <FileDrop
              rotulo="Arraste o horário oficial aqui"
              dica="O PDF que o aSc exporta, ou a planilha modelo em CSV (UTF-8)."
              aceito=".pdf,.csv"
              onArquivo={receber}
            />

            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={usarExemplo}
              >
                Usar planilha de exemplo
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={baixarModelo}
              >
                Baixar planilha modelo
              </Button>
            </div>

            {erro ? (
              <Notice tom="critico" titulo="O arquivo não pôde ser usado.">
                {erro}
              </Notice>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-4">
            <span className="mr-auto text-sm text-muted-foreground">
              {arquivo || "Nenhum arquivo selecionado"}
            </span>
            <div className="flex items-center gap-2">
              {arquivo ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={descartar}
                >
                  Remover
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={!linhas}
                onClick={() => setEtapa(1)}
              >
                Importar
              </Button>
            </div>
          </div>
        </SectionCard>
      ) : null}

      {!pdf && etapa === 1 ? (
        <>
          <Notice
            tom="ok"
            titulo={`Planilha lida: ${conferidas.length} linhas.`}
          >
            Confira antes de gravar. Nada entra na grade até você confirmar.
          </Notice>

          {cfg.resumo && validas.length ? (
            <ul className="grid gap-1 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-[13px] text-info-foreground">
              {cfg.resumo(validas).map((frase) => (
                <li key={frase}>{frase}</li>
              ))}
            </ul>
          ) : null}

          {comProblema.length ? (
            <Notice
              tom="atencao"
              titulo={`${comProblema.length} ${comProblema.length === 1 ? "linha não pode ser gravada" : "linhas não podem ser gravadas"}.`}
            >
              O que está certo entra; o que tem problema continua na planilha da
              pessoa, que corrige e importa de novo.
            </Notice>
          ) : null}

          <SectionCard>
            <SectionTitle
              titulo="Prévia da importação"
              descricao="Clique em Gravar para escrever só o que está certo."
              extra={
                <span className="text-[13px] text-muted-foreground">
                  {arquivo}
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
                  {conferidas.map((c) => (
                    <LinhaPreview key={c.n} cfg={cfg} conferida={c} />
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={descartar}
              >
                Descartar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!validas.length}
                onClick={() => {
                  cfg.gravar(validas, arquivo);
                  descartar();
                }}
              >
                Gravar {validas.length}{" "}
                {validas.length === 1 ? "linha válida" : "linhas válidas"}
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
            {importes.map((imp) => (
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

function LinhaPreview({
  cfg,
  conferida,
}: {
  cfg: ConfigImportacao<LinhaHorario>;
  conferida: LinhaConferida<LinhaHorario>;
}) {
  const { resultado } = conferida;
  return (
    <TableRow
      className={resultado.problema ? "bg-destructive-bg/60" : undefined}
    >
      <TableCell className="tabular-nums text-muted-foreground">
        {conferida.n}
      </TableCell>
      {cfg.celulas(conferida.linha).map((celula, i) => (
        <TableCell key={`${conferida.n}-${i}`}>{celula}</TableCell>
      ))}
      <TableCell>
        {resultado.problema ? (
          <span className="text-[13px] font-semibold text-destructive">
            {resultado.problema}
          </span>
        ) : (
          <span className="text-[13px]">
            {resultado.acao === "atualiza"
              ? "Atualiza o que existe"
              : "Será incluída"}
            {resultado.nota ? (
              <span className="ml-1 text-muted-foreground">
                · {resultado.nota}
              </span>
            ) : null}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

function ChangesTab() {
  const versao = ultimaVersao();
  const [tipo, setTipo] = useState<TipoMudanca | "">("");
  const [termo, setTermo] = useState("");

  const base = versao.mudancas;
  const lista = mudancasFiltradas(base, { tipo, termo });
  const contagem = contarMudancas(base);
  const conflitos = contagem.conflitos;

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
          valor={contagem.incluidas}
          rotulo="aulas incluídas"
          assunto="inclusões"
          explicacao="Faixa que estava vaga, ou turma que o horário não tinha."
        />
        <MetricCard
          icone={FileSpreadsheet}
          valor={contagem.alteradas}
          rotulo="aulas alteradas"
          assunto="alterações"
          explicacao="A mesma faixa passou a dizer outra disciplina, outro docente ou outro horário. Inclui as aulas em conflito."
        />
      </div>

      <SectionCard>
        <SectionTitle
          titulo={`Versão ${versao.versao} · ${versao.em}`}
          descricao={`Horário oficial ${periodoDoHorario} · versão ${versao.versao} comparada com a versão ${versao.versao - 1}. ${explicacoesHorario.mudancas} Trazida por ${versao.por}.`}
          extra={
            <span className="text-[13px] text-muted-foreground">
              {lista.length} de {base.length} mudanças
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
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar turma ou disciplina"
              aria-label="Buscar turma ou disciplina"
              className="h-9 bg-card pr-2.5 pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <FilterChip
              rotulo="Todas"
              quantidade={base.length}
              ativo={tipo === ""}
              onClick={() => setTipo("")}
            />
            {tiposMudanca.map((t) => (
              <FilterChip
                key={t}
                rotulo={t}
                quantidade={base.filter((m) => m.tipo === t).length}
                ativo={tipo === t}
                onClick={() => setTipo(t)}
              />
            ))}
          </div>
        </div>

        {lista.length === 0 ? (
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
              {lista.map((m, i) => (
                <TableRow key={`${m.turma}-${m.disc}-${i}`}>
                  <TableCell>
                    <StatusChip tom={TOM_POR_TIPO[m.tipo] ?? "neutro"}>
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

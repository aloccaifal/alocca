/* eslint-disable -- cópia sem mudança do protótipo, que não segue o lint deste repositório */
// Cópia do prototipo-real/dados.js (documentos do TCC), de 19/11/2026. Não edite aqui:
// mude o protótipo e copie de novo. A semente de demonstração (src/sementes) lê este arquivo.
// O protótipo também põe a turma de origem da 912C em complementos.js; a semente repete isso.

/* Dados de exemplo do protótipo (semestre 2026.1). Nomes de docentes e servidores são fictícios. */
var DADOS = (function () {
  var DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"];
  var TURNOS = {
    manha: { nome: "Manhã", faixas: [["7h00", "7h50"], ["7h50", "8h40"], ["8h40", "9h30"], ["9h50", "10h40"], ["10h40", "11h30"], ["11h30", "12h20"]] },
    tarde: { nome: "Tarde", faixas: [["13h00", "13h50"], ["13h50", "14h40"], ["14h40", "15h30"], ["15h50", "16h40"], ["16h40", "17h30"], ["17h30", "18h20"]] },
    noite: { nome: "Noite", faixas: [["18h50", "19h40"], ["19h40", "20h30"], ["20h40", "21h30"], ["21h30", "22h20"]] }
  };
  var blocos = [
    { id: "BPRI", nome: "Bloco Principal" }, { id: "BINF", nome: "Bloco de Informática" }, { id: "BQUI", nome: "Bloco de Química" },
    { id: "BEDI", nome: "Bloco de Edificações" }, { id: "BELE", nome: "Bloco de Eletrotécnica" }
  ];
  function sala(codigo, cadeiras, extra) {
    var p = codigo.split("-");
    var s = { codigo: codigo, bloco: p[0], andar: p[1] === "T" ? "Térreo" : p[1] + "º andar", tipo: "Sala convencional", cadeiras: cadeiras, situacao: "Ativa",
      itens: { "Projetor": [1, true], "Ar-condicionado": [2, true], "Quadro branco": [1, true], "Tomadas": [6, true] }, vistoria: "02/03/2026", indisponivel: null };
    for (var k in extra) s[k] = extra[k];
    return s;
  }
  var salas = [
    sala("BPRI-1-03", 40, { vistoria: null }), sala("BPRI-1-04", 40), sala("BPRI-1-07", 30, { itens: { "Projetor": [1, true], "Ar-condicionado": [2, false], "Quadro branco": [1, true], "Tomadas": [4, true] } }),
    sala("BPRI-1-11", 40), sala("BPRI-1-17", 40), sala("BPRI-1-21", 30, { vistoria: "03/03/2026" }), sala("BPRI-1-24", 40),
    sala("BPRI-2-05", 45), sala("BPRI-2-11", 40), sala("BPRI-2-17", 40, { vistoria: null }), sala("BPRI-2-20", 42), sala("BPRI-T-01", 35, { situacao: "Desativada" }), sala("BPRI-T-05", 50),
    sala("BINF-T-02", 40), sala("BINF-1-02", 40, { tipo: "Laboratório", lab: "LAB. 1-02 (40)" }), sala("BINF-1-03", 30, { tipo: "Laboratório", lab: "LAB 1-03 (30)" }),
    sala("BINF-1-04", 30, { tipo: "Laboratório", lab: "LAB. 1-04 (30)" }), sala("BINF-1-05", 40), sala("BINF-1-07", 30),
    sala("BQUI-1-08", null, { vistoria: null }), sala("BQUI-1-13", 42), sala("BQUI-2-04", 36),
    sala("BEDI-T-06", 36), sala("BEDI-1-02", 40, { itens: { "Projetor": [1, false], "Ar-condicionado": [2, true], "Quadro branco": [1, true], "Tomadas": [6, true] } }),
    sala("BELE-1-02", 40, { indisponivel: { de: "06/04/2026", ate: "17/04/2026", motivo: "Pintura" } }), sala("BELE-T-04", 40)
  ];
  var cursos = [
    { id: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico", bloco: "BINF" },
    { id: "EDI", nome: "Edificações", nivel: "Técnico", bloco: "BEDI" },
    { id: "ELE", nome: "Eletrotécnica", nivel: "Técnico", bloco: "BELE" },
    { id: "QUI", nome: "Química", nivel: "Técnico", bloco: "BQUI" },
    { id: "SI", nome: "Sistemas de Informação", nivel: "Superior", bloco: "BINF" },
    { id: "LET", nome: "Letras", nivel: "Superior", bloco: "BPRI" },
    { id: "MAT", nome: "Matemática", nivel: "Superior", bloco: "BPRI" },
    { id: "TUR", nome: "Gestão de Turismo", nivel: "Superior", bloco: "BPRI" },
    { id: "ECV", nome: "Engenharia Civil", nivel: "Superior", bloco: null }
  ];
  // turma: id, nome, curso, turno, estimativa, sala de referência, quantidade de alunos por disciplina (quando difere)
  function turma(id, nome, curso, turno, est, salaRef, extra) {
    var t = { id: id, nome: nome, curso: curso, turno: turno, estimativa: est, sala: salaRef, qtdDisciplina: {}, ingresso: false, salaAnterior: null };
    for (var k in extra) t[k] = extra[k];
    return t;
  }
  var turmas = [
    turma("911c", "911C", "DS", "manha", 40, null, { ingresso: true, vagas: 40 }),
    turma("912c", "912C", "DS", "manha", 35, "BPRI-1-24", { salaAnterior: "BPRI-1-24" }),
    turma("211c", "211C", "EDI", "manha", 40, "BPRI-1-04", { ingresso: true, vagas: 40 }),
    turma("411c", "411C", "ELE", "manha", 38, "BPRI-2-11", { ingresso: true, vagas: 40 }),
    turma("711c", "711C", "QUI", "manha", 36, "BQUI-2-04", { ingresso: true, vagas: 40 }),
    turma("913c", "913C", "DS", "manha", 33, null, { salaAnterior: "BINF-T-02" }),
    turma("921c", "921C", "DS", "tarde", 38, "BPRI-1-03", { ingresso: true, vagas: 40 }),
    turma("221c", "221C", "EDI", "tarde", 40, "BPRI-1-04", { ingresso: true, vagas: 40 }),
    turma("421c", "421C", "ELE", "tarde", 30, "BPRI-1-07", { ingresso: true, vagas: 30 }),
    turma("721c", "721C", "QUI", "tarde", 34, "BQUI-1-13", { ingresso: true, vagas: 40 }),
    turma("922c", "922C", "DS", "tarde", 36, "BINF-T-02"),
    turma("let1", "1º P de Letras", "LET", "noite", 40, "BPRI-1-03"),
    turma("let3", "3º P de Letras", "LET", "noite", 30, "BPRI-1-04"),
    turma("let5", "5º P de Letras", "LET", "noite", 22, "BPRI-1-11"),
    turma("let8", "8º P de Letras", "LET", "noite", 12, "BPRI-2-05"),
    turma("mat2", "2º P de Matemática", "MAT", "noite", 25, "BPRI-1-07"),
    turma("si1", "1º P de Sistemas de Informação", "SI", "noite", 40, "BINF-T-02"),
    turma("si3", "3º P de Sistemas de Informação", "SI", "noite", 32, "BINF-1-05"),
    turma("ecv3", "3º P de Engenharia Civil", "ECV", "noite", 30, "BPRI-2-17", { qtdDisciplina: { "Cálculo": 45 } }),
    turma("tur1", "1º P de Gestão de Turismo", "TUR", "noite", null, null),
    turma("tur5", "5º P de Gestão de Turismo", "TUR", "noite", 18, "BPRI-2-11")
  ];
  var DOCENTES = ["Clara Menezes", "Helena Duarte", "Caio Ramos", "Rafael Soares", "Otávio Prado", "Renata Lins", "Fábio Neves", "André Pacheco", "Tânia Rocha", "Igor Fontes", "Lúcia Teles", "Beatriz Nunes", "Sílvia Moura", "Marcos Vale", "Paula Reis", "Diego Matos", "Jorge Brito", "Marta Aguiar"];
  var DISC = {
    DS: ["Língua Portuguesa", "Matemática", "Física", "Química", "Biologia", "História", "Geografia", "Língua Inglesa", "Sociologia", "Filosofia", "Programação Web", "Banco de Dados"],
    EDI: ["Língua Portuguesa", "Matemática", "Física", "Desenho Técnico", "Materiais de Construção", "Topografia", "História", "Geografia", "Língua Inglesa"],
    ELE: ["Língua Portuguesa", "Matemática", "Física", "Eletricidade Básica", "Circuitos Elétricos", "Desenho Técnico", "História", "Química"],
    QUI: ["Língua Portuguesa", "Matemática", "Química Geral", "Química Orgânica", "Física", "Biologia", "História", "Geografia"],
    SI: ["Algoritmos", "Cálculo", "Lógica Matemática", "Engenharia de Software", "Banco de Dados", "Redes de Computadores"],
    LET: ["Literatura Brasileira", "Linguística", "Teoria Literária", "Língua Latina", "Prática de Ensino", "Fonética e Fonologia"],
    MAT: ["Cálculo", "Geometria Analítica", "Álgebra Linear", "Fundamentos de Matemática", "Prática de Ensino"],
    TUR: ["Introdução ao Turismo", "Hospitalidade", "Planejamento Turístico", "Gestão de Eventos", "Língua Inglesa"],
    ECV: ["Cálculo", "Física Geral", "Desenho Técnico", "Mecânica dos Sólidos", "Topografia"]
  };
  var LAB_DISC = { "Programação Web": "BINF-1-02", "Banco de Dados": "BINF-1-04", "Algoritmos": "BINF-1-03", "Redes de Computadores": "BINF-1-02" };
  var FORA = ["Educação Física", "Arte", "Estudo das Artes"];
  // Grade semanal: aulas[dia][faixa] = { disc, docente, lab?, fora?, vaga? }
  function gerarGrade(t, semente) {
    var nF = TURNOS[t.turno].faixas.length, lista = DISC[t.curso], g = [];
    for (var d = 0; d < 5; d++) {
      g.push([]);
      for (var f = 0; f < nF; f++) {
        var k = (semente * 7 + d * 4 + Math.floor(f / 2) * 3 + d * Math.floor(f / 2)) % lista.length, disc = lista[k];
        var a = { disc: disc, docente: DOCENTES[(k + semente) % DOCENTES.length] };
        if (LAB_DISC[disc]) a.lab = LAB_DISC[disc];
        if (t.curso !== "SI" && t.curso !== "LET" && t.curso !== "MAT" && t.curso !== "TUR" && t.curso !== "ECV" && d === (semente % 5) && f < 2) { a = { disc: "Educação Física", docente: "Rafael Soares", fora: true }; }
        if ((semente + d) % 7 === 0 && f === nF - 1) a = { vaga: true };
        g[d].push(a);
      }
    }
    return g;
  }
  turmas.forEach(function (t, i) { t.grade = gerarGrade(t, i + 3); });
  // Grade real da 911C, do horário oficial 2026.1/2026.2
  var B = null;
  function A(disc, doc, extra) { var a = { disc: disc, docente: doc }; for (var k in extra) a[k] = extra[k]; return a; }
  var t911 = turmas[0];
  t911.grade = [
    [A("Língua Portuguesa", "Clara Menezes"), A("Educação Física", "Rafael Soares", { fora: true }), A("Educação Física", "Rafael Soares", { fora: true }), A("História", "Beatriz Nunes"), A("Física", "Otávio Prado"), A("Física", "Otávio Prado")],
    [A("Introdução à Programação", "Helena Duarte e Caio Ramos", { lab: "BINF-1-04", lab2: "BINF-1-03", dividida: true }), A("Introdução à Programação", "Helena Duarte e Caio Ramos", { lab: "BINF-1-04", lab2: "BINF-1-03", dividida: true }), A("Introdução à Programação", "Helena Duarte e Caio Ramos", { lab: "BINF-1-04", lab2: "BINF-1-03", dividida: true }), A("Matemática", "Sílvia Moura"), A("Matemática", "Sílvia Moura"), A("Matemática", "Sílvia Moura")],
    [A("Geografia", "André Pacheco"), A("Geografia", "André Pacheco"), A("Biologia", "Lúcia Teles"), A("Biologia", "Lúcia Teles"), A("Estudo das Artes", "Marcos Vale", { fora: true }), A("Estudo das Artes", "Marcos Vale", { fora: true })],
    [A("Filosofia", "Tânia Rocha"), A("Sociologia", "Igor Fontes"), A("Língua Portuguesa", "Clara Menezes"), A("Língua Portuguesa", "Clara Menezes"), A("Língua Inglesa", "Paula Reis"), A("Língua Inglesa", "Paula Reis")],
    [A("Fundamentos da Informática", "Diego Matos", { lab: "BINF-1-02" }), A("Fundamentos da Informática", "Diego Matos", { lab: "BINF-1-02" }), A("Programação Web", "Renata Lins", { lab: "BINF-1-02" }), A("Programação Web", "Renata Lins", { lab: "BINF-1-02" }), A("Química", "Fábio Neves"), A("Química", "Fábio Neves")]
  ];
  // Aulas sem sala (contraturno, reoferta, conflito com a nova versão do horário)
  var aulasSemSala = [
    { id: "a1", turma: "911c", disc: "Projeto Integrador", turno: "tarde", dia: 3, faixas: [0, 1], motivo: "Contraturno", sala: null },
    { id: "a2", turma: "211c", disc: "Desenho Técnico", turno: "tarde", dia: 0, faixas: [0, 1], motivo: "Contraturno", sala: null },
    { id: "a3", turma: null, nome: "Reoferta de Biologia", disc: "Biologia", turno: "tarde", dia: 2, faixas: [2], motivo: "Reoferta", sala: null, qtd: 18 },
    { id: "a4", turma: "912c", disc: "Física", turno: "manha", dia: 3, faixas: [1], motivo: "Conflito com a nova versão do horário", sala: null },
    { id: "a5", turma: "711c", disc: "Química Orgânica (laboratório)", turno: "tarde", dia: 4, faixas: [2, 3], motivo: "Contraturno", sala: null },
    { id: "a6", turma: null, nome: "Reoferta de Cálculo", disc: "Cálculo", turno: "noite", dia: 1, faixas: [0, 1], motivo: "Reoferta", sala: null, qtd: 22 },
    { id: "a7", turma: "921c", disc: "Projeto Integrador", turno: "manha", dia: 2, faixas: [4, 5], motivo: "Contraturno", sala: null },
    { id: "a8", turma: "si3", disc: "Banco de Dados", turno: "noite", dia: 3, faixas: [0, 1], motivo: "Conflito com a nova versão do horário", sala: null },
    { id: "a9", turma: "411c", disc: "Eletricidade Básica", turno: "tarde", dia: 1, faixas: [0, 1], motivo: "Contraturno", sala: null }
  ];
  var usosFixos = [
    { sala: "BPRI-1-21", turno: "manha", atividade: "Sala de projetos e monitoria" },
    { sala: "BPRI-1-21", turno: "tarde", atividade: "Sala de projetos e monitoria" },
    { sala: "BPRI-T-05", turno: "noite", atividade: "Ensaios do coral do campus" },
    { sala: "BINF-1-07", turno: "tarde", atividade: "Projeto de extensão em robótica" },
    { sala: "BPRI-T-05", turno: "manha", atividade: "Núcleo de Estudos Afro-Brasileiros e Indígenas" },
    { sala: "BELE-T-04", turno: "noite", atividade: "Curso de extensão em instalações elétricas" },
    { sala: "BEDI-1-02", turno: "noite", atividade: "Pré-vestibular comunitário" }
  ];
  var destinacoes = [
    { sala: "BINF-T-02", turno: "noite", curso: "SI" }, { sala: "BINF-1-05", turno: "noite", curso: "SI" },
    { sala: "BPRI-1-03", turno: "noite", curso: "LET" }, { sala: "BQUI-1-13", turno: "tarde", curso: "QUI" }, { sala: "BEDI-T-06", turno: "tarde", curso: "EDI" },
    { sala: "BPRI-2-20", turno: "noite", curso: "MAT" }, { sala: "BELE-1-02", turno: "manha", curso: "ELE" }
  ];
  var reservas = [
    { id: "r1", data: "2026-03-25", sala: "BINF-T-02", turno: "manha", faixas: [0, 1], responsavel: "Coordenação de Informática", finalidade: "Evento", participantes: 40, situacao: "Ativa" },
    { id: "r2", data: "2026-04-15", sala: "BPRI-1-07", turno: "manha", faixas: [0, 1], responsavel: "Coordenação de Hotelaria", finalidade: "Evento", participantes: 40, situacao: "Ativa" },
    { id: "r3", data: "2026-04-22", sala: "BPRI-2-17", turno: "tarde", faixas: [2, 3], responsavel: "Ana Ribeiro, docente", finalidade: "Reposição", participantes: 30, situacao: "Ativa", serie: "Toda quarta até 13/05" },
    { id: "r4", data: "2026-05-20", sala: "BPRI-1-03", turno: "manha", faixas: [2, 3], responsavel: "Coordenação de Turismo", finalidade: "Evento", participantes: 35, situacao: "Ativa" },
    { id: "r5", data: "2026-03-10", sala: "BPRI-2-11", turno: "noite", faixas: [0, 1, 2, 3], responsavel: "Grêmio estudantil", finalidade: "Outra", participantes: 25, situacao: "Cancelada", motivo: "Evento adiado pela organização" },
    { id: "r6", data: "2026-03-18", sala: "BPRI-T-05", turno: "tarde", faixas: [2, 3], responsavel: "Coordenação de Letras", finalidade: "Aula extra", participantes: 30, situacao: "Ativa" },
    { id: "r7", data: "2026-04-08", sala: "BINF-1-02", turno: "noite", faixas: [0, 1], responsavel: "Igor Fontes, docente", finalidade: "Reposição", participantes: 30, situacao: "Ativa" },
    { id: "r8", data: "2026-04-29", sala: "BPRI-2-20", turno: "manha", faixas: [0, 1, 2], responsavel: "Núcleo de Acessibilidade", finalidade: "Evento", participantes: 42, situacao: "Ativa" },
    { id: "r9", data: "2026-05-06", sala: "BEDI-T-06", turno: "manha", faixas: [3, 4], responsavel: "Coordenação de Edificações", finalidade: "Outra", participantes: 20, situacao: "Ativa" },
    { id: "r10", data: "2026-05-13", sala: "BPRI-1-17", turno: "noite", faixas: [2, 3], responsavel: "Grêmio estudantil", finalidade: "Outra", participantes: 35, situacao: "Ativa" },
    { id: "r11", data: "2026-06-10", sala: "BQUI-1-13", turno: "manha", faixas: [0, 1], responsavel: "Coordenação de Química", finalidade: "Evento", participantes: 40, situacao: "Ativa" },
    { id: "r12", data: "2026-06-17", sala: "BPRI-1-11", turno: "tarde", faixas: [0, 1], responsavel: "Clara Menezes, docente", finalidade: "Reposição", participantes: 38, situacao: "Ativa" },
    { id: "r13", data: "2026-03-04", sala: "BINF-T-02", turno: "tarde", faixas: [4, 5], responsavel: "Coordenação de Informática", finalidade: "Outra", participantes: 15, situacao: "Cancelada", motivo: "Reunião remarcada" },
    { id: "r14", data: "2026-04-14", sala: "BPRI-1-04", turno: "manha", faixas: [2, 3], responsavel: "Coordenação de Edificações", finalidade: "Aula extra", participantes: 25, situacao: "Ativa" }
  ];
  var excecoes = [
    { id: "e1", data: "2026-05-20", turma: "911c", tipo: "Turma fora numa data", faixas: "Manhã inteira", motivo: "Visita técnica" },
    { id: "e2", data: "2026-04-08", turma: "912c", tipo: "Aula que não vai ocorrer", faixas: "2ª aula da manhã", turno: "manha", faixasIdx: [1], motivo: "Docente em capacitação" },
    { id: "e3", data: "2026-04-14", turma: "211c", tipo: "Turma fora numa data", faixas: "Manhã inteira", motivo: "Visita técnica a canteiro de obras" },
    { id: "e4", data: "2026-05-27", turma: "let5", tipo: "Turma fora numa data", faixas: "Noite inteira", motivo: "Participação em congresso" },
    { id: "e5", data: "2026-06-03", turma: "721c", tipo: "Aula que não vai ocorrer", faixas: "3ª e 4ª aulas da tarde", turno: "tarde", faixasIdx: [2, 3], motivo: "Docente em banca de concurso" }
  ];
  var diasSemAula = [
    { data: "2026-02-16", motivo: "Carnaval" }, { data: "2026-02-17", motivo: "Carnaval" }, { data: "2026-04-03", motivo: "Sexta-feira Santa" },
    { data: "2026-04-21", motivo: "Tiradentes" }, { data: "2026-05-01", motivo: "Dia do Trabalho" }, { data: "2026-06-04", motivo: "Corpus Christi" }
  ];
  var semestres = [
    { codigo: "2026.2", inicio: "03/08/2026", fim: "18/12/2026", ano: null, situacao: "Em preparação" },
    { codigo: "2026.1", inicio: "09/02/2026", fim: "10/07/2026", ano: "2026.1/2026.2", situacao: "Semestre de trabalho" },
    { codigo: "2025.2", inicio: "04/08/2025", fim: "19/12/2025", ano: "2025.1/2025.2", situacao: "Encerrado" },
    { codigo: "2025.1", inicio: "10/02/2025", fim: "11/07/2025", ano: "2025.1/2025.2", situacao: "Encerrado" }
  ];
  var usuarios = [
    { nome: "Paulo Henrique Lima", login: "paulo.lima", ramal: "2130", papeis: ["alocação", "Administrador"], ativo: true },
    { nome: "Marina Costa", login: "marina.costa", ramal: "2134", papeis: ["alocação"], ativo: true },
    { nome: "Joana Prado", login: "joana.prado", ramal: "2137", papeis: ["mapeamento"], ativo: true },
    { nome: "Tiago Ramos", login: "tiago.ramos", ramal: "2141", papeis: ["mapeamento"], ativo: true },
    { nome: "Rogério Alves", login: "rogerio.alves", ramal: "2139", papeis: ["mapeamento"], ativo: false }
  ];
  var permissoes = [
    ["Semestres", "CA", "C", "C"], ["Cadastros", "CA", "CA", "C"], ["Vistoria", "C", "CA", "C"], ["Horário oficial", "CA", "C", "C"],
    ["Alocação", "CA", "C", "C"], ["Disponibilidade e reservas", "CA", "C", "C"], ["Mapa de salas", "CA", "C", "C"], ["Administração", "", "", "CA"]
  ];
  var itensVistoria = [
    { nome: "Projetor", ativo: true }, { nome: "Ar-condicionado", ativo: true }, { nome: "Quadro branco", ativo: true }, { nome: "Tomadas", ativo: true },
    { nome: "Ventilador", ativo: true }, { nome: "Computador do docente", ativo: true }, { nome: "Retroprojetor", ativo: false }
  ];
  var disciplinasFora = ["Educação Física", "Arte", "Estudo das Artes"];
  var versoesMapa = [
    { versao: 3, data: "02/03/2026", por: "Marina Costa", mudancas: [["BPRI-1-07 · manhã", "411C", "sem turma"], ["BPRI-2-11 · manhã", "sem turma", "411C"], ["BINF-1-05 · tarde", "sem turma", "922C"], ["BPRI-2-05 · noite", "sem turma", "8º P de Letras"]] },
    { versao: 2, data: "20/02/2026", por: "Marina Costa", mudancas: [["BPRI-1-24 · manhã", "sem turma", "912C"], ["BQUI-1-13 · tarde", "722C", "721C"]] },
    { versao: 1, data: "05/02/2026", por: "Paulo Henrique Lima", mudancas: [] }
  ];
  var versaoHorario = {
    mudancas: [
      { tipo: "Em conflito", turma: "912C", disc: "Física", antes: "qua · 2ª aula da manhã", depois: "qui · 2ª aula da manhã" },
      { tipo: "Alterada", turma: "211C", disc: "Desenho Técnico", antes: "docente Marta Aguiar", depois: "docente Jorge Brito" },
      { tipo: "Alterada", turma: "921C", disc: "Banco de Dados", antes: "LAB. 1-04 (30)", depois: "LAB. 1-02 (40)" },
      { tipo: "Incluída", turma: "1º P de Gestão de Turismo", disc: "Introdução ao Turismo", antes: "não existia", depois: "qui · 1ª e 2ª aulas da noite" },
      { tipo: "Removida", turma: "8º P de Letras", disc: "Seminário de Pesquisa", antes: "sex · 3ª e 4ª aulas da noite", depois: "removida" },
      { tipo: "Alterada", turma: "912C", disc: "Matemática", antes: "docente Sílvia Moura", depois: "docente Marcos Vale" },
      { tipo: "Alterada", turma: "913C", disc: "Língua Portuguesa", antes: "seg · 1ª e 2ª aulas da manhã", depois: "seg · 3ª e 4ª aulas da manhã" },
      { tipo: "Incluída", turma: "911C", disc: "Projeto Integrador", antes: "não existia", depois: "qui · 1ª e 2ª aulas da tarde" },
      { tipo: "Alterada", turma: "911C", disc: "Língua Inglesa", antes: "docente Paula Reis", depois: "docente Beatriz Nunes" },
      { tipo: "Removida", turma: "912C", disc: "Sociologia", antes: "qui · 2ª aula da manhã", depois: "removida" },
      { tipo: "Incluída", turma: "913C", disc: "Banco de Dados", antes: "não existia", depois: "sex · 5ª e 6ª aulas da manhã" }
    ]
  };
  return {
    DIAS: DIAS, TURNOS: TURNOS, blocos: blocos, salas: salas, cursos: cursos, turmas: turmas, aulasSemSala: aulasSemSala, usosFixos: usosFixos,
    destinacoes: destinacoes, reservas: reservas, excecoes: excecoes, diasSemAula: diasSemAula, semestres: semestres, usuarios: usuarios,
    permissoes: permissoes, itensVistoria: itensVistoria, disciplinasFora: disciplinasFora, versoesMapa: versoesMapa, versaoHorario: versaoHorario,
    trocasPontuais: [], remanejamentos: [],
    eventualidadesOrfas: [{ id: "o1", turma: "912c", data: "2026-04-22", turno: "manha", faixa: 1, tipo: "Aula que não vai ocorrer", descricao: "Aula que não vai ocorrer na 2ª aula da manhã (docente em congresso). A Física saiu das quartas na nova versão do horário." }],
    papeis: [
      { nome: "alocação", descricao: "Aloca turmas, encaixes, reservas e divulga o mapa." },
      { nome: "mapeamento", descricao: "Mantém cadastros de salas e faz a vistoria." },
      { nome: "Administrador", descricao: "Gerencia usuários, papéis e permissões." }
    ],
    limiteSobra: 0.5, mapaDivulgado: 3, mudancasDesdeDivulgacao: 4, horarioVersao: 2
  };
})();

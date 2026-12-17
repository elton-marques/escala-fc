import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { resolverDia } from "../public/js/motor.js";
import {
  CHAVE_STORAGE,
  analisarBackupJSON,
  apagarDadosLocais,
  carregarDadosLocais,
  criarDadosVazios,
  criarTrocaFolga,
  detectarConflitosPeriodo,
  editarTrocaFolga,
  exportarBackupJSON,
  importarBackupAtomico,
  removerExcecao,
  resolverGrupoSelecionado,
  salvarDadosLocais,
  salvarExcecaoPeriodo,
  salvarHorariosPersonalizados,
} from "../public/js/storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raizProjeto = path.resolve(__dirname, "..");

const gruposConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "grupos.json"), "utf8"),
);
const feriadosConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "feriados.json"), "utf8"),
);
const grupoD4 = gruposConfig.grupos[0];

function criarMockStorage(inicial = {}) {
  const mapa = new Map(Object.entries(inicial));
  return {
    falharAoSalvar: false,
    getItem(chave) {
      return mapa.has(chave) ? mapa.get(chave) : null;
    },
    setItem(chave, valor) {
      if (this.falharAoSalvar) {
        throw new Error("QuotaExceededError");
      }
      mapa.set(chave, String(valor));
    },
    removeItem(chave) {
      mapa.delete(chave);
    },
    _dump() {
      return Object.fromEntries(mapa.entries());
    },
  };
}

test("leitura vazia inicia corretamente sem gravar nada automaticamente", () => {
  const storage = criarMockStorage();
  const res = carregarDadosLocais(storage, "d4");
  assert.equal(res.ok, true);
  assert.equal(res.bloqueado, false);
  assert.equal(res.dados.grupoId, "d4");
  assert.equal(storage.getItem(CHAVE_STORAGE), null);
});

test("dados locais corrompidos ou de versão desconhecida não são sobrescritos automaticamente", () => {
  const brutoCorrompido = "{json quebrado";
  const storageCorrompido = criarMockStorage({ [CHAVE_STORAGE]: brutoCorrompido });
  const leitura1 = carregarDadosLocais(storageCorrompido, "d4");

  assert.equal(leitura1.ok, false);
  assert.equal(leitura1.bloqueado, true);
  assert.equal(storageCorrompido.getItem(CHAVE_STORAGE), brutoCorrompido);

  // Gravação comum fica bloqueada para não sobrescrever dados corrompidos
  assert.throws(() =>
    salvarDadosLocais(storageCorrompido, leitura1.dados, { bloqueado: leitura1.bloqueado }),
  );
  assert.equal(storageCorrompido.getItem(CHAVE_STORAGE), brutoCorrompido);

  // Versão desconhecida também bloqueia sem sobrescrever
  const brutoVersao99 = JSON.stringify({ versao: 99, grupoId: "d4", excecoes: {} });
  const storageVersao = criarMockStorage({ [CHAVE_STORAGE]: brutoVersao99 });
  const leitura2 = carregarDadosLocais(storageVersao, "d4");
  assert.equal(leitura2.ok, false);
  assert.equal(leitura2.bloqueado, true);
  assert.equal(storageVersao.getItem(CHAVE_STORAGE), brutoVersao99);
});

test("período gera um registro individual por data e detecta conflitos antes de substituir", () => {
  const storage = criarMockStorage();
  let dados = criarDadosVazios("d4");

  dados = salvarExcecaoPeriodo(storage, dados, {
    grupoId: "d4",
    inicioISO: "2026-12-14",
    fimISO: "2026-12-16",
    tipo: "ferias",
    obs: "Recesso",
  });

  assert.deepEqual(Object.keys(dados.excecoes.d4).sort(), [
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
  ]);
  assert.equal(dados.excecoes.d4["2026-12-15"].tipo, "ferias");
  assert.equal(dados.excecoes.d4["2026-12-15"].trocaId, null);

  // Sem confirmação, conflito é bloqueado
  const { conflitos } = detectarConflitosPeriodo(dados, "d4", "2026-12-15", "2026-12-17");
  assert.equal(conflitos.length, 2);
  assert.throws(() =>
    salvarExcecaoPeriodo(storage, dados, {
      grupoId: "d4",
      inicioISO: "2026-12-15",
      fimISO: "2026-12-17",
      tipo: "afastamento",
      confirmarSubstituicao: false,
    }),
  );

  // Com confirmação, substitui apenas o intervalo e mantém 2026-12-14 intacto
  dados = salvarExcecaoPeriodo(storage, dados, {
    grupoId: "d4",
    inicioISO: "2026-12-15",
    fimISO: "2026-12-17",
    tipo: "afastamento",
    obs: "Atestado",
    confirmarSubstituicao: true,
  });
  assert.equal(dados.excecoes.d4["2026-12-14"].tipo, "ferias");
  assert.equal(dados.excecoes.d4["2026-12-15"].tipo, "afastamento");
  assert.equal(dados.excecoes.d4["2026-12-17"].tipo, "afastamento");
});

test("troca de folga é atômica: cria 2 registros vinculados, edita em par, remove os 2 e não deixa meia troca em falha", () => {
  const storage = criarMockStorage();
  let dados = criarDadosVazios("d4");

  // 16/12/2026 é folga D4; 17/12/2026 é trabalho D4
  // Validações negativas
  assert.throws(() =>
    criarTrocaFolga(storage, dados, {
      grupo: grupoD4,
      feriados: feriadosConfig,
      dataFolga: "2026-12-16",
      dataTrabalho: "2026-12-16",
    }),
  );
  assert.throws(() =>
    criarTrocaFolga(storage, dados, {
      grupo: grupoD4,
      feriados: feriadosConfig,
      dataFolga: "2026-12-17", // não é folga
      dataTrabalho: "2026-12-18",
    }),
  );

  // Falha de gravação não pode deixar apenas um lado salvo
  storage.falharAoSalvar = true;
  assert.throws(() =>
    criarTrocaFolga(storage, dados, {
      grupo: grupoD4,
      feriados: feriadosConfig,
      dataFolga: "2026-12-16",
      dataTrabalho: "2026-12-17",
      obs: "Troca combinada",
    }),
  );
  assert.equal(storage.getItem(CHAVE_STORAGE), null);
  assert.deepEqual(dados.excecoes, {});

  // Gravação normal cria exatamente 2 registros vinculados
  storage.falharAoSalvar = false;
  dados = criarTrocaFolga(storage, dados, {
    grupo: grupoD4,
    feriados: feriadosConfig,
    dataFolga: "2026-12-16",
    dataTrabalho: "2026-12-17",
    obs: "Troca combinada",
  });

  const excFolga = dados.excecoes.d4["2026-12-16"];
  const excTrab = dados.excecoes.d4["2026-12-17"];
  assert.equal(excFolga.tipo, "trabalho_extra");
  assert.equal(excTrab.tipo, "folga_extra");
  assert.ok(excFolga.trocaId);
  assert.equal(excFolga.trocaId, excTrab.trocaId);

  // Não permite criar outra troca envolvendo data que já possui exceção
  assert.throws(() =>
    criarTrocaFolga(storage, dados, {
      grupo: grupoD4,
      feriados: feriadosConfig,
      dataFolga: "2026-12-20",
      dataTrabalho: "2026-12-16",
    }),
  );

  // Editar troca preserva trocaId e atualiza os dois lados
  const trocaIdOriginal = excFolga.trocaId;
  dados = editarTrocaFolga(storage, dados, {
    grupo: grupoD4,
    feriados: feriadosConfig,
    trocaId: trocaIdOriginal,
    novaDataFolga: "2026-12-20",
    novaDataTrabalho: "2026-12-18",
    obs: "Troca ajustada",
  });
  assert.equal(dados.excecoes.d4["2026-12-16"], undefined);
  assert.equal(dados.excecoes.d4["2026-12-17"], undefined);
  assert.equal(dados.excecoes.d4["2026-12-20"].trocaId, trocaIdOriginal);
  assert.equal(dados.excecoes.d4["2026-12-18"].trocaId, trocaIdOriginal);
  assert.equal(dados.excecoes.d4["2026-12-20"].tipo, "trabalho_extra");
  assert.equal(dados.excecoes.d4["2026-12-18"].tipo, "folga_extra");

  // Remover um lado remove os dois
  dados = removerExcecao(storage, dados, { grupoId: "d4", dataISO: "2026-12-20" });
  assert.deepEqual(dados.excecoes.d4, {});
});

test("substituir um lado de uma troca por exceção comum remove o parceiro da troca", () => {
  const storage = criarMockStorage();
  let dados = criarDadosVazios("d4");

  dados = criarTrocaFolga(storage, dados, {
    grupo: grupoD4,
    feriados: feriadosConfig,
    dataFolga: "2026-12-16",
    dataTrabalho: "2026-12-17",
  });

  const { conflitos } = detectarConflitosPeriodo(dados, "d4", "2026-12-16", "2026-12-16");
  assert.equal(conflitos.length, 1);
  assert.equal(conflitos[0].parceiroTrocaData, "2026-12-17");

  dados = salvarExcecaoPeriodo(storage, dados, {
    grupoId: "d4",
    inicioISO: "2026-12-16",
    fimISO: "2026-12-16",
    tipo: "afastamento",
    confirmarSubstituicao: true,
  });

  assert.equal(dados.excecoes.d4["2026-12-16"].tipo, "afastamento");
  assert.equal(dados.excecoes.d4["2026-12-16"].trocaId, null);
  assert.equal(dados.excecoes.d4["2026-12-17"], undefined);
});

test("backup inválido nunca altera os dados existentes; backup válido importa atomicamente", () => {
  const storage = criarMockStorage();
  let dados = criarDadosVazios("d4");
  dados = salvarExcecaoPeriodo(storage, dados, {
    grupoId: "d4",
    inicioISO: "2026-12-14",
    fimISO: "2026-12-14",
    tipo: "folga_extra",
    obs: "Original",
  });
  const snapshotAntes = storage.getItem(CHAVE_STORAGE);

  const backupsInvalidos = [
    "{nao e json",
    JSON.stringify({ versao: 2, grupoId: "d4", excecoes: {} }),
    JSON.stringify({ versao: 1, grupoId: "inexistente", excecoes: {} }),
    JSON.stringify({
      versao: 1,
      grupoId: "d4",
      excecoes: {
        d4: {
          "2027-02-30": { tipo: "folga_extra", obs: "", trocaId: null },
        },
      },
    }),
    JSON.stringify({
      versao: 1,
      grupoId: "d4",
      excecoes: {
        d4: {
          "2026-12-16": { tipo: "folga_extra", obs: "x".repeat(141), trocaId: null },
        },
      },
    }),
    // trocaId órfão (apenas 1 registro)
    JSON.stringify({
      versao: 1,
      grupoId: "d4",
      excecoes: {
        d4: {
          "2026-12-16": { tipo: "trabalho_extra", obs: "", trocaId: "troca-orfa" },
        },
      },
    }),
    // trocaId com dois registros do mesmo tipo
    JSON.stringify({
      versao: 1,
      grupoId: "d4",
      excecoes: {
        d4: {
          "2026-12-16": { tipo: "folga_extra", obs: "", trocaId: "troca-igual" },
          "2026-12-17": { tipo: "folga_extra", obs: "", trocaId: "troca-igual" },
        },
      },
    }),
  ];

  for (const invalido of backupsInvalidos) {
    assert.equal(analisarBackupJSON(invalido, ["d4"]).ok, false);
    assert.throws(() => importarBackupAtomico(storage, invalido, ["d4"]));
    assert.equal(storage.getItem(CHAVE_STORAGE), snapshotAntes);
  }

  // Backup v1 válido (inclusive sem campo horariosPersonalizados)
  const backupValido = JSON.stringify({
    versao: 1,
    grupoId: "d4",
    excecoes: {
      d4: {
        "2026-12-16": { tipo: "trabalho_extra", obs: "Troca", trocaId: "t1" },
        "2026-12-17": { tipo: "folga_extra", obs: "Troca", trocaId: "t1" },
      },
    },
  });

  const analise = analisarBackupJSON(backupValido, ["d4"]);
  assert.equal(analise.ok, true);
  assert.equal(analise.previa.grupoId, "d4");
  assert.equal(analise.previa.totalExcecoes, 2);

  const importado = importarBackupAtomico(storage, backupValido, ["d4"]);
  assert.equal(Object.keys(importado.excecoes.d4).length, 2);
  assert.equal(importado.excecoes.d4["2026-12-14"], undefined);

  // Apagar dados limpa o storage
  const limpo = apagarDadosLocais(storage, "d4");
  assert.equal(storage.getItem(CHAVE_STORAGE), null);
  assert.deepEqual(limpo.excecoes, {});
});

test("personalização de horários (padrão e domingos/feriados) aplica corretamente e entra no backup", () => {
  const storage = criarMockStorage();
  let dados = criarDadosVazios("d4");

  // Rejeita horários incoerentes
  assert.throws(() =>
    salvarHorariosPersonalizados(storage, dados, {
      grupoId: "d4",
      padrao: { entrada: "14:00", saida: "12:00", intervalo: ["13:00", "13:30"] },
    }),
  );

  dados = salvarHorariosPersonalizados(storage, dados, {
    grupoId: "d4",
    padrao: { entrada: "08:30", saida: "18:24", intervalo: ["12:00", "13:30"] },
    domingoFeriado: { entrada: "09:00", saida: "17:10", intervalo: ["12:30", "13:40"] },
  });

  const horariosD4 = dados.horariosPersonalizados.d4;

  // Dia útil normal (14/12/2026, segunda) -> usa horário padrão personalizado
  const segunda = resolverDia("2026-12-14", grupoD4, feriadosConfig, {}, horariosD4);
  assert.equal(segunda.horario.entrada, "08:30");
  assert.equal(segunda.horario.saida, "18:24");
  assert.equal(segunda.origemHorario, "personalizado_padrao");

  // Domingo trabalhado (03/01/2027) -> usa horário de domingos e feriados (intervalo 1h10)
  const domingo = resolverDia("2027-01-03", grupoD4, feriadosConfig, {}, horariosD4);
  assert.equal(domingo.domingoTrabalhado, true);
  assert.equal(domingo.horario.entrada, "09:00");
  assert.equal(domingo.horario.saida, "17:10");
  assert.deepEqual(domingo.horario.intervalo, ["12:30", "13:40"]);
  assert.equal(domingo.origemHorario, "personalizado_domingo_feriado");

  // Feriado trabalhado (21/04/2027, Tiradentes) -> usa horário de domingos e feriados
  const feriadoTrab = resolverDia("2027-04-21", grupoD4, feriadosConfig, {}, horariosD4);
  assert.equal(feriadoTrab.feriadoTrabalhado, true);
  assert.equal(feriadoTrab.horario.entrada, "09:00");
  assert.equal(feriadoTrab.origemHorario, "personalizado_domingo_feriado");

  // Entra no backup exportado e reimportado
  const jsonExportado = exportarBackupJSON(dados);
  const analise = analisarBackupJSON(jsonExportado, ["d4"]);
  assert.equal(analise.ok, true);
  assert.equal(analise.previa.temHorariosPersonalizados, true);
});

test("resolverGrupoSelecionado preserva registros quando grupo salvo não existe mais", () => {
  const umGrupo = {
    versaoSchema: 1,
    grupos: [grupoD4],
  };
  const res1 = resolverGrupoSelecionado(umGrupo, "grupo-inexistente");
  assert.equal(res1.grupo?.id, "d4");
  assert.equal(res1.precisaEscolher, false);
  assert.ok(res1.aviso);

  const doisGrupos = {
    versaoSchema: 1,
    grupos: [grupoD4, { ...grupoD4, id: "d2", nome: "D2" }],
  };
  const res2 = resolverGrupoSelecionado(doisGrupos, "grupo-inexistente");
  assert.equal(res2.grupo, null);
  assert.equal(res2.precisaEscolher, true);
  assert.ok(res2.aviso);
});

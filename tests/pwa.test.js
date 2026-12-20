import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "..", "public");

function lerDimensoesPNG(buffer) {
  const assinatura = buffer.subarray(0, 8);
  const esperada = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(assinatura.equals(esperada), true, "Assinatura PNG inválida");
  return {
    largura: buffer.readUInt32BE(16),
    altura: buffer.readUInt32BE(20),
  };
}

test("manifest.webmanifest atende requisitos da seção 9 e todos os ícones existem com dimensões exatas", async () => {
  const manifesto = JSON.parse(
    await readFile(path.join(publicDir, "manifest.webmanifest"), "utf8"),
  );

  assert.equal(manifesto.display, "standalone");
  assert.ok(manifesto.name);
  assert.ok(manifesto.theme_color);
  assert.ok(manifesto.background_color);
  assert.ok(Array.isArray(manifesto.icons) && manifesto.icons.length >= 3);

  const icon192 = manifesto.icons.find((i) => i.sizes === "192x192");
  const icon512 = manifesto.icons.find((i) => i.sizes === "512x512" && i.purpose === "any");
  const iconMaskable = manifesto.icons.find(
    (i) => i.sizes === "512x512" && i.purpose === "maskable",
  );

  assert.ok(icon192, "Deve haver ícone 192x192");
  assert.ok(icon512, "Deve haver ícone 512x512");
  assert.ok(iconMaskable, "Deve haver ícone maskable 512x512");

  for (const icone of manifesto.icons) {
    const caminho = path.join(publicDir, icone.src.replace(/^\.\//, ""));
    const buf = await readFile(caminho);
    const { largura, altura } = lerDimensoesPNG(buf);
    const [wEsperado, hEsperado] = icone.sizes.split("x").map(Number);
    assert.equal(largura, wEsperado, `Largura incorreta em ${icone.src}`);
    assert.equal(altura, hEsperado, `Altura incorreta em ${icone.src}`);
  }

  // apple-touch-icon de 180px
  const appleBuf = await readFile(path.join(publicDir, "icons", "apple-touch-icon-180.png"));
  assert.deepEqual(lerDimensoesPNG(appleBuf), { largura: 180, altura: 180 });
});

test("Service Worker mantém precache sincronizado com public/ e atualização controlada", async () => {
  const swCodigo = await readFile(path.join(publicDir, "sw.js"), "utf8");

  assert.match(swCodigo, /const CACHE_NAME = "escala-fc-v[\d.]+(?:-[\w.-]+)?";/);
  assert.match(swCodigo, /ATIVAR_ATUALIZACAO/);
  assert.match(swCodigo, /caches\.delete/);

  // Extrai o array PRECACHE_ASSETS e verifica se todos os arquivos existem em public/
  const matchLista = /const PRECACHE_ASSETS = \[([\s\S]*?)\];/.exec(swCodigo);
  assert.ok(matchLista, "PRECACHE_ASSETS deve estar definido em sw.js");

  const itens = Array.from(matchLista[1].matchAll(/"([^"]+)"/g), (m) => m[1]);
  assert.ok(itens.length >= 15, "Lista de precache deve cobrir todos os arquivos essenciais");
  assert.ok(
    itens.includes("./"),
    'PRECACHE_ASSETS deve incluir "./" (Cloudflare redireciona /index.html com 307)',
  );
  assert.equal(
    itens.includes("./index.html"),
    false,
    'Não incluir "./index.html" no precache para evitar resposta redirecionada em navegação',
  );

  for (const item of itens) {
    const relativo = item === "./" ? "index.html" : item.replace(/^\.\//, "");
    const caminho = path.join(publicDir, relativo);
    await access(caminho);
  }

  // Verifica que install não chama skipWaiting() diretamente (atualização controlada)
  const blocoInstall = /addEventListener\("install"[\s\S]*?\}\);/.exec(swCodigo);
  assert.ok(blocoInstall);
  assert.equal(/skipWaiting/.test(blocoInstall[0]), false);
});

test("index.html referencia manifesto, apple-touch-icon, noindex e não usa inline script/style", async () => {
  const html = await readFile(path.join(publicDir, "index.html"), "utf8");
  assert.match(html, /rel="manifest"\s+href="\.\/manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"\s+sizes="180x180"/);
  assert.match(html, /name="robots"\s+content="noindex/);
  assert.equal(/\sstyle="/i.test(html), false, "Não deve conter atributos style inline (CSP)");
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(html), false, "Não deve conter script inline (CSP)");
  assert.match(html, /src="\.\/js\/tema-init\.js"/, "Deve carregar tema-init.js externo no head");
});

test("public/_headers e wrangler.jsonc estão configurados conforme seção 11", async () => {
  const headers = await readFile(path.join(publicDir, "_headers"), "utf8");
  assert.match(headers, /Content-Security-Policy:/);
  assert.match(headers, /X-Content-Type-Options:\s*nosniff/);
  assert.match(headers, /Referrer-Policy:\s*strict-origin-when-cross-origin/);
  assert.match(headers, /X-Frame-Options:\s*DENY/);
  assert.match(headers, /X-Robots-Tag:\s*noindex/);
  assert.match(headers, /\/sw\.js[\s\S]*Cache-Control:\s*no-cache/);
  assert.equal(/unsafe-inline|unsafe-eval/.test(headers), false);

  const wranglerRaw = await readFile(path.resolve(publicDir, "..", "wrangler.jsonc"), "utf8");
  const wrangler = JSON.parse(wranglerRaw);
  assert.equal(wrangler.name, "escala-fc");
  assert.equal(wrangler.assets?.directory, "./public/");
});

test("versões permanecem sincronizadas entre package.json, app.js, config.js e sw.js", async () => {
  const pkg = JSON.parse(await readFile(path.resolve(publicDir, "..", "package.json"), "utf8"));
  const appJs = await readFile(path.join(publicDir, "js", "app.js"), "utf8");
  const configJs = await readFile(path.join(publicDir, "js", "views", "config.js"), "utf8");
  const swJs = await readFile(path.join(publicDir, "sw.js"), "utf8");

  const matchApp = /const VERSAO_APP = "([^"]+)";/.exec(appJs);
  const matchHist = /versao:\s*"([^"]+)"/.exec(configJs);
  const matchSw = /const CACHE_NAME = "escala-fc-v([\d.]+)(?:-[\w.-]+)?";/.exec(swJs);

  assert.ok(matchApp && matchHist && matchSw);
  assert.equal(pkg.version, matchApp[1]);
  assert.equal(pkg.version, matchHist[1]);
  assert.equal(pkg.version, matchSw[1]);
});

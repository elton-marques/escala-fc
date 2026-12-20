/**
 * Inicialização síncrona do tema antes da primeira pintura para evitar flash (FOUC).
 * Arquivo externo para respeitar a CSP estrita sem script inline.
 */
(function initTema() {
  var preferencia = "escuro";
  try {
    var salvo = window.localStorage.getItem("escala-fc:tema");
    if (salvo === "escuro" || salvo === "claro" || salvo === "sistema") {
      preferencia = salvo;
    }
  } catch (e) {
    preferencia = "escuro";
  }

  var efetivo = preferencia;
  if (preferencia === "sistema") {
    var prefereClaro =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    efetivo = prefereClaro ? "claro" : "escuro";
  }

  document.documentElement.setAttribute("data-tema", efetivo);
  var metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", efetivo === "claro" ? "#f6f7f9" : "#090a0c");
  }
})();

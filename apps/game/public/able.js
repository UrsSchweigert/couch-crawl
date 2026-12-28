/*
 * Can this browser run the game? If not, the page says so before anybody types a name, and nothing
 * of the game is loaded. An old browser does not even read the game's own code, so this file is
 * plain old JavaScript (ES5, which the linter checks) and depends on nothing else.
 */
(function () {
  // A phone gets a page of its own, whatever its browser can do (src/entry.ts). But the one for
  // playing on a phone (playphone.html) needs all of this.
  var played = /(^| )playphone( |$)/.test(document.documentElement.className);
  if (!played && /iPhone|iPod|Android.+Mobile/.test(navigator.userAgent)) return;

  // The youngest things that the game cannot do without, and the build's own (Vite's target). The
  // connection test asks for the same (isCurrent in apps/admin/src/check/here.ts).
  function current() {
    return (
      "noModule" in document.createElement("script") &&
      "WebSocket" in window &&
      "hasOwn" in Object &&
      "AbortSignal" in window &&
      "timeout" in window.AbortSignal &&
      "CSS" in window &&
      window.CSS.supports("selector(:has(a))")
    );
  }

  function draws() {
    // The kind of context the game draws with.
    var gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return false;
    var end = gl.getExtension("WEBGL_lose_context");
    if (end) end.loseContext();
    return true;
  }

  function holds(test) {
    try {
      return test();
    } catch (_error) {
      return false;
    }
  }

  var lacks = !holds(current) ? "old" : !holds(draws) ? "webgl" : "";
  if (!lacks) return;
  var page = document.getElementById("unable");
  var link = page.querySelector("input");
  var note = page.querySelector(".note");
  page.querySelector("." + lacks).hidden = false;
  link.value = window.location.href;
  link.onfocus = function () {
    link.select();
  };
  page.querySelector(".reload").onclick = function () {
    window.location.reload();
  };
  page.querySelector(".copy").onclick = function () {
    link.focus();
    link.select();
    // Old, but there in old browsers and where a page may not write to the clipboard.
    var copied = holds(function () {
      return document.execCommand("copy");
    });
    note.textContent = copied ? "Copied." : "Copy the selected link.";
  };
  // The game's own parts are out of place without it.
  document.documentElement.className += " unable";
  page.hidden = false;
})();

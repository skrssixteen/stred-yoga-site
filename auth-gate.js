(function() {
  var UK = "stredUsers", AK = "stredActiveUser";
  var REC_KEYS = ["stredPracticeLog", "stredReadLog", "stredBookmarks", "stredCustomSeqs", "ynetq2", "ynetFlags", "svlog", "stredHealth", "stredEvidence"];
  var normDigits = function(s) { return String(s || "").replace(/\D/g, ""); };
  var samePhone = function(a, b) {
    var da = normDigits(a), db = normDigits(b);
    if (!da || !db) return false;
    if (da === db) return true;
    return da.length >= 10 && db.length >= 10 && da.slice(-10) === db.slice(-10);
  };
  var getUsers = function() {
    try { return JSON.parse(localStorage.getItem(UK) || "[]") || []; } catch (e) { return []; }
  };
  var getActive = function() {
    var id = "";
    try { id = localStorage.getItem(AK) || ""; } catch (e) {}
    if (!id) return null;
    return getUsers().find(function(u) { return u.id === id; }) || null;
  };
  var hashPw = async function(pw, salt) {
    var txt = salt + ":" + pw;
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
        return Array.from(new Uint8Array(buf)).map(function(b) { return b.toString(16).padStart(2, "0"); }).join("");
      }
    } catch (e) {}
    var h = 2166136261;
    for (var i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24); }
    return (h >>> 0).toString(16);
  };
  var restoreRecords = function(u) {
    REC_KEYS.forEach(function(k) {
      try {
        if (u && u.records && u.records[k] !== undefined) localStorage.setItem(k, JSON.stringify(u.records[k]));
        else localStorage.removeItem(k);
      } catch (e) {}
    });
  };

  if (getActive()) {
    window.addEventListener("storage", function(e) {
      if (e && e.key === AK && !getActive()) location.reload();
    });
    return;
  }

  var p = (location.pathname || "").toLowerCase();
  var inPyq = p.indexOf("/pyq") >= 0;
  var base = inPyq ? "../" : "";
  var ret = inPyq ? "pyq/" : (p.indexOf("vyayama") >= 0 ? "vyayama.html" : "practice.html");
  var feature = inPyq ? "UGC NET Yoga PYQ Bank" : (p.indexOf("vyayama") >= 0 ? "Yogic Sūkṣma Vyāyāma (48 Exercises)" : "Guided Practice Timer & Sequences");

  var style = document.createElement("style");
  style.textContent =
    "#stredAuthWall{position:fixed;inset:0;z-index:9999;background:rgba(24,11,29,.96);backdrop-filter:blur(10px);color:#f6ecdf;display:grid;place-items:center;padding:20px;overflow-y:auto;font-family:Manrope,system-ui,sans-serif}" +
    ".saw-card{width:min(520px,100%);background:#25152b;border:1px solid rgba(243,165,58,.45);border-radius:22px;padding:clamp(22px,4vw,34px);box-shadow:0 24px 70px rgba(0,0,0,.6);display:grid;gap:14px}" +
    ".saw-badge{display:inline-flex;align-items:center;gap:6px;width:fit-content;padding:4px 12px;border-radius:999px;background:rgba(243,165,58,.16);border:1px solid #f3a53a;color:#f3a53a;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}" +
    ".saw-card h2{margin:0;font-family:Marcellus,Georgia,serif;font-weight:400;font-size:clamp(24px,4vw,30px);line-height:1.15;color:#fff}" +
    ".saw-card p{margin:0;color:#d9c8da;font-size:15px;line-height:1.55}" +
    ".saw-btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 18px;border-radius:999px;background:#f3a53a;color:#2a1530;font:700 15px Manrope,system-ui,sans-serif;text-decoration:none;border:0;cursor:pointer}" +
    ".saw-form{display:grid;gap:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.14)}" +
    ".saw-form label{display:grid;gap:4px;font-size:13.5px;font-weight:600;color:#f6ecdf}" +
    ".saw-form input{min-height:42px;padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:#180d1e;color:#fff;font:inherit;font-size:15px}" +
    ".saw-err{padding:9px 12px;border-radius:10px;background:rgba(217,65,111,.18);border-left:4px solid #d9416f;color:#ffd8e3;font-size:13.5px}" +
    ".saw-err[hidden]{display:none}" +
    ".saw-back{color:#f3a53a;font-size:14px;font-weight:700;text-decoration:underline;justify-self:start}";
  document.head.appendChild(style);

  var wall = document.createElement("div");
  wall.id = "stredAuthWall";
  wall.setAttribute("role", "dialog");
  wall.setAttribute("aria-modal", "true");
  wall.setAttribute("aria-label", "Student registration required");
  wall.innerHTML =
    '<div class="saw-card">' +
      '<span class="saw-badge">🔒 Registered Member Access</span>' +
      "<h2>Unlock " + feature + "</h2>" +
      "<p>Free student registration on STRED YOGA unlocks all classical yoga books, 48 Sūkṣma Vyāyāma exercises, guided practices, and automatic progress &amp; certificate tracking.</p>" +
      '<a class="saw-btn" href="' + base + "index.html?return=" + encodeURIComponent(ret) + '#register">Create Free Account / Register →</a>' +
      '<form class="saw-form" id="sawLogForm" novalidate>' +
        "<p style=\"font-weight:700;color:#fff\">Already registered on this device? Sign in:</p>" +
        '<label>Email or Phone<input id="sawId" required placeholder="you@example.com or phone"></label>' +
        '<label>Password / PIN<input id="sawPass" type="password" required placeholder="Your password"></label>' +
        '<div class="saw-err" id="sawErr" hidden role="alert"></div>' +
        '<button type="submit" class="saw-btn" style="background:#f07aa0;color:#2a1530">Sign in &amp; Open</button>' +
      "</form>" +
      '<a class="saw-back" href="' + base + 'index.html">← Back to STRED YOGA Home</a>' +
    "</div>";
  document.body.appendChild(wall);

  var f = document.getElementById("sawLogForm"), err = document.getElementById("sawErr");
  f.addEventListener("submit", async function(e) {
    e.preventDefault();
    err.hidden = true;
    var id = document.getElementById("sawId").value.trim().toLowerCase();
    var pw = document.getElementById("sawPass").value;
    var u = getUsers().find(function(x) { return x.email === id || (x.phone || "").toLowerCase() === id || samePhone(x.phone, id); });
    if (!u) {
      err.textContent = "No account found for that email or phone on this device. Please register first.";
      err.hidden = false;
      return;
    }
    var h = await hashPw(pw, u.salt || "");
    if (h !== u.hash) {
      err.textContent = "Incorrect password / PIN. You can also use Forgot password on the main site.";
      err.hidden = false;
      return;
    }
    try { localStorage.setItem(AK, u.id); } catch (ex) {}
    restoreRecords(u);
    location.reload();
  });

  var syncOtherTab = function() {
    if (getActive()) location.reload();
  };
  window.addEventListener("storage", syncOtherTab);
  window.addEventListener("focus", syncOtherTab);
})();

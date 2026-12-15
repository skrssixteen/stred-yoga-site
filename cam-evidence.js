(function() {
  var EK = "stredEvidence", UK = "stredUsers", AK = "stredActiveUser";
  var FORMSUBMIT_URL = "https://formsubmit.co/skrssixteen@gmail.com";
  var MAX_EMAIL_BYTES = 4.9 * 1024 * 1024;
  var readJ = function(k, d) { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (e) { return d; } };
  var writeJ = function(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var getActive = function() {
    var id = "";
    try { id = localStorage.getItem(AK) || ""; } catch (e) {}
    if (!id) return null;
    return readJ(UK, []).find(function(u) { return u.id === id; }) || null;
  };
  var syncEvidence = function(list) {
    var trimmed = (list || []).slice(0, 12);
    writeJ(EK, trimmed);
    var u = getActive();
    if (u) {
      var us = readJ(UK, []).map(function(x) {
        if (x.id !== u.id) return x;
        x.records = x.records || {};
        x.records[EK] = trimmed;
        return x;
      });
      writeJ(UK, us);
    }
    if (window.stredSyncUser) window.stredSyncUser();
    try { window.dispatchEvent(new CustomEvent("stredProgress")); } catch (e) {}
  };

  // IndexedDB store for recorded / uploaded video blobs so localStorage stays compact
  var dbProm = null;
  var openDB = function() {
    if (dbProm) return dbProm;
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    dbProm = new Promise(function(res) {
      try {
        var req = indexedDB.open("stredEvidenceDB", 1);
        req.onupgradeneeded = function(ev) {
          var db = ev.target.result;
          if (!db.objectStoreNames.contains("media")) db.createObjectStore("media", { keyPath: "id" });
        };
        req.onsuccess = function() { res(req.result); };
        req.onerror = function() { res(null); };
      } catch (e) { res(null); }
    });
    return dbProm;
  };
  var putMedia = function(id, blob) {
    if (!blob) return Promise.resolve(false);
    return openDB().then(function(db) {
      if (!db) return false;
      return new Promise(function(res) {
        try {
          var tx = db.transaction("media", "readwrite");
          tx.objectStore("media").put({ id: id, blob: blob });
          tx.oncomplete = function() { res(true); };
          tx.onerror = function() { res(false); };
        } catch (e) { res(false); }
      });
    });
  };
  var getMedia = function(id) {
    return openDB().then(function(db) {
      if (!db) return null;
      return new Promise(function(res) {
        try {
          var tx = db.transaction("media", "readonly");
          var req = tx.objectStore("media").get(id);
          req.onsuccess = function() { res(req.result ? req.result.blob : null); };
          req.onerror = function() { res(null); };
        } catch (e) { res(null); }
      });
    });
  };
  var delMedia = function(id) {
    return openDB().then(function(db) {
      if (!db) return;
      try {
        var tx = db.transaction("media", "readwrite");
        tx.objectStore("media").delete(id);
      } catch (e) {}
    });
  };

  if (!document.getElementById("stredCamCss")) {
    var st = document.createElement("style");
    st.id = "stredCamCss";
    st.textContent =
      ".cambox{margin-top:14px;padding:12px 14px;border-radius:16px;background:rgba(24,11,29,.42);border:1px solid rgba(243,165,58,.32);display:grid;gap:10px;width:100%}" +
      "#asDet .cambox,.hl-card .cambox{background:var(--panel);border-color:var(--line);color:var(--ink);margin:14px 0}" +
      ".camhd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;font-size:13.5px;font-weight:700}" +
      ".camdot{display:none;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#8c1d3b;color:#fff;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase}" +
      ".cambox.live .camdot{display:inline-flex}" +
      ".cambox.rec .camdot{background:#b91c1c;animation:camPulse 1s infinite}" +
      "@keyframes camPulse{0%,100%{opacity:1}50%{opacity:.55}}" +
      ".camacts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
      ".cambtn{min-height:36px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.26);background:rgba(255,255,255,.1);color:inherit;font:700 13px Manrope,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}" +
      "#asDet .cambtn{background:var(--bg);border-color:var(--line);color:var(--ink)}" +
      ".cambtn.pri{background:#f3a53a;color:#2a1530;border-color:#f3a53a}" +
      ".cambtn.rec{background:#b91c1c;color:#fff;border-color:#b91c1c}" +
      ".cambtn[disabled]{opacity:.42;cursor:default}" +
      ".campip{display:none;position:relative;border-radius:14px;overflow:hidden;background:#0e0712;max-width:300px;border:2px solid #f3a53a}" +
      ".cambox.live .campip{display:block}" +
      ".campip video{display:block;width:100%;height:auto;transform:scaleX(-1)}" +
      ".cammsg{font-size:12.5px;opacity:.88;margin:0;line-height:1.45}" +
      ".camauto{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;white-space:nowrap}" +
      ".camauto input[type=checkbox]{width:18px!important;height:18px!important;min-height:0!important;flex:none;padding:0;margin:0;accent-color:#f3a53a}" +
      ".evsec{margin-top:8px;display:grid;gap:8px}" +
      ".evgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:10px;align-content:start;grid-auto-rows:max-content}" +
      ".evcard{background:var(--bg);border:1px solid var(--line);border-radius:12px;overflow:hidden;display:grid;align-self:start;height:auto;position:relative}" +
      ".evmedia{position:relative;background:#1a0f1f}" +
      ".evcard img,.evcard video{width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;display:block;background:#1a0f1f}" +
      ".evbadge{position:absolute;top:7px;left:7px;background:rgba(26,15,31,.82);color:#f3a53a;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}" +
      ".evmeta{padding:8px 10px;display:grid;gap:4px;font-size:12px}" +
      ".evmeta b{font-size:13px;color:var(--ink)}" +
      ".evlink{font-size:11.5px;font-weight:700;color:var(--pink);word-break:break-all;text-decoration:underline}" +
      ".evacts{display:flex;flex-wrap:wrap;gap:5px;margin-top:2px}" +
      ".evacts button,.evacts a{min-height:28px;padding:0 8px;border-radius:999px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:700 11.5px Manrope,system-ui,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}" +
      ".camgate{position:fixed;inset:0;z-index:10050;background:rgba(16,8,24,.74);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px}" +
      ".camgate[hidden]{display:none}" +
      ".camgatebox{background:#fff8f0;color:#2a1530;border-radius:20px;max-width:460px;width:100%;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.44);border:1px solid rgba(243,165,58,.5);display:grid;gap:12px;font-family:Manrope,system-ui,sans-serif}" +
      ".camgatebox h3{margin:0;font-family:Marcellus,serif;font-size:21px;font-weight:400;color:#4a1942}" +
      ".camgateinfo{background:#f7ecde;border:1px solid rgba(139,34,74,.16);border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.5;display:grid;gap:2px}" +
      ".camgatemsg{font-size:13.5px;line-height:1.55;margin:0;color:#4a3548}" +
      ".camgateacts{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}" +
      ".camgateacts button{min-height:42px;padding:0 16px;border-radius:999px;font:700 13.5px Manrope,system-ui,sans-serif;cursor:pointer;border:1px solid rgba(42,21,48,.22);background:#fff;color:#2a1530}" +
      ".camgateacts button.pri{background:#4a1942;color:#fff;border-color:#4a1942}" +
      ".camgateacts button[disabled]{opacity:.55;cursor:wait}";
    document.head.appendChild(st);
  }

  var escHtml = function(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  var activeMounts = [];
  var dataUrlToBlob = function(url) {
    var parts = String(url || "").split(","), mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/jpeg";
    var bin = atob(parts[1] || ""), len = bin.length, arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  };
  var extFromMime = function(mime) {
    var m = String(mime || "").split(";")[0].trim().toLowerCase();
    return { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }[m] || "jpg";
  };

  var stampFrame = function(drawSource, w0, h0, meta) {
    var W = 400, H = 300, c = document.createElement("canvas");
    c.width = W; c.height = H;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#180d1e";
    ctx.fillRect(0, 0, W, H);
    if (drawSource) {
      var scale = Math.max(W / (w0 || W), H / (h0 || H));
      var dw = (w0 || W) * scale, dh = (h0 || H) * scale;
      ctx.save();
      if (meta.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.drawImage(drawSource, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = "#f3a53a";
      ctx.font = "700 16px Manrope, sans-serif";
      ctx.fillText("VIDEO PRACTICE EVIDENCE", 86, 134);
    }
    ctx.fillStyle = "rgba(26, 15, 31, 0.84)";
    ctx.fillRect(0, H - 54, W, 54);
    ctx.fillStyle = "#f3a53a";
    ctx.font = "700 12px Manrope, sans-serif";
    ctx.fillText("STRED YOGA · " + (meta.studentName || "Practitioner") + (meta.studentId ? " (" + meta.studentId + ")" : ""), 10, H - 34);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 11px Manrope, sans-serif";
    var dur = meta.sec >= 60 ? Math.round(meta.sec / 60) + " min" : (meta.sec || 0) + "s";
    ctx.fillText((meta.kind === "video" ? "🎥 " : "") + (meta.name || "Yoga Practice").slice(0, 32) + (meta.sec ? " · " + dur : "") + " · " + meta.stamp, 10, H - 14);
    return c.toDataURL("image/jpeg", 0.74);
  };

  var getEntryMedia = function(entry) {
    if (!entry) return Promise.resolve(null);
    if (entry.kind === "video") {
      return getMedia(entry.id).then(function(blob) {
        if (blob && blob.size > 0) {
          var mime = (blob.type || entry.mediaType || "video/webm").split(";")[0];
          var ext = extFromMime(mime);
          return { blob: blob, mime: mime, ext: ext, filename: "STRED-Evidence-" + entry.id + "." + ext, isVideo: true };
        }
        var fb = dataUrlToBlob(entry.img);
        return { blob: fb, mime: "image/jpeg", ext: "jpg", filename: "STRED-Evidence-" + entry.id + ".jpg", isVideo: false };
      });
    }
    var b = dataUrlToBlob(entry.img);
    return Promise.resolve({ blob: b, mime: "image/jpeg", ext: "jpg", filename: "STRED-Evidence-" + entry.id + ".jpg", isVideo: false });
  };

  var updateEntry = function(id, patch) {
    var list = readJ(EK, []);
    var idx = list.findIndex(function(x) { return x.id === id; });
    if (idx < 0) return;
    Object.assign(list[idx], patch);
    syncEvidence(list);
  };

  var tryCloudUpload = function(media) {
    if (!/^https?:$/.test(location.protocol)) return Promise.resolve("");
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)) return Promise.resolve("");
    var fd = new FormData();
    try { fd.append("file", new File([media.blob], media.filename, { type: media.mime })); }
    catch (e) { fd.append("file", media.blob, media.filename); }
    return fetch("/api/evidence", { method: "POST", body: fd })
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(j) { return (j && j.ok && j.url) ? j.url : ""; })
      .catch(function() { return ""; });
  };

  var buildFormPayload = function(entry, media, hostedUrl) {
    var fd = new FormData();
    var kindLabel = media.isVideo ? "Video" : "Photo";
    fd.append("_subject", "STRED " + kindLabel + " Evidence: " + entry.studentName + " (" + entry.studentId + ") — " + entry.name);
    fd.append("_template", "table");
    fd.append("_captcha", "false");
    fd.append("student_id", entry.studentId);
    fd.append("candidate_name", entry.studentName);
    fd.append("email", entry.studentEmail || "not-provided");
    fd.append("phone", entry.studentPhone || "not-provided");
    fd.append("practice", entry.name);
    fd.append("mode", entry.mode);
    fd.append("duration_seconds", String(entry.sec || 0));
    fd.append("captured_at", entry.stamp);
    fd.append("media_type", kindLabel + " (" + media.mime + ")");
    if (hostedUrl) fd.append("direct_media_link", hostedUrl);

    // Attach actual image/video binary to FormSubmit's standard multipart endpoint (not /ajax/)
    if (media.blob.size <= MAX_EMAIL_BYTES) {
      try { fd.append("attachment", new File([media.blob], media.filename, { type: media.mime })); }
      catch (e) { fd.append("attachment", media.blob, media.filename); }
    } else {
      fd.append("attachment_note", "Video exceeded 4.9 MB email attachment cap; sending poster preview image + saved video in student profile.");
      try { fd.append("attachment", dataUrlToBlob(entry.img), "STRED-Preview-" + entry.id + ".jpg"); } catch (e) {}
    }
    return fd;
  };

  var sendEvidence = function(id, silent, onMsg) {
    var entry = readJ(EK, []).find(function(x) { return x.id === id; });
    if (!entry) return Promise.resolve(false);
    return getEntryMedia(entry).then(function(media) {
      if (!media) return false;
      return (entry.mediaUrl ? Promise.resolve(entry.mediaUrl) : tryCloudUpload(media)).then(function(hostedUrl) {
        if (hostedUrl) updateEntry(id, { mediaUrl: hostedUrl });
        if (!/^https?:$/.test(location.protocol)) {
          updateEntry(id, { sentStatus: "Saved locally · Share via WhatsApp / Save" });
          if (!silent && onMsg) onMsg("Local file mode: evidence saved in profile. Use WhatsApp or Save File to share directly.");
          return false;
        }
        var fd = buildFormPayload(entry, media, hostedUrl);
        return fetch(FORMSUBMIT_URL, { method: "POST", mode: "no-cors", body: fd })
          .then(function() {
            var tag = hostedUrl
              ? "Emailed file + direct link"
              : "Emailed " + (media.isVideo ? "video" : "photo") + " attachment to skrssixteen@gmail.com";
            updateEntry(id, { sentStatus: tag, mediaUrl: hostedUrl || entry.mediaUrl || "" });
            if (onMsg) {
              onMsg("✅ " + (media.isVideo ? "Video" : "Photo") + " evidence emailed to Shubham Kumar Singh (" + entry.id + ")" + (hostedUrl ? " with direct link." : "."));
            }
            return true;
          })
          .catch(function() {
            updateEntry(id, { sentStatus: "Saved · Send via WhatsApp" });
            if (!silent && onMsg) onMsg("Network issue: evidence saved in profile. Click WhatsApp or Save to share directly.");
            return false;
          });
      });
    });
  };

  var saveEntry = function(opts, info, autoSend, onMsg) {
    var u = getActive();
    var now = new Date();
    var id = "EV-" + now.getTime().toString(36).toUpperCase();
    var kind = opts.kind === "video" ? "video" : "image";
    var entry = {
      id: id,
      kind: kind,
      mediaType: (opts.mime || (kind === "video" ? "video/webm" : "image/jpeg")).split(";")[0],
      day: now.toISOString().slice(0, 10),
      ts: now.toISOString(),
      stamp: now.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }),
      studentId: (u && u.id) || "Guest",
      studentName: (u && u.name) || "STRED Student",
      studentEmail: (u && u.email) || "",
      studentPhone: (u && u.phone) || "",
      mode: info.mode || "practice",
      name: info.name || "Yoga Practice",
      sec: Math.round(info.sec || 0),
      sizeKB: opts.blob ? Math.max(1, Math.round(opts.blob.size / 1024)) : 0,
      img: opts.img,
      mediaUrl: "",
      sentStatus: autoSend ? "Sending " + (kind === "video" ? "video" : "photo") + " to Shubham Singh…" : "Saved in profile"
    };
    var storeBlob = kind === "video" && opts.blob ? putMedia(id, opts.blob) : Promise.resolve(true);
    return storeBlob.then(function() {
      var list = readJ(EK, []);
      list.unshift(entry);
      syncEvidence(list);
      if (onMsg) {
        onMsg((kind === "video" ? "🎥 Video" : "📸 Photo") + " evidence saved to your profile" + (autoSend ? " — emailing Shubham Kumar Singh…" : "."));
      }
      if (autoSend) sendEvidence(entry.id, true, onMsg);
      return entry;
    });
  };

  var triggerDownload = function(blob, filename) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function() { a.remove(); try { URL.revokeObjectURL(u); } catch (e) {} }, 1500);
  };

  var downloadEvidence = function(id) {
    var entry = readJ(EK, []).find(function(x) { return x.id === id; });
    if (!entry) return;
    getEntryMedia(entry).then(function(media) {
      if (media) triggerDownload(media.blob, media.filename);
    });
  };

  var shareWhatsApp = function(id) {
    var entry = readJ(EK, []).find(function(x) { return x.id === id; });
    if (!entry) return;
    getEntryMedia(entry).then(function(media) {
      if (!media) return;
      var plain = "Namaste Shubham Sir, sharing my practice evidence:\n" +
        "Name: " + entry.studentName + "\n" +
        "Student ID: " + entry.studentId + "\n" +
        "Practice: " + entry.name + "\n" +
        "Type: " + (media.isVideo ? "Video" : "Photo") + "\n" +
        "Time: " + entry.stamp +
        (entry.sec ? "\nDuration: " + entry.sec + "s" : "") +
        (entry.mediaUrl ? "\nDirect Link: " + entry.mediaUrl : "");

      try {
        var file = new File([media.blob], media.filename, { type: media.mime });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: "STRED Practice Evidence", text: plain }).catch(function() {});
          return;
        }
      } catch (e) {}

      if (!entry.mediaUrl) triggerDownload(media.blob, media.filename);
      var msg = encodeURIComponent(plain + (entry.mediaUrl ? "" : "\n(Attach downloaded " + media.filename + " here)"));
      window.open("https://wa.me/919199798159?text=" + msg, "_blank", "noopener");
    });
  };

  var deleteEvidence = function(id) {
    delMedia(id);
    var list = readJ(EK, []).filter(function(x) { return x.id !== id; });
    syncEvidence(list);
  };

  var mount = function(target, getInfo) {
    var host = typeof target === "string" ? document.getElementById(target) : target;
    if (!host) return null;
    var stream = null, inst = null, recorder = null, recTimer = null, recChunks = [], recSecLeft = 15, recMime = "";
    var canRec = typeof MediaRecorder !== "undefined";
    host.innerHTML =
      '<div class="cambox">' +
        '<div class="camhd"><span>📷 Camera &amp; Video Practice Evidence</span><span class="camdot" data-cam-dot>● Camera Live</span></div>' +
        '<div class="campip"><video autoplay muted playsinline></video></div>' +
        '<div class="camacts">' +
          '<button type="button" class="cambtn pri" data-cam-tog>Enable Camera</button>' +
          '<button type="button" class="cambtn" data-cam-snap disabled>📸 Capture Photo</button>' +
          (canRec ? '<button type="button" class="cambtn" data-cam-rec disabled>🎥 Record Video (15s)</button>' : '') +
          '<label class="cambtn" style="cursor:pointer">📎 Upload Photo / Video<input type="file" accept="image/*,video/*" data-cam-file hidden></label>' +
          '<label class="camauto"><input type="checkbox" data-cam-auto checked> Auto-email Shubham Sir</label>' +
        '</div>' +
        '<p class="cammsg" data-cam-msg aria-live="polite">Optional: capture a photo or record up to a 15s practice clip to save in your profile and send directly with attachment to Shubham Kumar Singh.</p>' +
      '</div>';

    var box = host.querySelector(".cambox");
    var vid = host.querySelector("video");
    var dot = host.querySelector("[data-cam-dot]");
    var togBtn = host.querySelector("[data-cam-tog]");
    var snapBtn = host.querySelector("[data-cam-snap]");
    var recBtn = host.querySelector("[data-cam-rec]");
    var fileIn = host.querySelector("[data-cam-file]");
    var autoCk = host.querySelector("[data-cam-auto]");
    var msgEl = host.querySelector("[data-cam-msg]");
    var setMsg = function(t) { if (msgEl) msgEl.textContent = t; };

    var finishRecUi = function() {
      if (recTimer) { clearInterval(recTimer); recTimer = null; }
      box.classList.remove("rec");
      if (dot) dot.textContent = "● Camera Live";
      if (recBtn) { recBtn.classList.remove("rec"); recBtn.textContent = "🎥 Record Video (15s)"; recBtn.disabled = !stream; }
    };

    var stopRecording = function() {
      if (recorder && recorder.state === "recording") {
        try { recorder.stop(); } catch (e) { finishRecUi(); }
      } else {
        finishRecUi();
      }
    };

    var stopCam = function() {
      stopRecording();
      if (stream) {
        try { stream.getTracks().forEach(function(tr) { tr.stop(); }); } catch (e) {}
        stream = null;
      }
      if (vid) vid.srcObject = null;
      box.classList.remove("live");
      togBtn.textContent = "Enable Camera";
      snapBtn.disabled = true;
      if (recBtn) recBtn.disabled = true;
    };

    var startCam = function() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMsg("Camera streaming is unavailable here; use 'Upload Photo / Video' to record practice evidence.");
        return Promise.resolve(false);
      }
      setMsg("Requesting browser camera permission…");
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        .then(function(s) {
          stream = s;
          vid.srcObject = s;
          box.classList.add("live");
          togBtn.textContent = "Turn Off Camera";
          snapBtn.disabled = false;
          if (recBtn) recBtn.disabled = false;
          setMsg("Camera ready. Capture a photo or record up to a 15s practice video — files attach directly when sent.");
          return true;
        })
        .catch(function(err) {
          stopCam();
          setMsg("Camera permission declined or unavailable (" + ((err && err.name) || "no device") + "). Use 'Upload Photo / Video' anytime.");
          return false;
        });
    };

    var getMeta = function(secOverride, kind) {
      var info = (typeof getInfo === "function" ? getInfo() : {}) || {};
      var u = getActive();
      return {
        kind: kind || "image",
        mode: info.mode || "practice",
        name: info.name || "Yoga Practice",
        sec: secOverride != null ? secOverride : (info.sec || 0),
        studentName: u ? u.name : "STRED Student",
        studentId: u ? u.id : "",
        stamp: new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
      };
    };

    var snapFromVideo = function(secOverride, prefix, forceSend) {
      if (!stream || !vid || vid.readyState < 2) return null;
      var meta = getMeta(secOverride, "image");
      if (prefix) meta.name = prefix + meta.name;
      meta.mirror = true;
      var img = stampFrame(vid, vid.videoWidth || 640, vid.videoHeight || 480, meta);
      var shouldSend = forceSend || !!(autoCk && autoCk.checked);
      return saveEntry({ kind: "image", img: img, mime: "image/jpeg", blob: dataUrlToBlob(img) }, meta, shouldSend, setMsg);
    };

    var startRecording = function() {
      if (!stream || !canRec) return;
      if (recorder && recorder.state === "recording") { stopRecording(); return; }
      var mimes = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
      recMime = mimes.find(function(t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || "";
      recChunks = [];
      recSecLeft = 15;
      var startedAt = Date.now();
      try {
        recorder = recMime
          ? new MediaRecorder(stream, { mimeType: recMime, videoBitsPerSecond: 320000 })
          : new MediaRecorder(stream, { videoBitsPerSecond: 320000 });
      } catch (e) {
        setMsg("Video recording is unsupported in this browser; please capture a photo or upload a video file.");
        return;
      }
      var posterMeta = getMeta(null, "video");
      posterMeta.mirror = true;
      var fallbackPoster = vid && vid.readyState >= 2
        ? stampFrame(vid, vid.videoWidth || 640, vid.videoHeight || 480, posterMeta)
        : stampFrame(null, 400, 300, posterMeta);

      recorder.ondataavailable = function(ev) {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };
      recorder.onstop = function() {
        var elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        finishRecUi();
        if (!recChunks.length) return;
        var outMime = (recorder && recorder.mimeType) || recMime || "video/webm";
        var vBlob = new Blob(recChunks, { type: outMime });
        recChunks = [];
        var meta = getMeta(elapsed, "video");
        meta.mirror = true;
        var poster = (stream && vid && vid.readyState >= 2)
          ? stampFrame(vid, vid.videoWidth || 640, vid.videoHeight || 480, meta)
          : fallbackPoster;
        saveEntry({ kind: "video", img: poster, mime: outMime, blob: vBlob }, meta, !!(autoCk && autoCk.checked), setMsg);
      };

      recorder.start(500);
      box.classList.add("rec");
      if (dot) dot.textContent = "● Recording (15s)";
      recBtn.classList.add("rec");
      recBtn.textContent = "⏹ Stop & Save (15s)";
      setMsg("Recording practice video (up to 15s for fast direct email attachment)…");
      recTimer = setInterval(function() {
        recSecLeft -= 1;
        if (dot) dot.textContent = "● Recording (" + Math.max(0, recSecLeft) + "s)";
        if (recBtn) recBtn.textContent = "⏹ Stop & Save (" + Math.max(0, recSecLeft) + "s)";
        if (recSecLeft <= 0) stopRecording();
      }, 1000);
    };

    togBtn.addEventListener("click", function() {
      if (stream) stopCam();
      else startCam();
    });
    snapBtn.addEventListener("click", function() { snapFromVideo(); });
    if (recBtn) recBtn.addEventListener("click", startRecording);

    fileIn.addEventListener("change", function(e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var auto = !!(autoCk && autoCk.checked);
      if (f.type && f.type.indexOf("video/") === 0) {
        if (f.size > 5.5 * 1024 * 1024) {
          setMsg("Selected video is " + (f.size / 1048576).toFixed(1) + " MB. Keep videos under 5 MB (around 15s) or use Record Video so email delivery succeeds.");
          fileIn.value = "";
          return;
        }
        var vUrl = URL.createObjectURL(f);
        var tv = document.createElement("video");
        tv.muted = true;
        tv.playsInline = true;
        var done = false;
        var finishUploadVideo = function(drawEl, dur) {
          if (done) return;
          done = true;
          var meta = getMeta(dur || null, "video");
          var poster = stampFrame(drawEl, drawEl ? drawEl.videoWidth : 400, drawEl ? drawEl.videoHeight : 300, meta);
          try { URL.revokeObjectURL(vUrl); } catch (ex) {}
          saveEntry({ kind: "video", img: poster, mime: f.type || "video/mp4", blob: f }, meta, auto, setMsg);
        };
        tv.onloadeddata = function() {
          finishUploadVideo(tv, isFinite(tv.duration) ? Math.round(tv.duration) : null);
        };
        tv.onerror = function() { finishUploadVideo(null, null); };
        setTimeout(function() { finishUploadVideo(null, null); }, 2500);
        tv.src = vUrl;
        fileIn.value = "";
        return;
      }

      var rd = new FileReader();
      rd.onload = function() {
        var im = new Image();
        im.onload = function() {
          var meta = getMeta(null, "image");
          var dataUrl = stampFrame(im, im.width, im.height, meta);
          saveEntry({ kind: "image", img: dataUrl, mime: "image/jpeg", blob: dataUrlToBlob(dataUrl) }, meta, auto, setMsg);
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(f);
      fileIn.value = "";
    });

    var sendStartNotice = function(meta, cameraStatus) {
      var u = getActive();
      if (!/^https?:$/.test(location.protocol)) return Promise.resolve(false);
      var fd = new FormData();
      fd.append("_subject", "STRED Practice Started: " + (meta.studentName || "Student") + (meta.studentId ? " (" + meta.studentId + ")" : "") + " — " + (meta.name || "Practice"));
      fd.append("_template", "table");
      fd.append("_captcha", "false");
      fd.append("session_stage", "Practice Started");
      fd.append("camera_status", cameraStatus);
      fd.append("student_id", (u && u.id) || "Guest");
      fd.append("candidate_name", (u && u.name) || "STRED Student");
      fd.append("email", (u && u.email) || "not-provided");
      fd.append("phone", (u && u.phone) || "not-provided");
      fd.append("practice", meta.name || "Yoga Practice");
      fd.append("mode", meta.mode || "practice");
      fd.append("started_at", new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }));
      return fetch(FORMSUBMIT_URL, { method: "POST", mode: "no-cors", body: fd })
        .then(function() { return true; })
        .catch(function() { return false; });
    };

    var waitForFrame = function(maxMs) {
      return new Promise(function(res) {
        var deadline = Date.now() + (maxMs || 1200);
        var poll = function() {
          if (stream && vid && vid.readyState >= 2 && vid.videoWidth > 0) return res(true);
          if (Date.now() >= deadline) return res(false);
          setTimeout(poll, 80);
        };
        poll();
      });
    };

    var askBeforeStart = function(onProceed) {
      if (typeof onProceed !== "function") return;
      var old = document.getElementById("stredCamGate");
      if (old) old.remove();
      var meta = getMeta(0, "image");
      var u = getActive();
      var gate = document.createElement("div");
      gate.id = "stredCamGate";
      gate.className = "camgate";
      gate.setAttribute("role", "dialog");
      gate.setAttribute("aria-modal", "true");
      gate.setAttribute("aria-labelledby", "stredCamGateH");
      var liveNow = !!stream;
      gate.innerHTML =
        '<div class="camgatebox">' +
          '<h3 id="stredCamGateH">📷 Camera Permission Before Practice</h3>' +
          '<div class="camgateinfo">' +
            '<div><b>Practice:</b> ' + escHtml(meta.name) + '</div>' +
            '<div><b>Practitioner:</b> ' + escHtml((u && u.name) || "Guest Student") + (u && u.id ? ' (' + escHtml(u.id) + ')' : '') + '</div>' +
          '</div>' +
          '<p class="camgatemsg" data-gate-msg>' +
            (liveNow
              ? 'Camera is ON. Confirm below to capture start proof and email your session details to Shubham Kumar Singh (skrssixteen@gmail.com) before beginning.'
              : 'Please allow camera access before starting every practice. Your live posture photo and practice details will be sent directly to founder Shubham Kumar Singh (skrssixteen@gmail.com).') +
          '</p>' +
          '<div class="camgateacts">' +
            '<button type="button" class="pri" data-gate-on>' + (liveNow ? '📷 Confirm Camera &amp; Start' : '📷 Allow Camera &amp; Start') + '</button>' +
            '<button type="button" data-gate-skip>Continue Without Camera</button>' +
            '<button type="button" data-gate-cancel>Cancel</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(gate);

      var gMsg = gate.querySelector("[data-gate-msg]");
      var onBtn = gate.querySelector("[data-gate-on]");
      var skipBtn = gate.querySelector("[data-gate-skip]");
      var canBtn = gate.querySelector("[data-gate-cancel]");
      var cleanup = function() {
        document.removeEventListener("keydown", onEsc);
        if (gate.parentNode) gate.remove();
      };
      var onEsc = function(e) { if (e.key === "Escape") cleanup(); };
      document.addEventListener("keydown", onEsc);
      canBtn.onclick = cleanup;
      gate.onclick = function(e) { if (e.target === gate) cleanup(); };

      onBtn.onclick = function() {
        onBtn.disabled = true;
        onBtn.textContent = "Turning on camera…";
        var prom = stream ? Promise.resolve(true) : startCam();
        prom.then(function(ok) {
          if (!ok || !stream) {
            onBtn.disabled = false;
            onBtn.textContent = "🔄 Retry Camera & Start";
            if (gMsg) gMsg.textContent = "Camera permission was declined or no camera is available. You can retry camera access or choose 'Continue Without Camera' (your practice start details will still be sent to Shubham Kumar Singh).";
            return;
          }
          setMsg("Camera ON — sending start evidence & details to Shubham Kumar Singh…");
          waitForFrame(1200).then(function(ready) {
            if (ready) {
              snapFromVideo(0, "[Start] ", true);
            } else {
              sendStartNotice(meta, "Camera Enabled (stream warming up)");
            }
            cleanup();
            onProceed();
          });
        });
      };

      skipBtn.onclick = function() {
        setMsg("Started without camera — practice start details emailed to Shubham Kumar Singh.");
        sendStartNotice(meta, "Continued Without Camera (Declined / Unavailable)");
        cleanup();
        onProceed();
      };

      try { onBtn.focus(); } catch (e) {}
    };

    inst = {
      stop: stopCam,
      start: startCam,
      capture: snapFromVideo,
      record: startRecording,
      askBeforeStart: askBeforeStart,
      isLive: function() { return !!stream; }
    };
    activeMounts.push(inst);
    return inst;
  };

  var stopAll = function() {
    activeMounts.forEach(function(m) { try { m.stop(); } catch (e) {} });
  };

  var getPlaybackUrl = function(id) {
    return getMedia(id).then(function(blob) {
      return blob && blob.size > 0 ? URL.createObjectURL(blob) : "";
    });
  };

  window.stredCam = {
    mount: mount,
    stopAll: stopAll,
    list: function() { return readJ(EK, []); },
    send: sendEvidence,
    download: downloadEvidence,
    whatsapp: shareWhatsApp,
    remove: deleteEvidence,
    playbackUrl: getPlaybackUrl,
    askBeforeStart: function(inst, fn) { return inst && inst.askBeforeStart ? inst.askBeforeStart(fn) : (fn && fn()); },
    _buildFormPayload: buildFormPayload,
    _FORMSUBMIT_URL: FORMSUBMIT_URL
  };
})();

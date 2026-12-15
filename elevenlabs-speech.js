(function () {
  "use strict";

  var synth = window.speechSynthesis;
  if (!synth) return;

  var nativeSpeak = synth.speak.bind(synth);
  var nativeCancel = synth.cancel.bind(synth);
  var activeAudio = null;
  var activeController = null;
  var generation = 0;
  var enabled = false;

  fetch("/api/elevenlabs/status")
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (status) {
      enabled = !!(status && status.configured);
      if (enabled) install();
    })
    .catch(function () {});

  function install() {
    synth.speak = function (utterance) {
      var text = (utterance && utterance.text) ? String(utterance.text).trim() : "";
      if (!text) return;

      var code = (utterance.lang || "en").toLowerCase();
      var language = code.indexOf("hi") === 0 ? "hi"
        : code.indexOf("kn") === 0 ? "kn"
        : code.indexOf("sa") === 0 ? "sa"
        : "en";
      var myGeneration = ++generation;

      if (activeController) activeController.abort();
      activeController = new AbortController();

      fetch("/api/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text, language: language }),
        signal: activeController.signal
      }).then(function (response) {
        if (!response.ok) throw new Error("Speech service unavailable");
        return response.blob();
      }).then(function (blob) {
        if (myGeneration !== generation) return;
        if (activeAudio) {
          activeAudio.pause();
          activeAudio.currentTime = 0;
        }
        activeAudio = new Audio(URL.createObjectURL(blob));
        activeAudio.onended = function () {
          if (typeof utterance.onend === "function") utterance.onend();
        };
        activeAudio.onerror = function () {
          if (typeof utterance.onerror === "function") utterance.onerror();
        };
        activeAudio.play().catch(function () {
          if (typeof utterance.onerror === "function") utterance.onerror();
        });
      }).catch(function () {
        if (myGeneration !== generation) return;
        nativeSpeak(utterance);
      });
    };

    synth.cancel = function () {
      generation++;
      if (activeController) activeController.abort();
      if (activeAudio) {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      }
      nativeCancel();
    };
  }

  synth.__stredNativeSpeak = nativeSpeak;
})();

/* ==========================================================================
   BODAS DE PLATA · Lógica de la invitación
   - Animaciones al hacer scroll (IntersectionObserver)
   - Cuenta regresiva
   - Botones de calendario y WhatsApp
   - Formulario RSVP → Google Apps Script → Google Sheets
   ========================================================================== */
(function () {
  "use strict";

  var CFG = window.INVITACION_CONFIG || {};

  document.documentElement.classList.remove("no-js");

  /* ------------------------------------------------------------------------
     1. Aparición al hacer scroll
     ------------------------------------------------------------------------ */
  function initReveal() {
    var items = document.querySelectorAll(".reveal");

    // Retraso escalonado para elementos hermanos dentro de la misma sección
    items.forEach(function (el) {
      var siblings = el.parentElement.querySelectorAll(":scope > .reveal");
      var idx = Array.prototype.indexOf.call(siblings, el);
      if (idx > 0) el.style.setProperty("--reveal-delay", Math.min(idx * 0.12, 0.6) + "s");
    });

    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });

    items.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------------
     2. Barra de progreso de lectura
     ------------------------------------------------------------------------ */
  function initProgress() {
    var bar = document.getElementById("progressBar");
    if (!bar) return;
    var ticking = false;
    function update() {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? h.scrollTop / max : 0) + ")";
      ticking = false;
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------------
     3. Cuenta regresiva
     ------------------------------------------------------------------------ */
  function initCountdown() {
    var target = new Date(CFG.EVENT_DATE).getTime();
    var end = new Date(CFG.EVENT_END || CFG.EVENT_DATE).getTime();
    var box = document.getElementById("countdown");
    var done = document.getElementById("countdownDone");
    if (!box || isNaN(target)) return;

    var nodes = {};
    box.querySelectorAll("[data-unit]").forEach(function (n) { nodes[n.dataset.unit] = n; });

    function pad(n) { return n < 10 ? "0" + n : String(n); }

    function set(unit, value) {
      var node = nodes[unit];
      if (node.textContent !== value) {
        node.textContent = value;
        node.classList.remove("tick");
        void node.offsetWidth; // reinicia la animación
        node.classList.add("tick");
      }
    }

    function tick() {
      var now = Date.now();
      var diff = target - now;

      if (diff <= 0) {
        box.hidden = true;
        done.hidden = false;
        done.textContent = now < end ? "¡Hoy es el gran día!" : "¡Gracias por acompañarnos!";
        clearInterval(timer);
        return;
      }

      var s = Math.floor(diff / 1000);
      set("days", String(Math.floor(s / 86400)));
      set("hours", pad(Math.floor((s % 86400) / 3600)));
      set("minutes", pad(Math.floor((s % 3600) / 60)));
      set("seconds", pad(s % 60));
    }

    var timer = setInterval(tick, 1000);
    tick();
  }

  /* ------------------------------------------------------------------------
     4. Calendario (Google Calendar + archivo .ics para iPhone/Outlook)
     ------------------------------------------------------------------------ */
  function toUTCStamp(date) {
    return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }

  function initCalendar() {
    var start = new Date(CFG.EVENT_DATE);
    var end = new Date(CFG.EVENT_END);
    var title = "Bodas de Plata · Eloísa & José Luis";
    var details = "Renovación de votos por sus 25 años de unión.\n14:00 h Misa: Parroquia San Lorenzo Diácono y Mártir.\nRecepción: Jardín La Gloria.\n\nInvitación: " + location.href.split("#")[0];
    var place = "Parroquia San Lorenzo Diácono y Mártir, Calle Constituyentes S/N, 68263 San Lorenzo Cacaotepec, Oax.";

    var gcal = document.getElementById("gcalBtn");
    if (gcal) {
      gcal.href = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
        "&text=" + encodeURIComponent(title) +
        "&dates=" + toUTCStamp(start) + "/" + toUTCStamp(end) +
        "&details=" + encodeURIComponent(details) +
        "&location=" + encodeURIComponent(place);
    }

    var ics = document.getElementById("icsBtn");
    if (ics) {
      ics.addEventListener("click", function () {
        var esc = function (s) { return s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n"); };
        var body = [
          "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BodasDePlata//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
          "BEGIN:VEVENT",
          "UID:bodas-plata-20261228@invitacion",
          "DTSTAMP:" + toUTCStamp(new Date()),
          "DTSTART:" + toUTCStamp(start),
          "DTEND:" + toUTCStamp(end),
          "SUMMARY:" + esc(title),
          "DESCRIPTION:" + esc(details),
          "LOCATION:" + esc(place),
          "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + esc(title), "END:VALARM",
          "END:VEVENT", "END:VCALENDAR"
        ].join("\r\n");
        var blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "bodas-de-plata.ics";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. WhatsApp
     ------------------------------------------------------------------------ */
  function initWhatsApp() {
    var btn = document.getElementById("whatsappBtn");
    if (!btn) return;
    btn.href = "https://wa.me/" + CFG.WHATSAPP_NUMBER + "?text=" + encodeURIComponent(CFG.WHATSAPP_MESSAGE || "");
  }

  /* ------------------------------------------------------------------------
     6. Invitación personalizada + Formulario RSVP
     ------------------------------------------------------------------------
     Cada invitado abre su enlace personal:  https://…/?i=CODIGO
     La página consulta al Apps Script su nombre, pases y respuesta previa.
     Sin código es la INVITACIÓN GENERAL: formulario abierto (nombre + personas),
     independiente de las personales; se guarda en la hoja "Invitación general".
     ------------------------------------------------------------------------ */
  var GUEST_CODE = (new URLSearchParams(location.search).get("i") || "")
    .toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);

  // La consulta arranca de inmediato (antes de que termine de cargar la página)
  var guestRequest = GUEST_CODE ? fetchGuest(GUEST_CODE) : null;
  if (guestRequest) guestRequest.catch(function () {}); // el error se muestra al terminar de cargar

  function fetchGuest(code) {
    if (!CFG.SCRIPT_URL) {
      // Modo demo (sin Apps Script configurado): invitado de ejemplo
      return new Promise(function (resolve) {
        setTimeout(function () { resolve({ nombre: "Familia de Ejemplo", pases: 4, respuesta: "", confirmados: 0 }); }, 600);
      });
    }
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 20000) : null;
    return fetch(CFG.SCRIPT_URL + "?i=" + encodeURIComponent(code), { signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (timer) clearTimeout(timer);
        if (data && data.ok && data.invitado) return data.invitado;
        var err = new Error((data && data.error) || "server");
        err.notFound = data && data.error === "not_found";
        throw err;
      });
  }

  function plural(n, one, many) { return n === 1 ? one : many; }

  /* Rellena todos los elementos marcados con data-guest="…" */
  function paintGuest(g) {
    var map = {
      nombre: g.nombre,
      pases: String(g.pases),
      pasesLabel: plural(g.pases, "pase", "pases"),
      pasesText: g.pases + " " + plural(g.pases, "lugar", "lugares"),
      pasesReservados: "Tienes " + g.pases + " " + plural(g.pases, "pase reservado", "pases reservados")
    };
    document.querySelectorAll("[data-guest]").forEach(function (el) {
      var v = map[el.dataset.guest];
      if (v !== undefined) el.textContent = v;
    });
    document.getElementById("heroGuest").hidden = false;
    document.getElementById("guestPass").hidden = false;
    document.title = "Invitación para " + g.nombre + " · Bodas de Plata";
  }

  function initRSVP() {
    var form = document.getElementById("rsvpForm");
    if (!form) return;

    var states = {
      loading: document.getElementById("rsvpLoading"),
      error: document.getElementById("rsvpError"),
      form: form,
      success: document.getElementById("rsvpSuccess")
    };
    var errTitle = document.getElementById("rsvpErrorTitle");
    var errText = document.getElementById("rsvpErrorText");
    var retryBtn = document.getElementById("retryBtn");
    var guestsField = document.getElementById("guestsField");
    var guests = document.getElementById("asistentes");
    var message = document.getElementById("mensaje");
    var honeypot = document.getElementById("website");
    var submitBtn = document.getElementById("submitBtn");
    var status = document.getElementById("formStatus");
    var successTitle = document.getElementById("successTitle");
    var successText = document.getElementById("successText");
    var changeBtn = document.getElementById("changeBtn");
    var minus = form.querySelector('[data-step="-1"]');
    var plus = form.querySelector('[data-step="1"]');
    var guest = null;
    var MAX = 1;

    function show(name) {
      Object.keys(states).forEach(function (k) { states[k].hidden = k !== name; });
    }

    /* --- Selector numérico (limitado a los pases de la invitación) --- */
    function clampGuests() {
      var v = parseInt(guests.value, 10);
      if (isNaN(v) || v < 1) v = 1;
      if (v > MAX) v = MAX;
      guests.value = v;
      minus.disabled = v <= 1;
      plus.disabled = v >= MAX;
      return v;
    }
    form.querySelectorAll(".stepper__btn").forEach(function (b) {
      b.addEventListener("click", function () {
        guests.value = (parseInt(guests.value, 10) || 1) + Number(b.dataset.step);
        clampGuests();
        if (navigator.vibrate) navigator.vibrate(8);
      });
    });
    guests.addEventListener("change", clampGuests);
    guests.addEventListener("blur", clampGuests);

    /* --- Sí / No --- */
    function attending() { return form.querySelector('input[name="asistira"]:checked').value !== "no"; }
    form.querySelectorAll('input[name="asistira"]').forEach(function (r) {
      r.addEventListener("change", function () {
        guestsField.hidden = !attending();
        submitBtn.querySelector(".btn__label").textContent = attending() ? "Confirmar asistencia" : "Enviar respuesta";
      });
    });

    function setLoading(on) {
      submitBtn.classList.toggle("is-loading", on);
      submitBtn.disabled = on;
      submitBtn.querySelector(".btn__label").textContent = on ? "Enviando…" : (attending() ? "Confirmar asistencia" : "Enviar respuesta");
    }
    function setStatus(text, type) {
      status.textContent = text || "";
      status.className = "form-status" + (type ? " is-" + type : "");
    }

    function showSuccess(respuesta, n, animate) {
      var yes = respuesta !== "No asistirá";
      states.success.classList.toggle("rsvp-success--no", !yes);
      successTitle.textContent = yes ? "¡Gracias por confirmar!" : "Gracias por avisarnos";
      successText.textContent = yes
        ? "Registramos " + n + " " + plural(n, "persona", "personas") + " para " + guest.nombre + ". ¡Nos hace muy felices que nos acompañen!"
        : "Registramos que " + guest.nombre + " no podrá asistir. Los tendremos presentes en este día tan especial.";
      show("success");
      if (animate) {
        states.success.focus({ preventScroll: true });
        states.success.scrollIntoView({ behavior: "smooth", block: "center" });
        if (yes) confetti();
      }
    }

    /* Prepara el formulario con los datos del invitado */
    function openForm() {
      MAX = guest.pases;
      guests.max = MAX;
      var prevYes = guest.respuesta !== "No asistirá";
      form.querySelector('input[name="asistira"][value="' + (prevYes ? "si" : "no") + '"]').checked = true;
      guestsField.hidden = !prevYes;
      guests.value = guest.confirmados > 0 ? guest.confirmados : MAX;
      clampGuests();
      setStatus("");
      setLoading(false);
      show("form");
    }

    function showError(err) {
      if (err && err.notFound) {
        errTitle.textContent = "No encontramos esta invitación";
        errText.textContent = "Revisa que el enlace esté completo o escríbenos por WhatsApp para ayudarte.";
        retryBtn.hidden = true;
      } else {
        errTitle.textContent = "No pudimos cargar tu invitación";
        errText.textContent = "Revisa tu conexión a internet e inténtalo de nuevo.";
        retryBtn.hidden = false;
      }
      show("error");
    }

    function load(request) {
      show("loading");
      request.then(function (g) {
        guest = g;
        paintGuest(g);
        if (!(g.pases >= 1)) {
          errTitle.textContent = "Tu invitación está en preparación";
          errText.textContent = "Escríbenos por WhatsApp y con gusto te ayudamos.";
          retryBtn.hidden = true;
          show("error");
        } else if (g.respuesta) {
          showSuccess(g.respuesta, g.confirmados, false);
        } else {
          openForm();
        }
      }).catch(function (err) {
        console.error("[Invitación]", err);
        showError(err);
      });
    }

    if (!GUEST_CODE) {
      states.loading.hidden = true;
      initGeneral();             // enlace general: formulario abierto, como la invitación original
      return;
    }
    load(guestRequest);
    retryBtn.addEventListener("click", function () { load(fetchGuest(GUEST_CODE)); });
    changeBtn.addEventListener("click", openForm);

    /* --- Envío --- */
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      setStatus("");
      var yes = attending();
      var n = yes ? clampGuests() : 0;

      // Bot detectado por el campo trampa: fingimos éxito sin enviar.
      if (honeypot.value) { showSuccess(yes ? "Asistirá" : "No asistirá", n, true); return; }

      var payload = {
        id: makeId(),                 // evita registros duplicados si se reintenta
        codigo: GUEST_CODE,
        asistira: yes ? "si" : "no",
        asistentes: n,
        mensaje: message.value.trim().slice(0, 500),
        userAgent: navigator.userAgent.slice(0, 150)
      };

      setLoading(true);
      var send = CFG.SCRIPT_URL
        ? sendRSVP(payload)
        : new Promise(function (r) { setTimeout(function () { r({ ok: true }); }, 700); }); // modo demo

      send.then(function () {
        guest.respuesta = yes ? "Asistirá" : "No asistirá";
        guest.confirmados = n;
        setLoading(false);
        showSuccess(guest.respuesta, n, true);
      }).catch(function (err) {
        console.error("[RSVP]", err);
        setLoading(false);
        setStatus(err && err.userMessage
          ? err.userMessage
          : "No pudimos registrar tu respuesta. Revisa tu conexión e inténtalo de nuevo, o escríbenos por WhatsApp.", "error");
      });
    });
  }

  /* ------------------------------------------------------------------------
     6b. Invitación general (enlace sin código) — igual que la invitación original
     ------------------------------------------------------------------------ */
  var GENERAL_KEY = "bodasPlata_rsvpGeneral";

  function initGeneral() {
    var form = document.getElementById("generalForm");
    var success = document.getElementById("generalSuccess");
    if (!form || !success) return;

    var nameInput = document.getElementById("gFamilia");
    var nameError = document.getElementById("gFamiliaError");
    var guests = document.getElementById("gAsistentes");
    var message = document.getElementById("gMensaje");
    var honeypot = document.getElementById("gWebsite");
    var submitBtn = document.getElementById("gSubmitBtn");
    var status = document.getElementById("gFormStatus");
    var successText = document.getElementById("gSuccessText");
    var another = document.getElementById("gAnotherBtn");
    var minus = form.querySelector('[data-step="-1"]');
    var plus = form.querySelector('[data-step="1"]');
    var MAX = Number(CFG.MAX_GUESTS) || 10;
    guests.max = MAX;

    function clampGuests() {
      var v = parseInt(guests.value, 10);
      if (isNaN(v) || v < 1) v = 1;
      if (v > MAX) v = MAX;
      guests.value = v;
      minus.disabled = v <= 1;
      plus.disabled = v >= MAX;
      return v;
    }
    form.querySelectorAll(".stepper__btn").forEach(function (b) {
      b.addEventListener("click", function () {
        guests.value = (parseInt(guests.value, 10) || 1) + Number(b.dataset.step);
        clampGuests();
        if (navigator.vibrate) navigator.vibrate(8);
      });
    });
    guests.addEventListener("change", clampGuests);
    guests.addEventListener("blur", clampGuests);
    clampGuests();

    function validate() {
      var name = nameInput.value.trim().replace(/\s+/g, " ");
      if (name.length < 3) {
        nameInput.setAttribute("aria-invalid", "true");
        nameError.textContent = "Por favor escribe el nombre de tu familia o tu nombre completo.";
        nameInput.focus();
        return null;
      }
      nameInput.removeAttribute("aria-invalid");
      nameError.textContent = "";
      return name;
    }
    nameInput.addEventListener("input", function () {
      if (nameInput.getAttribute("aria-invalid")) validate();
    });

    function setLoading(on) {
      submitBtn.classList.toggle("is-loading", on);
      submitBtn.disabled = on;
      submitBtn.querySelector(".btn__label").textContent = on ? "Enviando…" : "Confirmar asistencia";
    }
    function setStatus(text, type) {
      status.textContent = text || "";
      status.className = "form-status" + (type ? " is-" + type : "");
    }
    function showSuccess(text, animate) {
      form.hidden = true;
      success.hidden = false;
      successText.textContent = text;
      if (animate) {
        success.focus({ preventScroll: true });
        success.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    function registeredText(name, n) {
      return "Registramos a " + name + " con " + n + " " + plural(n, "persona", "personas") +
        ". Nos hace muy felices que nos acompañen.";
    }

    // Si este dispositivo ya confirmó antes, se muestra directamente el mensaje
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(GENERAL_KEY) || "null"); } catch (e) {}
    if (saved && saved.familia) {
      showSuccess("Ya registramos a " + saved.familia + " con " + saved.asistentes + " " +
        plural(saved.asistentes, "persona", "personas") + ". ¡Gracias!", false);
    } else {
      form.hidden = false;
    }

    another.addEventListener("click", function () {
      try { localStorage.removeItem(GENERAL_KEY); } catch (e) {}
      form.reset();
      clampGuests();
      setStatus("");
      success.hidden = true;
      form.hidden = false;
      nameInput.focus();
    });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      setStatus("");
      var name = validate();
      if (!name) return;
      var n = clampGuests();

      // Bot detectado por el campo trampa: fingimos éxito sin enviar.
      if (honeypot.value) { showSuccess(registeredText(name, n), true); return; }

      var payload = {
        id: makeId(),
        tipo: "general",
        familia: name,
        asistentes: n,
        mensaje: message.value.trim().slice(0, 500),
        userAgent: navigator.userAgent.slice(0, 150)
      };

      setLoading(true);
      var send = CFG.SCRIPT_URL
        ? sendRSVP(payload)
        : new Promise(function (r) { setTimeout(function () { r({ ok: true }); }, 700); }); // modo demo

      send.then(function () {
        setLoading(false);
        try { localStorage.setItem(GENERAL_KEY, JSON.stringify({ familia: name, asistentes: n })); } catch (e) {}
        showSuccess(registeredText(name, n), true);
        confetti();
      }).catch(function (err) {
        console.error("[RSVP general]", err);
        setLoading(false);
        setStatus(err && err.userMessage
          ? err.userMessage
          : "No pudimos registrar tu confirmación. Revisa tu conexión e inténtalo de nuevo, o escríbenos por WhatsApp.", "error");
      });
    });
  }

  /* Envía los datos al Web App de Google Apps Script.
     Se usa application/x-www-form-urlencoded (petición "simple") para evitar
     el preflight CORS, que Apps Script no soporta. */
  function sendRSVP(payload) {
    var body = new URLSearchParams();
    Object.keys(payload).forEach(function (k) { body.append(k, payload[k]); });

    return fetch(CFG.SCRIPT_URL, { method: "POST", body: body, redirect: "follow" })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data || data.ok !== true) {
          var e = new Error((data && data.error) || "Respuesta inválida");
          e.userMessage = data && data.error;   // mensaje del servidor, listo para mostrar
          throw e;
        }
        return data;
      })
      .catch(function (err) {
        // Si la respuesta no se pudo leer (p. ej. bloqueo CORS de algún navegador),
        // se reintenta en modo "no-cors". El servidor descarta duplicados por "id".
        if (err instanceof TypeError) {
          return fetch(CFG.SCRIPT_URL, { method: "POST", body: body, mode: "no-cors" });
        }
        throw err;
      });
  }

  function makeId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /* Pequeña lluvia de confeti dorado y plateado al confirmar */
  function confetti() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var colors = ["#D4B57A", "#EAD9B0", "#C5CAD3", "#F4F5F7", "#A8864A"];
    for (var i = 0; i < 46; i++) {
      var p = document.createElement("span");
      p.className = "confetti";
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = 2.2 + Math.random() * 2 + "s";
      p.style.animationDelay = Math.random() * 0.6 + "s";
      p.style.transform = "rotate(" + Math.random() * 360 + "deg)";
      document.body.appendChild(p);
      p.addEventListener("animationend", function () { this.remove(); });
    }
  }

  /* ------------------------------------------------------------------------
     Arranque
     ------------------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", function () {
    initReveal();
    initProgress();
    initCountdown();
    initCalendar();
    initWhatsApp();
    initRSVP();
  });
})();

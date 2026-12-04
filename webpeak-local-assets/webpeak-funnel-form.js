/* Turnstile gate: only the configured Formspark form is affected. */
(function () {
  'use strict';
  var endpoint = 'https://submit-form.com/dNgjFbelK';
  var sitekey = '0x4AAAAAAGfpDWQGTWt_XQeB';
  var states = new WeakMap();
  var loading;
  var lang = (document.documentElement.lang || 'de').slice(0, 2);
  var copy = {
    de: ['Sicherheitsprüfung läuft …', 'Die Sicherheitsprüfung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.'],
    fr: ['Vérification de sécurité en cours …', 'La vérification de sécurité a échoué. Veuillez réessayer.'],
    it: ['Verifica di sicurezza in corso …', 'Impossibile completare la verifica di sicurezza. Riprova.'],
    en: ['Security check in progress …', 'The security check could not be completed. Please try again.']
  }[lang] || ['Sicherheitsprüfung läuft …', 'Die Sicherheitsprüfung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.'];

  function eligible(form) {
    return form instanceof HTMLFormElement && form.action.replace(/\/$/, '') === endpoint;
  }
  function load() {
    if (window.turnstile && window.turnstile.render) return Promise.resolve(window.turnstile);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      var timer = setTimeout(function () { loading = null; script.remove(); reject(new Error('Turnstile load timeout')); }, 15000);
      script.onload = function () { clearTimeout(timer); if (window.turnstile) resolve(window.turnstile); else { loading = null; reject(new Error('Turnstile unavailable')); } };
      script.onerror = function () { clearTimeout(timer); loading = null; script.remove(); reject(new Error('Turnstile load failed')); };
      document.head.appendChild(script);
    });
    return loading;
  }
  function stateFor(form) {
    if (states.has(form)) return states.get(form);
    // A modal can clone a form that already contains a widget; never clone its token.
    form.querySelectorAll('[data-webpeak-turnstile], [name="cf-turnstile-response"]').forEach(function (node) { node.remove(); });
    var box = document.createElement('div');
    box.dataset.webpeakTurnstile = '';
    box.style.cssText = 'grid-column:1/-1;flex-basis:100%;width:100%;min-width:0';
    var widget = document.createElement('div');
    var status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.style.cssText = 'font:inherit;font-size:14px;margin:8px 0';
    status.hidden = true;
    var input = document.createElement('input');
    input.type = 'hidden'; input.name = 'cf-turnstile-response';
    box.append(widget, status, input);
    var button = form.querySelector('[type="submit"]');
    if (button) button.parentNode.insertBefore(box, button); else form.appendChild(box);
    var state = {form: form, widget: widget, status: status, input: input, token: '', pending: false, failed: false, id: null, rendering: false};
    states.set(form, state);
    form.addEventListener('reset', function () { state.token = ''; input.value = ''; });
    return state;
  }
  function fail(state) {
    state.token = ''; state.input.value = ''; state.pending = false; state.failed = true;
    state.status.textContent = copy[1]; state.status.hidden = false;
  }
  function start(state) {
    if (state.rendering) return;
    state.rendering = true;
    load().then(function (api) {
      if (state.id !== null) { state.failed = false; api.reset(state.id); return; }
      state.id = api.render(state.widget, {
        sitekey: sitekey, appearance: 'interaction-only', size: state.form.getBoundingClientRect().width < 310 ? 'compact' : 'flexible',
        'response-field': false,
        callback: function (token) {
          state.token = token; state.input.value = token; state.failed = false; state.status.hidden = true;
          if (state.pending) {
            state.pending = false;
            if (state.form.isConnected) state.form.requestSubmit(state.submitter && state.submitter.form === state.form ? state.submitter : undefined);
          }
        },
        'expired-callback': function () { state.token = ''; state.input.value = ''; },
        'error-callback': function () { fail(state); },
        'timeout-callback': function () { fail(state); }
      });
    }).catch(function () { fail(state); }).finally(function () { state.rendering = false; });
  }
  window.addEventListener('focusin', function (event) {
    var form = event.target.closest && event.target.closest('form');
    if (!eligible(form)) return;
    var state = stateFor(form);
    if (state.id === null && !state.rendering) start(state);
  }, true);
  window.addEventListener('submit', function (event) {
    var form = event.target;
    if (!eligible(form)) return;
    var state = stateFor(form);
    if (state.token) {
      state.token = '';
      // Existing handlers serialize the field before this next task. Tokens are single-use.
      setTimeout(function () { state.input.value = ''; }, 0);
      return;
    }
    event.preventDefault(); event.stopImmediatePropagation();
    if (!form.reportValidity() || state.pending) return;
    state.pending = true; state.submitter = event.submitter;
    state.status.textContent = copy[0]; state.status.hidden = false;
    start(state);
  }, true);
})();

(function () {
  var initializedForms = new WeakSet();
  var modal = null;
  var modalForm = null;
  var lastActiveElement = null;
  var attributionKeys = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "gclid",
    "gbraid",
    "wbraid"
  ];

  function getAttribution() {
    var params = new URLSearchParams(window.location.search);
    var attribution = {};

    attributionKeys.forEach(function (key) {
      var value = params.get(key);
      if (value) attribution[key] = value;
    });

    return attribution;
  }

  function applyAttribution(form) {
    var attribution = getAttribution();

    Object.keys(attribution).forEach(function (key) {
      var field = form.querySelector('input[name="' + key + '"]');
      if (field) field.value = attribution[key];
    });
  }

  function markPendingLead(form) {
    var leadId = "lead-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
    var payload = {
      id: leadId,
      source: "google_ads_lead_funnel",
      submittedAt: new Date().toISOString()
    };

    try {
      window.sessionStorage.setItem("webpeak_lead_submission_pending", JSON.stringify(payload));
    } catch (error) {}

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "webpeak_lead_form_submit",
      lead_id: leadId,
      form_name: form.getAttribute("aria-label") || "Kostenlosen Website-Entwurf anfragen",
      form_location: form.classList.contains("is-modal-form") ? "modal" : "page"
    });
  }

  function initLeadForm(form) {
    if (!form || initializedForms.has(form)) return;

    var submit = form.querySelector(".webpeak-lead-submit");
    if (!submit) return;

    var requiredFields = Array.prototype.slice.call(
      form.querySelectorAll("input[required], textarea[required], select[required]")
    );
    var hasTriedSubmit = false;

    initializedForms.add(form);
    form.setAttribute("novalidate", "novalidate");
    applyAttribution(form);

    function fieldIsValid(field) {
      if (field.type === "checkbox" || field.type === "radio") {
        return field.checked;
      }

      return field.value.trim() !== "" && field.checkValidity();
    }

    function setFieldError(field, showError) {
      var label = field.closest("label");
      field.classList.toggle("is-error", showError);
      if (label) {
        label.classList.toggle("is-error", showError);
      }
      field.setAttribute("aria-invalid", String(showError));
    }

    function updateFieldState(field) {
      if (!hasTriedSubmit) return;
      setFieldError(field, !fieldIsValid(field));
    }

    function validateForm() {
      var firstInvalidField = null;

      requiredFields.forEach(function (field) {
        var isValid = fieldIsValid(field);
        setFieldError(field, !isValid);
        if (!isValid && !firstInvalidField) {
          firstInvalidField = field;
        }
      });

      if (firstInvalidField) {
        firstInvalidField.focus({ preventScroll: true });
        firstInvalidField.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }

      return true;
    }

    requiredFields.forEach(function (field) {
      field.addEventListener("input", function () {
        updateFieldState(field);
      });
      field.addEventListener("change", function () {
        updateFieldState(field);
      });
      field.addEventListener("blur", function () {
        updateFieldState(field);
      });
    });

    form.addEventListener("submit", function (event) {
      hasTriedSubmit = true;

      if (!validateForm()) {
        event.preventDefault();
        return;
      }

      markPendingLead(form);
    });
  }

  function closeModal() {
    if (!modal || modal.hidden) return;

    modal.hidden = true;
    document.documentElement.classList.remove("webpeak-modal-open");

    if (lastActiveElement && typeof lastActiveElement.focus === "function") {
      lastActiveElement.focus({ preventScroll: true });
    }
  }

  function buildModal(sourceForm) {
    modal = document.createElement("div");
    modal.className = "webpeak-lead-modal";
    modal.hidden = true;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "webpeak-lead-modal-title");

    modal.innerHTML =
      '<div class="webpeak-lead-modal_backdrop" data-close-lead-modal></div>' +
      '<div class="webpeak-lead-modal_panel">' +
        '<button class="webpeak-lead-modal_close" type="button" aria-label="Popup schliessen" data-close-lead-modal>×</button>' +
        '<div class="webpeak-lead-modal_header">' +
          '<div class="tag">Kostenlos anfragen</div>' +
          '<h2 id="webpeak-lead-modal-title">Kostenlosen Website-Entwurf anfragen</h2>' +
          '<p>Füllen Sie kurz die Angaben aus. Wir melden uns persönlich bei Ihnen.</p>' +
        '</div>' +
        '<div class="webpeak-lead-modal_form"></div>' +
      '</div>';

    modalForm = sourceForm.cloneNode(true);
    modalForm.classList.add("is-modal-form");
    modalForm.querySelectorAll("input, textarea, select").forEach(function (field) {
      if (field.type !== "hidden" && !field.classList.contains("webpeak-lead-honey")) {
        field.value = "";
        field.classList.remove("is-error");
        field.setAttribute("aria-invalid", "false");
      }
      var label = field.closest("label");
      if (label) {
        label.classList.remove("is-error");
      }
    });

    modal.querySelector(".webpeak-lead-modal_form").appendChild(modalForm);
    document.body.appendChild(modal);
    initLeadForm(modalForm);

    modal.addEventListener("click", function (event) {
      if (event.target.closest("[data-close-lead-modal]")) {
        closeModal();
      }
    });
  }

  function openModal(sourceForm, trigger) {
    lastActiveElement = trigger || document.activeElement;

    if (!modal) {
      buildModal(sourceForm);
    }

    modal.hidden = false;
    document.documentElement.classList.add("webpeak-modal-open");

    var firstField = modal.querySelector("input:not([type='hidden']):not(.webpeak-lead-honey)");
    if (firstField) {
      setTimeout(function () {
        firstField.focus({ preventScroll: true });
      }, 50);
    }
  }

  function handleModalTrigger(event, sourceForm, trigger) {
    event.preventDefault();
    event.stopPropagation();
    openModal(sourceForm, trigger);
  }

  function initLeadModal() {
    var sourceForm = document.querySelector(".webpeak-lead-form");
    if (!sourceForm) return;

    window.WebpeakLeadModalOpen = function (event, trigger) {
      handleModalTrigger(event, sourceForm, trigger);
    };

    document.querySelectorAll("[data-open-lead-modal], .webpeak-footer-cta-button").forEach(function (trigger) {
      trigger.addEventListener("click", function (event) {
        handleModalTrigger(event, sourceForm, trigger);
      });
    });

    document.addEventListener("click", function (event) {
      var trigger = event.target && event.target.closest
        ? event.target.closest("[data-open-lead-modal], .webpeak-footer-cta-button")
        : null;
      if (trigger) {
        handleModalTrigger(event, sourceForm, trigger);
      }
    }, true);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeModal();
      }
    });
  }

  function init() {
    document.querySelectorAll(".webpeak-lead-form").forEach(initLeadForm);
    initLeadModal();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

(function () {
  function initVideoPlayButton() {
    var wrapper = document.querySelector(".webpeak-lead-video");
    if (!wrapper) return;

    var video = wrapper.querySelector("video");
    var button = wrapper.querySelector(".webpeak-lead-video-play");
    if (!video || !button) return;

    function syncButton() {
      button.classList.toggle("is-hidden", !video.paused && !video.ended);
    }

    button.addEventListener("click", function () {
      video.play().catch(function () {
        syncButton();
      });
    });

    video.addEventListener("play", syncButton);
    video.addEventListener("playing", syncButton);
    video.addEventListener("pause", syncButton);
    video.addEventListener("ended", syncButton);
    syncButton();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initVideoPlayButton);
  } else {
    initVideoPlayButton();
  }
})();

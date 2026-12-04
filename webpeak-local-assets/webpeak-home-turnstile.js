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

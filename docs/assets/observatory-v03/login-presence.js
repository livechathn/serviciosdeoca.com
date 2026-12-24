/* Observador visual del formulario de /login/ para la presencia flotante.
   Solo escucha eventos DOM y emite presence-state; cero lógica de acceso. */
(() => {
  'use strict';

  const host = document.querySelector('.login-presence');
  const canvas = host && host.querySelector('.presence-canvas');
  const form = document.getElementById('login-form');
  if (!host || !canvas || !form) return;

  if (canvas.getContext && canvas.getContext('2d')) {
    host.dataset.canvasReady = 'true';
  }

  const otpFields = document.getElementById('otp-fields');
  const submit = document.getElementById('submit');
  const status = document.getElementById('status');
  const inputs = [
    document.getElementById('username'),
    document.getElementById('password'),
    document.getElementById('otp'),
  ].filter(Boolean);

  let current = 'waiting';
  let idleTimer = 0;

  const emit = (next) => {
    if (next === current) return;
    current = next;
    host.dataset.presenceState = next;
    document.dispatchEvent(new CustomEvent('presence-state', { detail: next }));
  };

  const baseState = () => {
    const inOtp = Boolean(otpFields && !otpFields.hidden);
    const busy = Boolean(submit && submit.disabled);
    const msg = (status && status.textContent || '').toLowerCase();
    if (inOtp && busy && /verificando/.test(msg)) return 'answer';
    if (inOtp || busy) return 'sent';
    return 'waiting';
  };

  const syncFromDom = () => {
    clearTimeout(idleTimer);
    emit(baseState());
  };

  const onType = () => {
    clearTimeout(idleTimer);
    if (submit && submit.disabled) return;
    emit('typing');
    idleTimer = window.setTimeout(() => {
      emit(baseState());
    }, 1600);
  };

  inputs.forEach((el) => {
    el.addEventListener('input', onType);
    el.addEventListener('focus', () => {
      if (submit && submit.disabled) return;
      emit('typing');
    });
    el.addEventListener('blur', () => {
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => emit(baseState()), 250);
    });
  });

  const observer = new MutationObserver(syncFromDom);
  const conectarObserver = () => {
    observer.disconnect();
    if (otpFields) observer.observe(otpFields, { attributes: true, attributeFilter: ['hidden'] });
    if (submit) observer.observe(submit, { attributes: true, attributeFilter: ['disabled'] });
    if (status) observer.observe(status, { childList: true, characterData: true, subtree: true });
  };
  conectarObserver();

  const onPageHide = (event) => {
    clearTimeout(idleTimer);
    observer.disconnect();
    if (!event || !event.persisted) {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    }
  };

  const onPageShow = (event) => {
    if (event && event.persisted) {
      conectarObserver();
      syncFromDom();
    }
  };

  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);

  host.dataset.presenceState = 'waiting';
})();

'use strict';
// Forms stay disabled in HTML until their asynchronous handler is installed.
document.addEventListener('submit', event => {
  const form = event.target;
  if (!form.matches('form[data-async]')) return;
  event.preventDefault();
  if (form.dataset.ready !== 'true') {
    event.stopImmediatePropagation();
    const status = document.querySelector('#app-status');
    if (status) status.textContent = 'This form is still loading. Please reload if it does not become available.';
  }
}, true);
window.readyForm = form => {
  form.dataset.ready = 'true';
  form.querySelector('fieldset[data-form-fields]').disabled = false;
};

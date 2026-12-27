'use strict';
(async () => {
  const A = await window.AtelierReady, $ = s => document.querySelector(s);
  let session = await A.request('/api/customer/me');
  const status = $('#account-status');
  async function call(route, body, method = 'POST') {
    return A.request('/api/customer' + route, { method, headers: session.csrf ? { 'X-CSRF-Token': session.csrf } : {}, ...(body ? { body: JSON.stringify(body) } : {}) });
  }
  function recovery(code) {
    $('#recovery-code').textContent = code; $('#recovery-notice').hidden = false;
    $('#recovery-saved').checked = false; $('#continue-checkout').hidden = true;
    $('#recovery-notice').focus();
  }
  function continueLink() {
    $('#continue-checkout').hidden = !(session.customer && new URLSearchParams(location.search).get('next') === 'checkout' && ($('#recovery-notice').hidden || $('#recovery-saved').checked));
  }
  async function render() {
    $('#account-guest').hidden = !!session.customer; $('#account-member').hidden = !session.customer;
    if (!session.customer) { $('#order-history').replaceChildren(); $('#profile-form').reset(); $('#recovery-code').textContent = ''; $('#recovery-notice').hidden = true; continueLink(); return; }
    $('#welcome-name').textContent = 'Hello, ' + session.customer.name;
    $('#account-email').textContent = session.customer.email;
    const form = $('#profile-form');
    for (const name of ['name', 'phone', 'address']) form.elements[name].value = session.customer[name] || '';
    continueLink();
    const node = $('#order-history'); node.textContent = 'Loading your requests…';
    const { orders } = await call('/orders', null, 'GET'); node.replaceChildren();
    if (!orders.length) node.textContent = 'No requests yet. Requests submitted while signed in will appear here.';
    for (const order of orders) {
      const article = document.createElement('article'); article.className = 'record';
      const heading = document.createElement('h3'); heading.textContent = order.id;
      const date = document.createElement('p'); date.textContent = new Date(order.createdAt).toLocaleString();
      const lines = document.createElement('p'); lines.textContent = order.items.map(i => `${i.name} × ${i.quantity} — ${A.money(i.subtotal)}`).join('\n');
      const total = document.createElement('p'); total.textContent = `Subtotal: ${A.money(order.subtotal)} · Requested · Payment not collected`;
      article.append(heading, date, lines, total); node.append(article);
    }
  }
  function bind(id, action) {
    const form = $(id);
    form.addEventListener('submit', async event => {
      event.preventDefault(); const button = form.querySelector('button[type="submit"]'); if (button.disabled) return;
      const data = Object.fromEntries(new FormData(form));
      if (data.confirm !== undefined && data.confirm !== data.password) { status.textContent = 'The passwords do not match.'; return; }
      button.disabled = true; status.textContent = 'Please wait…';
      try { await action(data); } catch (error) { status.textContent = error.message; }
      finally { button.disabled = false; }
    });
    window.readyForm(form);
  }
  for (const mode of ['login', 'register', 'recover']) bind('#customer-' + mode, async data => {
    session = await call('/' + mode, data);
    $('#customer-' + mode).reset();
    await render();
    status.textContent = mode === 'login' ? 'You are signed in.' : 'Your account is ready. Save your private recovery code below.';
    if (session.recoveryCode) recovery(session.recoveryCode);
  });
  bind('#profile-form', async data => { const result = await call('/profile', data, 'PUT'); session.customer = result.customer; $('#welcome-name').textContent = 'Hello, ' + result.customer.name; status.textContent = 'Delivery details saved.'; });
  bind('#password-form', async data => { session = await call('/password', data); $('#password-form').reset(); recovery(session.recoveryCode); status.textContent = 'Password changed. Other sessions were signed out. Save your new recovery code.'; });
  $('#customer-logout').addEventListener('click', async () => {
    try { await call('/logout', {}); session = { customer: null, csrf: null }; await render(); status.textContent = 'You are signed out.'; }
    catch (error) { status.textContent = error.message; }
  });
  $('#recovery-saved').addEventListener('change', continueLink);
  $('#refresh-orders').addEventListener('click', async () => { try { await render(); } catch (error) { status.textContent = error.message; } });
  await render();
})().catch(error => { document.querySelector('#account-status').textContent = error.message; });

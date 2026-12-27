'use strict';
(async () => {
  const A = await window.AtelierReady, $ = s => document.querySelector(s);
  const form = $('#checkout-form'), button = form.querySelector('button[type="submit"]'), status = $('#order-status');
  let selection = [], busy = false, completed = false, account;
  const snapshot = () => A.readBag().map(item => ({ ...item, expectedUnitPrice: A.products.find(p => p.id === item.id).price }));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function render(message) {
    if (completed) return;
    selection = snapshot();
    const summary = $('#order-summary'); summary.replaceChildren();
    let total = 0;
    for (const item of selection) {
      const product = A.products.find(p => p.id === item.id), line = document.createElement('p');
      total += item.expectedUnitPrice * item.quantity;
      line.textContent = `${product.name} × ${item.quantity} — ${A.money(item.expectedUnitPrice * item.quantity)}`;
      summary.append(line);
    }
    const totalLine = document.createElement('p'); totalLine.className = 'detail-price';
    totalLine.textContent = 'Items subtotal: ' + A.money(total); summary.append(totalLine);
    A.setWhatsApp($('#whatsapp-order'), A.orderMessage(selection));
    button.disabled = busy || !selection.length;
    status.textContent = selection.length ? (message || '') : 'Your bag is empty. Add a saree before requesting an order.';
  }
  function identityUI() {
    const note = $('#checkout-account');
    note.replaceChildren();
    if (account.customer) {
      note.textContent = `Signed in as ${account.customer.email}. This request will appear in My Account.`;
      for (const key of ['name', 'email', 'phone', 'address']) if (!form.elements[key].value) form.elements[key].value = account.customer[key] || '';
      form.elements.email.value = account.customer.email;
      form.elements.email.readOnly = true;
    } else {
      form.elements.email.readOnly = false;
      const link = document.createElement('a'); link.href = 'account.html?next=checkout'; link.textContent = 'Sign in or create an account';
      note.append(link, ' to save delivery details and view your requests. You can also continue as a guest.');
    }
  }
  account = await A.request('/api/customer/me');
  if (A.preview) $('#checkout-account').textContent = A.hasWhatsApp ? 'Trial preview: this form is switched off. Please use the WhatsApp button to order.' : 'Trial preview: order requests are switched off, so please do not enter your details.';
  else identityUI();
  window.addEventListener('storage', event => {
    if ((event.key === 'saree-cart' || event.key === null) && !busy && !completed) render('Your bag changed in another tab. Please review your selection.');
  });
  window.addEventListener('pageshow', () => { if (!busy && !completed && !same(selection, snapshot())) render('Your bag has changed. Please review your selection.'); });
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (busy || completed) return;
    busy = true; button.disabled = true; status.textContent = 'Checking your selection…';
    try {
      await A.refreshProducts();
      if (!same(selection, snapshot())) { render('Your bag, a price, or availability changed. Review the updated selection and submit again.'); return; }
      if (!selection.length) { render(); return; }
      const latest = await A.request('/api/customer/me');
      if (latest.customer?.id !== account.customer?.id) {
        account = latest; identityUI(); status.textContent = 'Your sign-in status changed. Review your contact details and submit again.'; return;
      }
      account = latest;
      const submitted = selection.map(item => ({ ...item }));
      const data = await A.request('/api/order-requests', {
        method: 'POST', headers: account.csrf ? { 'X-CSRF-Token': account.csrf } : {},
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), items: submitted })
      });
      completed = true; $('#whatsapp-order').hidden = true;
      status.textContent = `Reference ${data.id}. ${data.message}`;
      // Preserve edits made in another tab while this request was in flight.
      if (same(submitted, snapshot())) { try { A.writeBag([]); } catch {} }
      form.reset(); form.querySelector('fieldset').disabled = true;
    } catch (error) {
      if (error.status === 409) { await A.refreshProducts(); render(error.message); }
      else status.textContent = error.message;
    } finally { busy = false; button.disabled = completed || !selection.length; }
  });
  render(); if (!A.preview) window.readyForm(form);
})().catch(error => { document.querySelector('#order-status').textContent = error.message; });

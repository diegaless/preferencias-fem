(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('sheet');
  const input = byId('student');
  const surname = byId('surname');
  const reviewed = byId('reviewed');
  const cycles = byId('cycles');
  const status = byId('rank-status');
  const live = byId('live');
  const undo = byId('undo');
  const reset = byId('restart');
  const list = byId('list');
  const result = byId('result');
  const fatal = byId('fatal');
  const rankSection = form.querySelector('.ranking');
  const download = byId('download');
  const submit = form.querySelector('[type=submit]');
  const mobile = matchMedia('(max-width: 58rem)');
  // Keep the keyboard sequence aligned with the visual order on narrow screens.
  function adaptLayout() {
    if (mobile.matches) download.before(rankSection);
    else form.append(rankSection);
  }
  adaptLayout();
  mobile.addEventListener('change', adaptLayout);

  const companies = typeof empresasFEM === 'undefined' ? [] : empresasFEM;
  if (!cycles || !surname || !companies.length || companies.some(x => typeof x !== 'string' || !x.trim()) ||
      new Set(companies.map(x => x.trim().toLocaleLowerCase('es'))).size !== companies.length ||
      typeof createFEMpdf !== 'function') {
    fatal.hidden = false;
    fatal.textContent = 'No se ha podido cargar el formulario completo. Recarga la página y, si el problema continúa, avisa a tu tutor.';
    return;
  }
  const total = companies.length;
  const initial = [...companies];
  const rows = new Map();
  const snapshots = [];
  let order = [...initial];
  byId('subtitle').textContent = 'Ordena las ' + total + ' empresas. Pon en el puesto 1 la que más te interesa.';
  byId('review-label').textContent = 'He revisado el orden de las ' + total + ' empresas.';
  form.hidden = false;
  reviewed.checked = false;
  for (const choice of cycles.querySelectorAll('input')) choice.checked = false;

  function error(control, id, message = '') {
    const node = byId(id);
    node.hidden = !message;
    node.textContent = message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }
  function showResult(message = '', failed = false) {
    result.hidden = !message;
    result.textContent = message;
    result.classList.toggle('error', failed);
  }
  for (const field of [input, surname]) field.addEventListener('input', () => {
    error(input, 'name-error');
    error(surname, 'surname-error');
    showResult();
  });
  cycles.addEventListener('change', () => {
    error(cycles, 'cycle-error');
    showResult();
  });
  reviewed.addEventListener('change', () => {
    error(reviewed, 'review-error');
    showResult();
  });

  // Stable row nodes keep their controls, accessible labels and listeners on every move.
  for (const name of order) {
    const row = byId('row').content.firstElementChild.cloneNode(true);
    row.querySelector('.company').textContent = name;
    const select = row.querySelector('select');
    select.setAttribute('aria-label', 'Puesto de ' + name);
    select.title = 'Cambiar de puesto';
    for (let n = 1; n <= total; n++) select.add(new Option(String(n), String(n)));
    select.addEventListener('change', () => move(name, Number(select.value) - 1, select));
    const [up, down] = row.querySelectorAll('button');
    for (const control of [up, down]) {
      const delta = Number(control.dataset.move);
      control.title = (delta < 0 ? 'Subir' : 'Bajar') + ' un puesto';
      control.setAttribute('aria-label', (delta < 0 ? 'Subir ' : 'Bajar ') + name);
      control.addEventListener('click', () => move(name, order.indexOf(name) + delta, control));
    }
    rows.set(name, { row, up, down, select });
    list.append(row);
  }

  function refresh(highlight) {
    order.forEach((name, i) => {
      const { row, select, up, down } = rows.get(name);
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] || null);
      select.value = String(i + 1);
      up.setAttribute('aria-disabled', String(i === 0));
      down.setAttribute('aria-disabled', String(i === total - 1));
      row.classList.toggle('last', name === highlight);
    });
    const isInitialOrder = order.every((name, i) => initial[i] === name);
    status.textContent = isInitialOrder
      ? 'Orden inicial del centro'
      : 'Primera opción: ' + order[0];
    undo.disabled = !snapshots.length;
    reset.disabled = isInitialOrder;
    reviewed.checked = false;
    error(reviewed, 'review-error');
    showResult();
  }
  function remember() {
    snapshots.push([...order]);
    if (snapshots.length > 100) snapshots.shift();
  }
  function move(name, target, control) {
    const from = order.indexOf(name);
    if (!Number.isInteger(target) || target < 0 || target >= total || from === target) return;
    remember();
    order.splice(from, 1);
    order.splice(target, 0, name);
    const needsReview = reviewed.checked;
    refresh(name);
    // Retain focus after a keyboard reorder and keep large jumps easy to follow.
    control.focus({ preventScroll: true });
    rows.get(name).row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    live.textContent = name + ', puesto ' + (target + 1) + ' de ' + total + '.' +
      (needsReview ? ' Revisa el nuevo orden antes de descargar el PDF.' : '');
  }

  undo.addEventListener('click', () => {
    if (!snapshots.length) return;
    order = snapshots.pop();
    refresh();
    live.textContent = 'Último cambio deshecho. Primera opción: ' + order[0] + '.';
    if (undo.disabled) rows.get(order[0]).select.focus();
  });
  reset.addEventListener('click', () => {
    remember();
    order = [...initial];
    refresh();
    live.textContent = 'Orden inicial restablecido. Puedes deshacer este cambio.';
    undo.focus();
  });
  refresh();

  // School-account proof is established by the restricted Apps Script popup, not by the public page.
  const deliveryEndpoint = 'https://script.google.com/a/macros/colegiomiralmonte.es/s/AKfycbzEXeG84xQHgs87LvHI7g1LVOZydxBS53xV2J0_8iuTsEu6YJ0H4YHbV04BfQ08H-Dk/exec';
  const deliveryProtocol = 'miralmonte-fem-v1';
  const manualForm = 'https://docs.google.com/forms/d/e/1FAIpQLSc5S5G_TIuLWZVayJejOwrBmzfn2OpsXIOfe5QPwejl9sLJ_Q/viewform';
  let deliveryDraft = null;
  let deliveryBusy = false;

  function setDeliveryBusy(busy) {
    deliveryBusy = busy;
    submit.disabled = input.disabled = surname.disabled = reviewed.disabled = cycles.disabled = busy;
    rankSection.inert = busy;
  }

  function unconfirmed(reason) {
    showResult(reason + ' Reintenta con el botón de arriba o ', true);
    const manual = document.createElement('a');
    manual.href = manualForm;
    manual.target = '_blank';
    manual.rel = 'noopener noreferrer';
    manual.textContent = 'entrega la copia descargada en el formulario';
    result.append(manual, '.');
  }

  // Both actions use this one validated snapshot. Reuse its ID and PDF on retry.
  function prepareDelivery(name, cycle) {
    const key = JSON.stringify([name, cycle, order]);
    if (deliveryDraft?.key === key) return deliveryDraft;
    const nonce = crypto.randomUUID();
    const bytes = createFEMpdf(name, [...order]);
    let raw = '';
    for (const byte of bytes) raw += String.fromCharCode(byte);
    const pdf = btoa(raw);
    deliveryDraft = {key, name, cycle, nonce, pdf, bytes, saved:false};
    return deliveryDraft;
  }

  function downloadPDF({name, bytes}) {
    const url = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
    const link = document.createElement('a');
    const fileName = name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0,80);
    link.href = url;
    link.download = 'Preferencias-FEM-' + fileName + '.pdf';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function cleanNamePart(value) {
    return value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\u115f\u1160\u3164\uffa0]/g, '').trim().replace(/\s+/gu, ' ');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (deliveryBusy) return;
    const givenName = cleanNamePart(input.value);
    const familyName = cleanNamePart(surname.value);
    const name = givenName + ' ' + familyName;
    const cycle = cycles.querySelector('input[name="cycle"]:checked')?.value;
    const validName = /\p{L}/u.test(givenName);
    const validSurname = /\p{L}/u.test(familyName);
    const validLength = name.length <= 120;
    const validCycle = cycle === 'DAM' || cycle === 'DAW';
    error(input, 'name-error', validName ? '' : 'Escribe tu nombre.');
    error(surname, 'surname-error', !validSurname ? 'Escribe al menos un apellido.'
      : validName && !validLength ? 'Nombre y apellidos pueden tener hasta 120 caracteres en total.' : '');
    error(cycles, 'cycle-error', validCycle ? '' : 'Elige DAM o DAW para entregar tu PDF.');
    error(reviewed, 'review-error', reviewed.checked ? '' : 'Revisa la lista y marca la casilla para confirmar el orden.');
    showResult();
    if (!validName || !validSurname || !validLength || !validCycle || !reviewed.checked) {
      const firstError = !validName ? input : !validSurname || !validLength ? surname : !validCycle ? cycles.querySelector('input') : reviewed;
      firstError.focus();
      firstError.scrollIntoView({block:'center'});
      return;
    }
    if (order.length !== total || new Set(order).size !== total || order.some(n => !rows.has(n))) {
      showResult('El orden está incompleto. Vuelve al orden inicial y revisa las empresas.', true);
      return;
    }

    input.value = givenName;
    surname.value = familyName;
    setDeliveryBusy(true);
    let d;
    try {
      d = prepareDelivery(name, cycle);
    } catch {
      setDeliveryBusy(false);
      showResult('No se pudo crear el PDF. Prueba en otro navegador o avisa a tu tutor.', true);
      return;
    }
    const confirmation = 'PDF recibido correctamente en ' + cycle + '. Ya está entregado.';
    if (d.saved) {
      setDeliveryBusy(false);
      showResult(confirmation);
      return;
    }

    // Stay in the original page; only Google account verification needs a popup.
    let popup;
    try {
      popup = window.open(deliveryEndpoint + '?bridge=' + encodeURIComponent(d.nonce),
        '_blank', 'popup,width=560,height=500');
    } catch { /* A blocked popup must not count as delivery. */ }
    // Open Google first while user activation is available, then save the same bytes locally.
    if (d.bytes) {
      try {
        downloadPDF(d);
        d.bytes = null;
      } catch {
        try { popup?.close(); } catch {}
        setDeliveryBusy(false);
        showResult('No se pudo descargar el PDF. Vuelve a intentarlo.', true);
        return;
      }
    }
    if (!popup) {
      setDeliveryBusy(false);
      unconfirmed('No se ha entregado el PDF. Permite las ventanas emergentes de Google.');
      return;
    }
    showResult('Verificando tu cuenta del colegio y entregando el PDF en ' + cycle + '…');
    let receiver = null;
    let receiverOrigin = null;
    const finish = (ok, message) => {
      clearTimeout(timer);
      clearInterval(closed);
      window.removeEventListener('message', receive);
      try { popup.close(); } catch {}
      setDeliveryBusy(false);
      if (ok) {
        d.saved = true;
        showResult(confirmation);
      } else {
        unconfirmed(message);
      }
    };
    const receive = event => {
      const m = event.data;
      if (!m || m.mode !== deliveryProtocol || m.nonce !== d.nonce ||
          !/^https:\/\/[a-z\d-]+-script\.googleusercontent\.com$/.test(event.origin)) return;
      try { if (event.source.top !== popup) return; } catch { return; }
      if (m.type === 'ready' && !receiver) {
        receiver = event.source;
        receiverOrigin = event.origin;
        receiver.postMessage({mode:deliveryProtocol, nonce:d.nonce, type:'save',
          cycle:d.cycle, name:d.name, pdf:d.pdf}, receiverOrigin);
        return;
      }
      if (event.source !== receiver || event.origin !== receiverOrigin) return;
      if (m.type === 'saved') finish(true);
      if (m.type === 'failed') finish(false, 'No se pudo confirmar la entrega en ' + cycle + '.');
    };
    window.addEventListener('message', receive);
    const timer = setTimeout(() => finish(false, 'Entrega sin confirmar. Revisa tu cuenta del colegio.'), 120000);
    const closed = setInterval(() => {
      if (popup.closed) finish(false, 'Se cerró la ventana de Google sin confirmar la entrega.');
    }, 1000);
  });
})();

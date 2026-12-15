(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('sheet');
  const input = byId('student');
  const reviewed = byId('reviewed');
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
  if (!companies.length || companies.some(x => typeof x !== 'string' || !x.trim()) ||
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
  input.addEventListener('input', () => {
    error(input, 'name-error');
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

  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = input.value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/\s+/gu, ' ');
    const validName = /\p{L}/u.test(name);
    error(input, 'name-error', validName ? '' : 'Escribe tu nombre y apellidos para incluirlos en el PDF.');
    error(reviewed, 'review-error', reviewed.checked ? '' : 'Revisa la lista y marca la casilla para confirmar el orden.');
    showResult();
    if (!validName || !reviewed.checked) {
      (!validName ? input : reviewed).focus();
      return;
    }
    if (order.length !== total || new Set(order).size !== total || order.some(n => !rows.has(n))) {
      showResult('El orden está incompleto. Vuelve al orden inicial y revisa las empresas.', true);
      return;
    }
    input.value = name;
    submit.disabled = true;
    try {
      const data = createFEMpdf(name, [...order]);
      const url = URL.createObjectURL(new Blob([data], { type:'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      const fileName = name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80);
      link.download = 'Preferencias-FEM-' + fileName + '.pdf';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      showResult('PDF generado con las ' + total + ' empresas. Si se abre en otra pestaña, guárdalo desde allí. Entra con tu cuenta del colegio, elige DAM o DAW y adjunta el PDF.');
      const delivery = document.createElement('a');
      delivery.href = 'https://docs.google.com/forms/d/e/1FAIpQLSc5S5G_TIuLWZVayJejOwrBmzfn2OpsXIOfe5QPwejl9sLJ_Q/viewform';
      delivery.target = '_blank';
      delivery.rel = 'noopener noreferrer';
      delivery.textContent = 'Entregar PDF (DAM o DAW)';
      result.append(' ', delivery);
    } catch (e) {
      showResult('No se pudo crear el PDF. Prueba en otro navegador o avisa a tu tutor.', true);
    } finally {
      submit.disabled = false;
    }
  });
})();

// Small, self-contained PDF 1.4 writer. All layout coordinates are in A4 points.
// Text is selectable, with a browser-rendered fallback for names outside WinAnsi.
function createFEMpdf(student, companies) {
  'use strict';
  const ink = '0.078 0.18 0.29', green = '0 0.415 0.365', grey = '0.29 0.37 0.46';
  const objects = [null, '', ''];
  const add = data => objects.push(data) - 1;
  const stream = (options, data) => '<< ' + options + ' /Length ' + data.length + ' >>\nstream\n' + data + '\nendstream';
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pageRefs = [];
  const perPage = 20;
  const numberOfPages = Math.ceil(companies.length / perPage);
  const extended = '€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ';
  const toHex = n => n.toString(16).padStart(2, '0');
  function win(value) {
    let output = '';
    for (const char of value) {
      const n = char.codePointAt(0);
      if ((n >= 32 && n <= 126) || (n >= 160 && n <= 255)) output += toHex(n);
      else if (extended.includes(char) && n > 0) output += toHex(128 + extended.indexOf(char));
      else return null;
    }
    return output;
  }
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const ctx = canvas && canvas.getContext('2d');
  function width(text, size, weight) {
    if (!ctx) return text.length * size * 0.67;
    ctx.font = (weight ? 'bold ' : '') + size + 'px Arial, sans-serif';
    return ctx.measureText(text).width;
  }
  const names = [''];
  if (width(student, 14, true) < 497) names[0] = student;
  else {
    for (const char of student) {
      if (width(names.at(-1) + char, 14, true) > 492) names.push('');
      names[names.length - 1] += char;
    }
  }

  for (let page = 0; page < numberOfPages; page++) {
    let draw = '', images = '';
    function text(value, x, y, size, weight = false, color = ink, maximum = 510) {
      const string = String(value);
      const encoded = win(string);
      const scale = Math.min(1, maximum / Math.max(1, width(string, size, weight) * 1.04));
      if (encoded !== null) {
        draw += color + ' rg BT /' + (weight ? 'B' : 'R') + ' ' + size + ' Tf ' +
          (scale * 100).toFixed(2) + ' Tz ' + x + ' ' + y + ' Td <' + encoded + '> Tj ET\n';
        return;
      }
      // Use the device's own fonts for other scripts. ActualText preserves Unicode on copy.
      const w = Math.ceil(width(string, size, weight) * scale + 3);
      const h = Math.ceil(size * 1.55);
      canvas.width = w * 4;
      canvas.height = h * 4;
      ctx.scale(4,4);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,w,h);
      ctx.fillStyle = '#142e4b';
      ctx.font = (weight ? 'bold ' : '') + size + 'px Arial, sans-serif';
      ctx.fillText(string,1,size * 1.13,w - 2);
      const image = atob(canvas.toDataURL('image/jpeg', 0.98).split(',')[1]);
      const id = add(stream('/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 ' +
        '/Filter /DCTDecode /Width ' + canvas.width + ' /Height ' + canvas.height, image));
      images += '/I' + id + ' ' + id + ' 0 R ';
      const raw = string.split('').map(c => c.charCodeAt(0).toString(16).padStart(4,'0')).join('');
      draw += '/Span << /ActualText <FEFF' + raw + '> >> BDC q ' + w + ' 0 0 ' + h + ' ' +
        x + ' ' + (y - Math.round(size * .42)) + ' cm /I' + id + ' Do Q EMC\n';
    }
    function box(x, y, w, h, color) {
      draw += color + ' rg ' + x + ' ' + y + ' ' + w + ' ' + h + ' re f\n';
    }

    draw += green + ' rg 42 790 m 51 809 l 60 790 l f\n';
    draw += ink + ' rg 52 790 m 61 809 l 70 790 l f\n';
    text('Colegio Miralmonte', 80, 793, 13, true);
    text('FEM   /   CURSO 2026/27', 428, 794, 10, true, green);
    box(42, 775, 511, 1, '0.83 0.88 0.92');
    text('Preferencias de empresa', 42, 738, 25, true);
    text('NOMBRE Y APELLIDOS', 42, 710, 9.5, true, green);
    names.forEach((v, i) => text(v.trim(), 42, 690 - i * 16, 14, true, ink, 502));
    const top = 660 - 16 * (names.length - 1);
    const step = Math.min(29, (top - 99) / perPage);
    box(42, top - 8, 511, 27, green);
    text('PUESTO', 54, top + 1, 9.5, true, '1 1 1');
    text('EMPRESA O ENTIDAD', 124, top + 1, 9.5, true, '1 1 1');
    const start = page * perPage;
    const items = companies.slice(start, start + perPage);
    items.forEach((company, i) => {
      const bottom = top - 8 - step * (i + 1);
      if (i % 2 === 0) box(42, bottom, 511, step, '0.95 0.97 0.98');
      const line = bottom + step / 2 - 4;
      text(start + i + 1, 63, line, 11.5, true, green);
      text(company, 124, line, 11.5, false, ink, 414);
    });
    box(42, 74, 511, 1, '0.83 0.88 0.92');
    text('El orden de preferencia no reserva ni garantiza una plaza.', 42, 53, 10, false, grey);
    text('Página ' + (page + 1) + ' de ' + numberOfPages, 477, 53, 10, false, grey);
    const content = add(stream('', draw));
    const id = add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << ' +
      '/Font << /R ' + font + ' 0 R /B ' + bold + ' 0 R >> /XObject << ' + images +
      '>> >> /Contents ' + content + ' 0 R >>');
    pageRefs.push(id + ' 0 R');
  }
  objects[1] = '<< /Type /Catalog /Pages 2 0 R /Lang (es-ES) >>';
  objects[2] = '<< /Type /Pages /Count ' + pageRefs.length + ' /Kids [' + pageRefs.join(' ') + '] >>';
  let output = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  for (let i=1; i < objects.length; i++) {
    offsets.push(String(output.length).padStart(10,'0') + ' 00000 n \n');
    output += i + ' 0 obj\n' + objects[i] + '\nendobj\n';
  }
  const start = output.length;
  output += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n' + offsets.join('') +
    'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n';
  return Uint8Array.from(output, c => c.charCodeAt(0));
}

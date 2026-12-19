// PDFs made for the tests: one page of text cells, each at its place, as a spreadsheet printed to PDF lays them out.
// No file of an auction house is used.

/** A one-page PDF with each cell's text at (x, y), in points from the bottom left, in Helvetica 9. */
export function pdfOf(cells: { x: number; y: number; text: string }[]): Uint8Array {
  const esc = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = cells.map((c) => `BT /F1 9 Tf 1 0 0 1 ${c.x} ${c.y} Tm (${esc(c.text)}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}

/** A run list as Marhaba prints them: a title, a header, then a row a car, its VIN's end among the cells. */
export function runListPdf(title: string, rows: [run: number, year: number, make: string, model: string, colour: string, vinEnd: string, start: string][]): Uint8Array {
  const cells = [
    { x: 196, y: 800, text: title },
    { x: 244, y: 786, text: 'Al Sajaa ,Sharjah,UAE' },
    ...['LOT', 'YEAR', 'MAKE', 'MODEL', 'COLOUR', 'VIN', 'STARTING BID'].map((text, i) => ({ x: [56, 83, 136, 254, 376, 450, 481][i] ?? 0, y: 760, text })),
  ];
  rows.forEach((r, i) => {
    const y = 745 - i * 14;
    r.forEach((text, k) => cells.push({ x: [63, 86, 136, 256, 384, 443, 494][k] ?? 0, y, text: String(text) }));
  });
  return pdfOf(cells);
}

/** A run list in Marhaba's other order: the make and model, the VIN's end, then the year and the colour. */
export function runListPdfMakeFirst(title: string, rows: [run: number, make: string, model: string, vinEnd: string, year: number, colour: string, start: string][]): Uint8Array {
  const cells = [
    { x: 150, y: 800, text: title },
    { x: 200, y: 786, text: 'Sharjah, UAE' },
    ...['LOT', 'MAKE', 'MODEL', 'VIN', 'YEAR', 'COLOUR', 'STARTING', 'BID'].map((text, i) => ({ x: [40, 62, 140, 292, 340, 378, 464, 518][i] ?? 0, y: 760, text })),
  ];
  rows.forEach((r, i) => {
    const y = 745 - i * 14;
    r.forEach((text, k) => cells.push({ x: [46, 61, 140, 286, 343, 378, 464][k] ?? 0, y, text: String(text) }));
  });
  return pdfOf(cells);
}

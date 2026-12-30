// Turns a CAS PDF into lines of text, on the visitor's own device. The PDF and its password are not uploaded.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { CasError } from './cas.ts';

export async function casLines(data: Uint8Array, password: string): Promise<string[]> {
  const task = getDocument({ data, password, isEvalSupported: false, verbosity: 0 } as Parameters<typeof getDocument>[0]);
  try {
    const pdf = await task.promise;
    const lines: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      const words = items.flatMap((i) => ('str' in i && i.str.trim() ? [{ s: i.str, x: i.transform[4], y: i.transform[5], end: i.transform[4] + i.width }] : []));
      words.sort((a, b) => b.y - a.y || a.x - b.x);
      let row: typeof words = [];
      const flush = () => {
        row.sort((a, b) => a.x - b.x);
        let s = '', end = 0;
        for (const w of row) { s += (s && w.x - end > 0.8 ? ' ' : '') + w.s; end = w.end; }
        if (s) lines.push(s.replace(/\s+/g, ' ').trim());
        row = [];
      };
      for (const w of words) {
        if (row.length && Math.abs(row[0].y - w.y) > 2.5) flush();
        row.push(w);
      }
      flush();
    }
    return lines;
  } catch (err) {
    const name = (err as Error)?.name;
    if (name === 'PasswordException') throw new CasError(password ? 'That password did not open the PDF. It is the one you chose when you asked for the statement.' : 'This PDF needs a password.');
    if (name === 'InvalidPDFException') throw new CasError('This file is not a PDF we can open. Please use the original file from the email.');
    throw err;
  } finally {
    await task.destroy();
  }
}

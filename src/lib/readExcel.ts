import { strFromU8, unzipSync } from 'fflate';

const columnOf = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** The first sheet of an .xlsx file: one list of texts for each row. An .xlsx file is a zip of XML files. */
export async function readExcel(file: File): Promise<string[][]> {
  const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name) && f.originalSize < 20_000_000,
  });
  const open = (name: string) => (zip[name] ? new DOMParser().parseFromString(strFromU8(zip[name]), 'application/xml') : null);
  const all = (node: Document | Element | null | undefined, tag: string) => [...(node?.getElementsByTagNameNS('*', tag) ?? [])];
  const textOf = (node: Element) => all(node, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('');

  // The first tab is not always sheet1.xml, so follow the workbook's own link.
  const sheet = all(open('xl/workbook.xml'), 'sheet')[0];
  const linkId = [...(sheet?.attributes ?? [])].find((a) => a.localName === 'id' && a.prefix)?.value;
  const target = all(open('xl/_rels/workbook.xml.rels'), 'Relationship').find((r) => r.getAttribute('Id') === linkId)?.getAttribute('Target');
  const page = target && open(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  if (!page) throw new Error('No sheet found');

  const shared = all(open('xl/sharedStrings.xml'), 'si').map(textOf);
  return all(page, 'row').map((row) => {
    const cells: string[] = [];
    all(row, 'c').forEach((cell, i) => {
      const value = all(cell, 'v')[0]?.textContent ?? '';
      const type = cell.getAttribute('t');
      const ref = cell.getAttribute('r');
      cells[ref ? columnOf(ref) : i] = type === 's' ? shared[Number(value)] ?? ''
        : type === 'inlineStr' ? textOf(cell)
          // Excel can store a long number as 9.87654321E9.
          : /^-?[\d.]+E\+?\d+$/i.test(value) ? String(Number(value)) : value;
    });
    return Array.from(cells, (c) => c ?? '');
  });
}

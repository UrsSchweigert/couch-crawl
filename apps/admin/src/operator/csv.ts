/** Tables as files for a spreadsheet: semicolons and decimal commas, as Excel in Germany reads. */

/** `eur`: an amount. Undefined: there is nothing to say. */
export type Cell = string | number | { eur: number } | undefined;

const amount = (eur: number): string => eur.toFixed(2).replace(".", ",");

function field(cell: Cell): string {
  if (cell === undefined) return "";
  if (typeof cell === "number") return String(cell).replace(".", ",");
  if (typeof cell === "object") return amount(cell.eur);
  // A spreadsheet would run text that begins like a formula; some of it was typed by others.
  const text = /^\s*[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[";\r\n']/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** With the mark at the front by which Excel knows that it is UTF-8. */
export const toCsv = (rows: readonly (readonly Cell[])[]): string =>
  `\uFEFF${rows.map((row) => `${row.map(field).join(";")}\r\n`).join("")}`;

export function download(name: string, rows: readonly (readonly Cell[])[]): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  link.download = `wickwardens-${name}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

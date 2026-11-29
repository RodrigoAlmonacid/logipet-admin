/** Dispara la descarga de un archivo recibido como Blob (PDF de presupuesto, informes, etc.). */
export function descargarArchivo(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

/** "informe-2026-11-28.pdf" con la fecha local de hoy. */
export const nombreConFecha = (base: string) => {
  const d = new Date();
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${base}-${ymd}.pdf`;
};

import type { HistoryRecord } from './types';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function recordsToCsv(records: HistoryRecord[]): string {
  if (records.length === 0) {
    return 'id,instrumentId,timestamp,summary\n';
  }

  const dataKeys = Array.from(
    new Set(records.flatMap((r) => Object.keys(r.data)))
  ).sort();

  const headers = ['id', 'instrumentId', 'timestamp', 'summary', ...dataKeys];
  const rows = records.map((record) => {
    const base = [
      escapeCsvCell(record.id),
      escapeCsvCell(record.instrumentId),
      escapeCsvCell(record.timestamp),
      escapeCsvCell(record.summary),
    ];
    const extras = dataKeys.map((key) => escapeCsvCell(record.data[key]));
    return [...base, ...extras].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

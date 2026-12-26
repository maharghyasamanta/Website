import { TABLES, type TableConfig } from './config';

export interface ParsedTableScan {
  table: TableConfig;
  seat: number | null;
}

/**
 * Resolves a scanned QR payload, deep-link URL, table ID, shorthand ("T2"),
 * 4-digit table code ("2222"), or rotating table code ID into a TableConfig.
 */
export function parseTableScanInput(
  raw: string,
  activeTableIds?: Record<string, string>
): ParsedTableScan | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();

  // Optional seat indicator inside URL/text (e.g. "?seat=3", "/seat-3", "s3")
  let parsedSeat: number | null = null;
  const seatMatch = lower.match(/(?:[?&]seat=|\/seat[-_]?|\bseat\s+)(\d+)\b/);
  if (seatMatch) {
    const n = Number(seatMatch[1]);
    if (Number.isInteger(n) && n >= 1) {
      parsedSeat = n;
    }
  }

  // 1. Direct deep-link URL or hash route (#dine/customer/table-2)
  const routeMatch = lower.match(/#?dine\/customer\/(table-\d+)/);
  if (routeMatch) {
    const found = TABLES.find((t) => t.id === routeMatch[1]);
    if (found) {
      return {
        table: found,
        seat: parsedSeat && parsedSeat <= found.seats ? parsedSeat : null,
      };
    }
  }

  // 2. Rotating active table code ID (e.g., "T1-7X9K")
  if (activeTableIds) {
    const upper = cleaned.toUpperCase();
    for (const table of TABLES) {
      const rotatingId = activeTableIds[table.id];
      if (rotatingId && rotatingId.toUpperCase() === upper) {
        return {
          table,
          seat: parsedSeat && parsedSeat <= table.seats ? parsedSeat : null,
        };
      }
    }
  }

  // 3. Exact 4-digit static tableCode (e.g., "1111" .. "4444")
  const byCode = TABLES.find((t) => t.tableCode === cleaned);
  if (byCode) {
    return {
      table: byCode,
      seat: parsedSeat && parsedSeat <= byCode.seats ? parsedSeat : null,
    };
  }

  // 4. Direct table ID ("table-1"), shorthand ("T1", "t 1"), or number ("1")
  const compactMatch = lower.match(/^(?:table[\s-]*|t[\s-]*)?(\d+)(?:[\s/,_-]+(?:seat|s)?[\s-]*(\d+))?$/);
  if (compactMatch) {
    const tableNum = compactMatch[1];
    const target = TABLES.find((t) => t.id === `table-${tableNum}`);
    if (target) {
      const seatCandidate = compactMatch[2] ? Number(compactMatch[2]) : parsedSeat;
      return {
        table: target,
        seat:
          seatCandidate !== null && Number.isInteger(seatCandidate) && seatCandidate >= 1 && seatCandidate <= target.seats
            ? seatCandidate
            : null,
      };
    }
  }

  // 5. Fallback substring match on table label (e.g., "Window - Table 1")
  for (const table of TABLES) {
    if (lower.includes(table.id) || lower.includes(table.label.toLowerCase())) {
      return {
        table,
        seat: parsedSeat && parsedSeat <= table.seats ? parsedSeat : null,
      };
    }
  }

  return null;
}

export function buildTableQrValue(tableId: string, seat?: number | null): string {
  const suffix = seat && seat > 0 ? `?seat=${seat}` : '';
  if (typeof window === 'undefined') {
    return `#dine/customer/${tableId}${suffix}`;
  }
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return `${base}#dine/customer/${tableId}${suffix}`;
}

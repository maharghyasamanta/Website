import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTableScanInput } from './tableScan';

test('parseTableScanInput resolves full QR deep-link URLs with optional seat', () => {
  const hit = parseTableScanInput('https://resutoran.app/#dine/customer/table-2?seat=3');
  assert.ok(hit);
  assert.equal(hit.table.id, 'table-2');
  assert.equal(hit.seat, 3);

  const outOfRange = parseTableScanInput('https://resutoran.app/#dine/customer/table-1?seat=9');
  assert.ok(outOfRange);
  assert.equal(outOfRange.table.id, 'table-1');
  assert.equal(outOfRange.seat, null);
});

test('parseTableScanInput resolves shorthand IDs, labels, and 4-digit table codes', () => {
  assert.equal(parseTableScanInput('T3')?.table.id, 'table-3');
  assert.equal(parseTableScanInput('table-4')?.table.id, 'table-4');
  assert.equal(parseTableScanInput('2222')?.table.id, 'table-2');
  assert.equal(parseTableScanInput('1')?.table.id, 'table-1');

  const withSeat = parseTableScanInput('T3 seat 5');
  assert.ok(withSeat);
  assert.equal(withSeat.table.id, 'table-3');
  assert.equal(withSeat.seat, 5);
});

test('parseTableScanInput resolves rotating table code IDs', () => {
  const active = { 'table-1': 'T1-7X9K', 'table-2': 'T2-9M2Q' };
  const hit = parseTableScanInput('t2-9m2q', active);
  assert.ok(hit);
  assert.equal(hit.table.id, 'table-2');
});

test('parseTableScanInput rejects empty or unknown values', () => {
  assert.equal(parseTableScanInput(''), null);
  assert.equal(parseTableScanInput('   '), null);
  assert.equal(parseTableScanInput('table-99'), null);
  assert.equal(parseTableScanInput('not-a-table'), null);
});

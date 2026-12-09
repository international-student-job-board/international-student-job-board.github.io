// The board's side of the jobs.csv contract with the find-startups pipeline. The build
// script that enforces it is plain CommonJS outside src/, so it is required rather than
// imported.
import { COLUMNS } from './jobs';
import JOB_COLUMNS from './jobColumns.json';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const datasets = require('../scripts/datasets');

describe('the jobs.csv column contract', () => {
  test('the app and the build read the same column list', () => {
    expect([...COLUMNS]).toEqual(JOB_COLUMNS);
    expect(datasets.COLUMNS).toEqual(JOB_COLUMNS);
  });

  test('a header and a manifest that match pass', () => {
    const csv = `﻿${JOB_COLUMNS.join(',')}\r\nAcme,…\n`;
    expect(datasets.headerOf(csv)).toEqual(JOB_COLUMNS);
    expect(() => datasets.checkColumns(csv, { columns: JOB_COLUMNS })).not.toThrow();
  });

  test('a header missing a column, or with a new one, fails the build', () => {
    const missing = JOB_COLUMNS.filter((c: string) => c !== 'Job URL');
    expect(datasets.columnMismatch(missing)).toBe('missing Job URL');
    expect(datasets.columnMismatch([...JOB_COLUMNS, 'Shoe size'])).toBe('unexpected Shoe size');
    expect(() => datasets.checkColumns(missing.join(','), { columns: JOB_COLUMNS })).toThrow(
      /jobs\.csv header: missing Job URL/
    );
  });

  test('the same columns reordered, or a manifest without its list, fail too', () => {
    const reordered = [...JOB_COLUMNS].reverse();
    expect(datasets.columnMismatch(reordered)).toBe('the same columns in a different order');
    expect(() => datasets.checkColumns(JOB_COLUMNS.join(','), {})).toThrow(
      /manifest\.json "columns": no column list/
    );
  });
});

describe('the published datasets never name the listings source', () => {
  test('a CSV mentioning it, by name or by link, fails the build', () => {
    expect(() =>
      datasets.checkNoSourceMentions(
        'companies.csv',
        'Name,Profile\nAcme,https://app.dealroom.co/x\n'
      )
    ).toThrow(/companies\.csv line 2 names the listings' source/);
    expect(() => datasets.checkNoSourceMentions('jobs.csv', 'Name\nvia DealRoom\n')).toThrow();
  });

  test('a clean CSV passes', () => {
    expect(() =>
      datasets.checkNoSourceMentions('jobs.csv', 'Name\nAcme ecosystem\n')
    ).not.toThrow();
  });
});

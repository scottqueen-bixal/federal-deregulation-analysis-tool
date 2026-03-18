/**
 * @jest-environment node
 */

import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const wrapperPath = resolve(process.cwd(), 'src/app/_analysis/AnalysisClientWrapper.tsx');

function getAggregatedFunctionBlock(source: string): string {
  const start = source.indexOf('const fetchAggregatedAnalysis = useCallback(async');
  const end = source.indexOf('// Helper function to get the data to display');

  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Could not locate fetchAggregatedAnalysis block in AnalysisClientWrapper.tsx');
  }

  return source.slice(start, end);
}

describe('AnalysisClientWrapper include-sub-agencies composed loading contract (Red)', () => {
  test('uses one composed request for aggregated analysis flow instead of parent+child loops', () => {
    const source = readFileSync(wrapperPath, 'utf8');
    const aggregatedBlock = getAggregatedFunctionBlock(source);

    expect(aggregatedBlock).toMatch(/\/api\/analysis\/composed\/agency\//);
    expect(aggregatedBlock).not.toMatch(/for\s*\(let\s+i\s*=\s*0;\s*i\s*<\s*allAgencyIds\.length/);
    expect(aggregatedBlock).not.toMatch(/allAgencyIds\s*=\s*\[parentAgencyId/);
  });

  test('disallows child-level client requests to /api/analysis/{endpoint}/agency/{childId} in aggregated flow', () => {
    const source = readFileSync(wrapperPath, 'utf8');
    const aggregatedBlock = getAggregatedFunctionBlock(source);

    expect(aggregatedBlock).not.toContain('/api/analysis/${endpoint}/agency/${agencyId}');
    expect(aggregatedBlock).not.toContain('batch.map(async (agencyId) =>');
  });

  test('preserves aggregate display contract by mapping wordCount and complexityScore from composed response', () => {
    const source = readFileSync(wrapperPath, 'utf8');
    const aggregatedBlock = getAggregatedFunctionBlock(source);

    expect(aggregatedBlock).toMatch(/const\s+composedResponse\s*=\s*await\s+fetch\(/);
    expect(aggregatedBlock).toMatch(/const\s+composedData\s*=\s*await\s+composedResponse\.json\(\)/);
    expect(aggregatedBlock).toMatch(/wordCount\s*:\s*composedData\.wordCount/);
    expect(aggregatedBlock).toMatch(/complexityScore\s*:\s*composedData\.complexityScore/);
  });
});

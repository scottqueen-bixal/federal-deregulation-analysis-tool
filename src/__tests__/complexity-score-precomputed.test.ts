/**
 * @jest-environment node
 */

import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { GET } from '../app/api/analysis/complexity_score/agency/[agencyId]/route';
import { prisma } from '../lib/prisma';

describe('Complexity Score Route - Precomputed Metrics (TDD Red)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('uses precomputed aggregate sums and avoids textContent sampling for complexity_score', async () => {
    const countSpy = jest.spyOn(prisma.section, 'count').mockResolvedValue(4);
    const aggregateSpy = jest
      .spyOn(prisma.section, 'aggregate')
      .mockImplementation(async (args: unknown) => {
        const typedArgs = args as {
          _sum?: { crossReferenceCount?: boolean; technicalTermCount?: boolean };
          _avg?: { wordCount?: boolean };
        };

        if (typedArgs._sum?.crossReferenceCount && typedArgs._sum?.technicalTermCount) {
          return {
            _sum: {
              crossReferenceCount: 12,
              technicalTermCount: 20
            }
          } as never;
        }

        if (typedArgs._avg?.wordCount) {
          return {
            _avg: {
              wordCount: 100
            }
          } as never;
        }

        throw new Error('Unexpected aggregate query shape');
      });

    const findManySpy = jest.spyOn(prisma.section, 'findMany').mockResolvedValue([
      { textContent: '', wordCount: 100 },
      { textContent: '', wordCount: 100 },
      { textContent: '', wordCount: 100 },
      { textContent: '', wordCount: 100 }
    ] as never);

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ max_complexity_score: 200 })
    } as Response);

    const response = await GET(new Request('http://localhost/api/analysis/complexity_score/agency/101'), {
      params: Promise.resolve({ agencyId: '101' })
    });

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(countSpy).toHaveBeenCalled();

    expect(aggregateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        _sum: {
          crossReferenceCount: true,
          technicalTermCount: true
        }
      })
    );

    expect(findManySpy).not.toHaveBeenCalled();

    expect(data).toMatchObject({
      complexity_score: 58,
      relative_complexity_score: 29,
      calculation_details: {
        cross_references: 12,
        technical_terms: 20
      }
    });

    expect(fetchSpy).toHaveBeenCalled();
  });

  test('keeps response shape compatible while sourcing cross_references and technical_terms from stored counts', async () => {
    jest.spyOn(prisma.section, 'count').mockResolvedValue(10);
    const aggregateSpy = jest
      .spyOn(prisma.section, 'aggregate')
      .mockImplementation(async (args: unknown) => {
        const typedArgs = args as {
          _sum?: { crossReferenceCount?: boolean; technicalTermCount?: boolean };
          _avg?: { wordCount?: boolean };
        };

        if (typedArgs._sum?.crossReferenceCount && typedArgs._sum?.technicalTermCount) {
          return {
            _sum: {
              crossReferenceCount: 33,
              technicalTermCount: 17
            }
          } as never;
        }

        if (typedArgs._avg?.wordCount) {
          return {
            _avg: {
              wordCount: 40
            }
          } as never;
        }

        throw new Error('Unexpected aggregate query shape');
      });

    const findManySpy = jest.spyOn(prisma.section, 'findMany').mockResolvedValue([
      { textContent: '', wordCount: 40 },
      { textContent: '', wordCount: 40 },
      { textContent: '', wordCount: 40 },
      { textContent: '', wordCount: 40 },
      { textContent: '', wordCount: 40 }
    ] as never);

    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ max_complexity_score: 500 })
    } as Response);

    const response = await GET(new Request('http://localhost/api/analysis/complexity_score/agency/102'), {
      params: Promise.resolve({ agencyId: '102' })
    });

    const data = await response.json();

    expect(response.status).toBe(200);

    expect(data).toEqual(
      expect.objectContaining({
        complexity_score: expect.any(Number),
        relative_complexity_score: expect.any(Number),
        calculation_details: expect.objectContaining({
          total_sections: 10,
          cross_references: 33,
          technical_terms: 17,
          relative_score_out_of_100: expect.any(Number)
        })
      })
    );

    expect(data).toHaveProperty('complexity_score');
    expect(data).toHaveProperty('relative_complexity_score');
    expect(data).toHaveProperty('calculation_details');

    expect(aggregateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        _sum: {
          crossReferenceCount: true,
          technicalTermCount: true
        }
      })
    );

    expect(findManySpy).not.toHaveBeenCalled();
  });
});

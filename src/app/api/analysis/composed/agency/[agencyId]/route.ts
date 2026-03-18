import { NextResponse } from 'next/server';
import { prisma } from '../../../../../../lib/prisma';
import * as crypto from 'crypto';

type AgencyScopeWhere = {
  version: {
    title: {
      agencyId: {
        in: number[];
      };
    };
  };
};

function parseAgencyId(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function buildAgencyScopeWhere(agencyIds: number[]): AgencyScopeWhere {
  return {
    version: {
      title: {
        agencyId: {
          in: agencyIds
        }
      }
    }
  };
}

function toNonNegativeNumber(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function computeRelativeComplexityScore(complexityScore: number, maxAggregated: number): number {
  if (maxAggregated <= 0) {
    return 0;
  }
  return Math.min(Math.round((complexityScore / maxAggregated) * 100), 100);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ agencyId: string }> }
) {
  try {
    const { agencyId } = await context.params;
    const parsedAgencyId = parseAgencyId(agencyId);

    if (!parsedAgencyId) {
      return NextResponse.json({ error: 'Invalid agencyId' }, { status: 400 });
    }

    const childAgencies = await prisma.agency.findMany({
      where: { parentId: parsedAgencyId },
      select: { id: true }
    });

    const allAgencyIds = [parsedAgencyId, ...childAgencies.map((agency) => agency.id)];
    const agencyScopeWhere = buildAgencyScopeWhere(allAgencyIds);

    const [wordAggregate, checksumRows, sectionCount, complexitySums, avgWordCount] = await Promise.all([
      prisma.section.aggregate({
        where: agencyScopeWhere,
        _sum: {
          wordCount: true
        }
      }),
      prisma.section.findMany({
        where: agencyScopeWhere,
        select: {
          checksum: true
        },
        orderBy: {
          identifier: 'asc'
        }
      }),
      prisma.section.count({
        where: agencyScopeWhere
      }),
      prisma.section.aggregate({
        where: agencyScopeWhere,
        _sum: {
          crossReferenceCount: true,
          technicalTermCount: true
        }
      }),
      prisma.section.aggregate({
        where: agencyScopeWhere,
        _avg: {
          wordCount: true
        }
      })
    ]);

    const wordCount = wordAggregate._sum.wordCount ?? 0;
    const crossReferences = complexitySums._sum.crossReferenceCount ?? 0;
    const technicalTerms = complexitySums._sum.technicalTermCount ?? 0;
    const avgWordsPerSection = Math.round(avgWordCount._avg.wordCount ?? 0);

    const complexityScore = Math.round(
      (sectionCount * 0.5) +
      (crossReferences * 2) +
      (technicalTerms * 0.1) +
      (avgWordsPerSection * 0.3)
    );

    let relativeComplexityScore = 0;
    try {
      const maxResponse = await fetch('http://localhost:3000/api/analysis/complexity_score/max-aggregated');
      if (maxResponse.ok) {
        const maxData = await maxResponse.json();
        const maxAggregated = toNonNegativeNumber(maxData.max_aggregated_complexity_score);
        relativeComplexityScore = computeRelativeComplexityScore(complexityScore, maxAggregated);
      }
    } catch {
      relativeComplexityScore = 0;
    }

    const concatenatedChecksums = checksumRows.map((section) => section.checksum).join('');
    const checksum = crypto.createHash('sha256').update(concatenatedChecksums).digest('hex');

    return NextResponse.json({
      agencyId: parsedAgencyId,
      includedAgencyIds: allAgencyIds,
      wordCount,
      checksum,
      complexityScore,
      relativeComplexityScore,
      hierarchyDepth: 3,
      crossReferences,
      technicalTerms,
      metrics: {
        totalSections: sectionCount,
        totalWords: wordCount,
        avgWordsPerSection: sectionCount > 0 ? Math.round(wordCount / sectionCount) : 0,
        hierarchyDepth: 3
      },
      calculation_details: {
        total_sections: sectionCount,
        hierarchy_depth: 3,
        cross_references: crossReferences,
        technical_terms: technicalTerms,
        volume_weight: sectionCount * 0.5,
        cross_reference_weight: crossReferences * 2,
        technical_weight: technicalTerms * 0.1,
        avg_section_length: avgWordsPerSection,
        avg_section_length_weight: Math.round(avgWordsPerSection * 0.3),
        relative_score_out_of_100: relativeComplexityScore
      }
    });
  } catch {
    console.error('Failed to fetch composed agency analysis');
    return NextResponse.json({ error: 'Failed to fetch composed agency analysis' }, { status: 500 });
  }
}

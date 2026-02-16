'use client';

import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

interface PolarTickPayload {
  value: string;
}

interface PolarAngleTickProps {
  x?: number;
  y?: number;
  cx?: number;
  cy?: number;
  payload?: PolarTickPayload;
}

function WrappedAngleTick({ x = 0, y = 0, cx = 0, cy = 0, payload }: PolarAngleTickProps) {
  const label = payload?.value || '';
  const words = label.split(' ').filter(Boolean);
  const lines = words.length > 1 ? words : [label];
  const lineHeight = 12;
  const startOffset = -((lines.length - 1) * lineHeight) / 2;

  const dx = x - cx;
  const dy = y - cy;
  const distance = Math.sqrt(dx * dx + dy * dy) || 1;
  const offset = 18;

  const xOutside = x + (dx / distance) * offset;
  const yOutside = y + (dy / distance) * offset;

  const textAnchor = dx > 10 ? 'start' : dx < -10 ? 'end' : 'middle';

  return (
    <text
      x={xOutside}
      y={yOutside}
      textAnchor={textAnchor}
      dominantBaseline="middle"
      fill="hsl(var(--muted-foreground))"
      fontSize={11}
    >
      {lines.map((line, index) => (
        <tspan
          key={`${line}-${index}`}
          x={xOutside}
          dy={index === 0 ? startOffset : lineHeight}
        >
          {line}
        </tspan>
      ))}
    </text>
  );
}

interface CrossCuttingTitle {
  impactLevel: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface CrossCuttingRadarChartProps {
  totalCfrTitles: number;
  sharedTitles: number;
  exclusiveTitles: number;
  highImpactShared: number;
  sharedWithAgencies: number;
  crossCuttingTitles: CrossCuttingTitle[];
}

export default function CrossCuttingRadarChart({
  totalCfrTitles,
  sharedTitles,
  exclusiveTitles,
  highImpactShared,
  sharedWithAgencies,
  crossCuttingTitles,
}: CrossCuttingRadarChartProps) {
  // Derive the five normalized indicator values (match severity calculation)
  const impactRaw = crossCuttingTitles.reduce((score, title) => {
    if (title.impactLevel === 'HIGH') return score + 3;
    if (title.impactLevel === 'MEDIUM') return score + 2;
    return score + 1;
  }, 0);

  const maxImpactPerTitle = 3;
  const maxImpactScore = crossCuttingTitles.length * maxImpactPerTitle;
  const impactScore = maxImpactScore > 0 ? +(impactRaw / maxImpactScore * 10).toFixed(1) : 0;

  const agencyBreadth = Math.min(sharedWithAgencies * 1.5, 10);

  const sharedDensity = totalCfrTitles > 0
    ? +((sharedTitles / totalCfrTitles) * 10).toFixed(1)
    : 0;

  const exclusiveDensity = totalCfrTitles > 0
    ? +((exclusiveTitles / totalCfrTitles) * 10).toFixed(1)
    : 0;

  const highImpactBonus = crossCuttingTitles.length > 0
    ? Math.min((highImpactShared / crossCuttingTitles.length) * 10, 10)
    : 0;

  const data = [
    { indicator: 'Impact Level', value: impactScore },
    { indicator: 'Agencies Involved', value: agencyBreadth },
    { indicator: 'Density (Shared)', value: sharedDensity },
    { indicator: 'Density (Exclusive)', value: exclusiveDensity },
    { indicator: 'High Impact Bonus', value: highImpactBonus },
  ];

  return (
    <div className="space-y-2" aria-label="Cross-cutting impact radar chart">
      <p className="text-xs text-muted-foreground">Factor contributions</p>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart
            data={data}
            outerRadius="60%"
            margin={{ top: 32, right: 60, bottom: 32, left: 60 }}
          >
            <PolarGrid stroke="hsl(var(--border))" />
            <PolarAngleAxis dataKey="indicator" tick={<WrappedAngleTick />} />
            <Tooltip
              formatter={(value: number | string | undefined) => Number(value || 0).toLocaleString()}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.5rem',
                color: 'hsl(var(--card-foreground))',
              }}
              labelStyle={{ color: 'hsl(var(--muted-foreground))' }}
            />
            <Radar
              name="Factor Score"
              dataKey="value"
              stroke="hsl(var(--chart-3))"
              fill="hsl(var(--chart-3))"
              fillOpacity={0.6}
              dot={{ r: 4, fillOpacity: 1, fill: 'hsl(var(--chart-3))' }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

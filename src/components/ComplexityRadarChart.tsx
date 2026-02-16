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

interface ComplexityRadarChartProps {
  volumeWeight: number;
  crossReferenceWeight: number;
  technicalWeight: number;
  avgSectionLengthWeight?: number;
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
      fontSize={12}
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

export default function ComplexityRadarChart({
  volumeWeight,
  crossReferenceWeight,
  technicalWeight,
  avgSectionLengthWeight = 0,
}: ComplexityRadarChartProps) {
  const data = [
    { indicator: 'Volume', value: +(volumeWeight || 0).toFixed(1) },
    { indicator: 'Cross References', value: +(crossReferenceWeight || 0).toFixed(1) },
    { indicator: 'Technical Density', value: +(technicalWeight || 0).toFixed(1) },
    { indicator: 'Avg Section Length', value: +(avgSectionLengthWeight || 0).toFixed(1) },
  ];

  return (
    <div className="space-y-2" aria-label="Complexity indicator radar chart">
      <p className="text-xs text-muted-foreground">Indicator contributions</p>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart
            data={data}
            outerRadius="65%"
            margin={{ top: 32, right: 56, bottom: 32, left: 56 }}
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
              name="Weighted Contribution"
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

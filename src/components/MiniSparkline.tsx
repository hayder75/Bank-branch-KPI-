import React from 'react';

interface MiniSparklineProps {
  values: number[];
  width?: number;
  height?: number;
  positive?: boolean;
}

/** Tiny inline SVG sparkline — the signature KPI-card element. */
export const MiniSparkline: React.FC<MiniSparklineProps> = ({
  values,
  width = 72,
  height = 28,
  positive = true
}) => {
  if (!values || values.length < 2) {
    return <svg width={width} height={height} aria-hidden="true" />;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pad = 2;

  const points = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / range) * (height - pad * 2);
    return [x, y] as const;
  });

  const linePoints = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaPoints = `${pad},${height - pad} ${linePoints} ${width - pad},${height - pad}`;
  const stroke = positive ? '#10b981' : '#f43f5e';
  const last = points[points.length - 1];

  return (
    <svg width={width} height={height} className="shrink-0" aria-hidden="true">
      <polygon points={areaPoints} fill={stroke} opacity="0.08" />
      <polyline
        points={linePoints}
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill={stroke} />
    </svg>
  );
};

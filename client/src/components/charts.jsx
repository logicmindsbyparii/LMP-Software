import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SERIES } from '../lib/constants';

// Recessive chart chrome in the product's neutrals.
const GRID = '#e3ebf2';
const BASE = '#bccbd8';
const AXIS = '#52677a';
const tick = { fill: AXIS, fontSize: 11.5, fontWeight: 600 };

function ChartTooltip({ active, payload, label, unit = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md bg-surface px-3.5 py-2.5 text-[12.5px] shadow-pop ring-1 ring-line">
      {label !== undefined && <div className="mb-1.5 font-display font-bold text-ink">{label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey ?? p.name} className="flex items-center gap-2 text-gray-700">
          <span className="diamond size-[7px]" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-4 font-bold text-ink tabular">
            {p.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

const legendFmt = (v) => <span style={{ color: AXIS, fontSize: 12, fontWeight: 600 }}>{v}</span>;

/**
 * Grouped/stacked bar chart. `series` = [{ key, label, color? }] – colours follow
 * the series' fixed slot, never its rank.
 */
export function Bars({ data, x, series, height = 260, stacked, unit, horizontal }) {
  const many = series.length > 1;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 8, left: horizontal ? 8 : -12, bottom: 0 }} barGap={2} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={tick} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey={x} tick={tick} axisLine={false} tickLine={false} width={110} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} tick={tick} axisLine={{ stroke: BASE }} tickLine={false} interval={0} angle={data.length > 8 ? -30 : 0} textAnchor={data.length > 8 ? 'end' : 'middle'} height={data.length > 8 ? 56 : 28} />
            <YAxis tick={tick} axisLine={false} tickLine={false} allowDecimals={false} />
          </>
        )}
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: 'rgba(3,125,198,0.07)' }} />
        {many && <Legend iconType="square" iconSize={9} formatter={legendFmt} itemSorter={() => 0} wrapperStyle={{ paddingTop: 6 }} />}
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            fill={s.color || SERIES[i % SERIES.length]}
            stackId={stacked ? 'a' : undefined}
            maxBarSize={22}
            radius={stacked ? (i === series.length - 1 ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0) : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
            stroke="#fff"
            strokeWidth={stacked ? 2 : 0}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Trend({ data, x, series, height = 220 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color || SERIES[i]} stopOpacity={0.14} />
              <stop offset="100%" stopColor={s.color || SERIES[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={x} tick={tick} axisLine={{ stroke: BASE }} tickLine={false} />
        <YAxis tick={tick} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: BASE }} />
        {series.length > 1 && <Legend iconType="plainline" formatter={legendFmt} itemSorter={() => 0} wrapperStyle={{ paddingTop: 4 }} />}
        {series.map((s, i) => (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color || SERIES[i]} strokeWidth={2} fill={`url(#g-${s.key})`} dot={{ r: 3.5, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Donut with a legend list (identity never colour-alone). */
export function Donut({ data, height = 200, center, centerLabel }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={total ? data : [{ name: 'None', value: 1, color: '#e3ebf2' }]} dataKey="value" nameKey="name" innerRadius="72%" outerRadius="96%" paddingAngle={total ? 2 : 0} stroke="#fff" strokeWidth={2} isAnimationActive>
              {(total ? data : [{ color: '#e3ebf2' }]).map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
            {total > 0 && <Tooltip content={<ChartTooltip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="figure text-[28px] leading-none text-ink">{center ?? total}</span>
          {centerLabel && <span className="mt-1 text-[12px] font-semibold text-muted">{centerLabel}</span>}
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2 text-[12.5px]">
            <span className="diamond size-2 shrink-0" style={{ background: d.color }} />
            <span className="truncate font-semibold text-gray-700">{d.name}</span>
            <span className="ml-auto font-bold text-ink tabular">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

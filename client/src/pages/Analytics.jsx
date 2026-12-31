import { useState } from 'react';
import { BarChart3, CalendarCheck, CalendarRange, Clock, Download, FileSpreadsheet, FileText, FolderKanban, Gauge, ListChecks, Network, Table2, Timer, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { download, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDepartments, useDirectory, userOptions } from '../hooks/useLookups';
import { Button, Card, EmptyState, ErrorState, Field, Input, PageHeader, PageLoader, Table, Segmented, Select, cx } from '../components/ui';
import { Bars } from '../components/charts';
import { PROJECT_STATUSES, SERIES } from '../lib/constants';

// Meaningful, fixed colours per measure (from the validated categorical palette).
const SERIES_COLOR = { present: SERIES[0], late: SERIES[1], absent: SERIES[7], leave: SERIES[6], worked: SERIES[0], expected: '#9aa1b1', completed: SERIES[5], inProgress: SERIES[0], pending: SERIES[3], overdue: SERIES[7], score: SERIES[0], completion: SERIES[5], attendance: SERIES[0], progress: SERIES[0] };
import { dateKey, fmtDateTime, fmtLate, keyToDate, monthKey, readable } from '../lib/format';

const REPORTS = [
  { key: 'attendance-daily', title: 'Daily attendance', icon: CalendarCheck, params: ['date'] },
  { key: 'attendance-monthly', title: 'Monthly attendance', icon: CalendarRange, params: ['month'] },
  { key: 'productivity', title: 'Employee productivity', icon: Gauge, params: ['from', 'to'] },
  { key: 'working-hours', title: 'Working hours', icon: Clock, params: ['from', 'to'] },
  { key: 'task-completion', title: 'Task completion', icon: ListChecks, params: ['from', 'to'] },
  { key: 'department-performance', title: 'Department performance', icon: Network, params: ['from', 'to'] },
  { key: 'project-progress', title: 'Project progress', icon: FolderKanban, params: ['status'] },
  { key: 'late-arrivals', title: 'Late arrivals', icon: Timer, params: ['from', 'to'] },
  { key: 'overtime', title: 'Overtime', icon: TrendingUp, params: ['from', 'to'] },
];

const minus = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dateKey(d);
};

export default function Analytics() {
  const { isAdmin } = useAuth();
  const [type, setType] = useState('attendance-monthly');
  const [f, setF] = useState({ date: dateKey(), month: monthKey(), from: minus(29), to: dateKey(), status: '', department: '', user: '' });
  const [view, setView] = useState('chart');
  const [busy, setBusy] = useState(null);
  const { data: depts } = useDepartments();
  const { data: users } = useDirectory();
  const def = REPORTS.find((r) => r.key === type);

  const params = Object.fromEntries(
    [...def.params, 'department', 'user'].filter((k) => f[k]).map((k) => [k, f[k]])
  );
  const { data, loading, error, reload } = useApi(`/reports/${type}`, { params, topics: ['attendance', 'tasks', 'projects', 'daily-reports'] });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const exportAs = async (format) => {
    setBusy(format);
    try {
      await download(`/reports/${type}/export`, { ...params, format }, `${type}.${format}`);
      toast.success(`${format === 'pdf' ? 'PDF' : 'Excel'} downloaded`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const setPreset = (days) => setF((x) => ({ ...x, from: minus(days - 1), to: dateKey() }));

  return (
    <div>
      <PageHeader
        title="Reports & analytics"
        subtitle="Filter, visualise and export every report to Excel or PDF"
        actions={
          <>
            <Button variant="secondary" icon={FileSpreadsheet} loading={busy === 'xlsx'} onClick={() => exportAs('xlsx')}>Export Excel</Button>
            <Button variant="secondary" icon={FileText} loading={busy === 'pdf'} onClick={() => exportAs('pdf')}>Export PDF</Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Reports" className="flex gap-1 overflow-x-auto scrollbar-thin lg:h-fit lg:flex-col">
          {REPORTS.map((r) => (
            <button key={r.key} onClick={() => setType(r.key)} className={cx('flex items-center gap-3 rounded-md px-3.5 py-2.5 text-left text-[13.5px] font-bold whitespace-nowrap transition-colors lg:w-full', type === r.key ? 'nm-inset text-brand-700' : 'text-gray-700 hover:text-brand-700')}>
              <r.icon className={cx('size-4', type === r.key ? 'text-brand-600' : 'text-brand-500')} />
              {r.title}
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-4">
          <Card className="flex flex-wrap items-end gap-3 p-4">
            {def.params.includes('date') && <Field label="Date"><Input type="date" value={f.date} max={dateKey()} onChange={set('date')} /></Field>}
            {def.params.includes('month') && <Field label="Month"><Input type="month" value={f.month} max={monthKey()} onChange={set('month')} /></Field>}
            {def.params.includes('from') && (
              <>
                <Field label="From"><Input type="date" value={f.from} max={f.to} onChange={set('from')} /></Field>
                <Field label="To"><Input type="date" value={f.to} min={f.from} onChange={set('to')} /></Field>
                <div className="flex gap-0.5 pb-1">
                  {[[7, '7d'], [30, '30d'], [90, '90d']].map(([d, l]) => <Button key={d} size="sm" variant="ghost" onClick={() => setPreset(d)}>{l}</Button>)}
                  <Button size="sm" variant="ghost" onClick={() => setF((x) => ({ ...x, from: `${dateKey().slice(0, 8)}01`, to: dateKey() }))}>MTD</Button>
                </div>
              </>
            )}
            {def.params.includes('status') && <Field label="Status" className="w-40"><Select value={f.status} onChange={set('status')} placeholder="All" options={PROJECT_STATUSES} /></Field>}
            {isAdmin && type !== 'project-progress' && <Field label="Department" className="w-44"><Select value={f.department} onChange={set('department')} placeholder="All departments" options={depts.map((d) => ({ value: d._id, label: d.name }))} /></Field>}
            {!['project-progress', 'department-performance'].includes(type) && <Field label="Employee" className="w-44"><Select value={f.user} onChange={set('user')} placeholder="Everyone" options={userOptions(users)} /></Field>}
          </Card>

          {loading && !data ? <PageLoader /> : error ? <ErrorState message={error} onRetry={reload} /> : data && (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
                <div className="min-w-0">
                  <h2 className="text-[20px] font-bold tracking-[-0.03em]">{data.title}</h2>
                  <p className="text-[12px] text-muted">{type === 'attendance-monthly' ? keyToDate(`${f.month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : readable(data.subtitle)} · {data.rows.length} rows · generated {fmtDateTime(data.generatedAt)}</p>
                </div>
                {data.chart && <div className="ml-auto"><Segmented size="sm" value={view} onChange={setView} options={[{ value: 'chart', label: 'Chart', icon: BarChart3 }, { value: 'table', label: 'Table', icon: Table2 }]} /></div>}
              </div>
              {data.summary && (
                <div className="grid grid-cols-2 border-b border-line sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))]">
                  {Object.entries(data.summary).map(([k, v]) => <div key={k} className="px-5 py-4 shadow-[0_0_0_0.5px_var(--color-line)]"><p className="text-[12.5px] font-bold text-muted">{k}</p><p className="figure mt-2 text-[26px] leading-none">{v}</p></div>)}
                </div>
              )}
              {data.rows.length === 0 ? <EmptyState compact title="No data for these filters" /> : (
                <>
                  {data.chart && view === 'chart' && (
                    <div className="border-b border-line px-3 py-4">
                      <Bars data={data.rows} x={data.chart.x} series={data.chart.series.map((s) => (Array.isArray(s) ? { key: s[0], label: s[1], color: SERIES_COLOR[s[0]] } : s))} height={300} />
                    </div>
                  )}
                  <div className="max-h-[560px] overflow-auto scrollbar-thin">
                    <Table>
                      <thead className="sticky top-0 z-10"><tr>{data.columns.map((c) => <th key={c.key}>{c.label.replace(' (min)', '')}</th>)}</tr></thead>
                      <tbody>
                        {data.rows.map((r, i) => (
                          <tr key={i}>{data.columns.map((c, ci) => <td key={c.key} className={cx('whitespace-nowrap', ci === 0 ? 'font-bold' : 'tabular', typeof r[c.key] === 'number' && 'text-right')}>{(c.label.endsWith('(min)') && typeof r[c.key] === 'number' ? r[c.key] && fmtLate(r[c.key]) : readable(r[c.key])) ?? '—'}</td>)}</tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                </>
              )}
              {data.note && <p className="border-t border-line px-5 py-2.5 text-[12px] text-muted">{data.note}</p>}
            </Card>
          )}
          <p className="flex items-center gap-1.5 text-[12px] text-muted"><Download className="size-3.5" /> Exports use the same filters as the table above.</p>
        </div>
      </div>
    </div>
  );
}

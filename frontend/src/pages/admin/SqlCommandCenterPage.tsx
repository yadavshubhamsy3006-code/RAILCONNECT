import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkPlus,
  Clock,
  Database,
  Download,
  Eraser,
  Eye,
  Play,
  Shield,
  Table2,
  Wand2,
  Zap,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { Navbar } from '../../components/Navbar';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface ExplorerData {
  database: string;
  tables: Array<{
    TABLE_NAME: string;
    TABLE_ROWS: number;
    ENGINE: string;
    columns: Array<{ COLUMN_NAME: string; COLUMN_TYPE: string; COLUMN_KEY: string; IS_NULLABLE: string }>;
  }>;
  views: Array<{ view_name: string }>;
  triggers: Array<{ TRIGGER_NAME: string; EVENT_MANIPULATION: string; EVENT_OBJECT_TABLE: string; ACTION_TIMING: string }>;
  procedures: Array<{ ROUTINE_NAME: string; ROUTINE_TYPE: string }>;
}

interface PresetQuery {
  id: number;
  category: string;
  title: string;
  sql: string;
}

interface SqlResult {
  mode: string;
  rolledBackSandbox: boolean;
  executionTimeMs: number;
  affectedRows: number;
  rowCount: number;
  truncated: boolean;
  maxRows: number;
  columns: string[];
  rows: Record<string, unknown>[];
}

function formatBasicSql(input: string): string {
  const keywords = ['SELECT', 'FROM', 'INNER JOIN', 'LEFT JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'VALUES'];
  let out = input.replace(/\s+/g, ' ').trim();
  for (const kw of keywords) {
    out = out.replace(new RegExp(`\\b${kw}\\b`, 'gi'), `\n${kw}`);
  }
  return out.trim();
}

export function SqlCommandCenterPage({ explorerOnly = false }: { explorerOnly?: boolean }) {
  const { user, isAdminOrStaff } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [sql, setSql] = useState(
    'SELECT sc.id, t.train_number, t.train_name, r.route_code, sc.journey_date, sc.schedule_status\nFROM schedules sc\nINNER JOIN trains t ON t.id = sc.train_id\nINNER JOIN routes r ON r.id = sc.route_id\nORDER BY sc.journey_date ASC;'
  );
  const [mode, setMode] = useState<'READ_ONLY' | 'ADMIN' | 'SANDBOX'>('READ_ONLY');
  const [explorerTab, setExplorerTab] = useState<'tables' | 'views' | 'triggers' | 'presets'>(
    explorerOnly ? 'tables' : 'presets'
  );
  const [expandedTable, setExpandedTable] = useState<string | null>('trains');
  const [result, setResult] = useState<SqlResult | null>(null);
  const [sqlError, setSqlError] = useState('');
  const [activeBottomTab, setActiveBottomTab] = useState<'results' | 'history'>('results');
  const [saveTitle, setSaveTitle] = useState('');

  const { data: explorer } = useQuery({
    queryKey: ['sql-explorer'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: ExplorerData }>('/sql/explorer');
      return res.data.data;
    },
  });

  const { data: presets = [] } = useQuery({
    queryKey: ['sql-presets'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: PresetQuery[] }>('/sql/presets');
      return res.data.data;
    },
  });

  const { data: history = [] } = useQuery({
    queryKey: ['sql-history'],
    queryFn: async () => {
      const res = await api.get<{
        success: boolean;
        data: Array<{
          id: number;
          sql_text: string;
          execution_mode: string;
          status: string;
          execution_time_ms: number;
          row_count: number;
          query_title: string | null;
          is_saved: number;
          executed_at: string;
        }>;
      }>('/sql/history');
      return res.data.data;
    },
  });

  const executeMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ success: boolean; data: SqlResult }>('/sql/execute', { sql, mode });
      return res.data.data;
    },
    onSuccess: async (data) => {
      setSqlError('');
      setResult(data);
      setActiveBottomTab('results');
      await queryClient.invalidateQueries({ queryKey: ['sql-history'] });
    },
    onError: async (err) => {
      setSqlError(getApiErrorMessage(err));
      await queryClient.invalidateQueries({ queryKey: ['sql-history'] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.post('/sql/save', {
        queryTitle: saveTitle.trim() || `Saved Query ${new Date().toLocaleTimeString()}`,
        sqlText: sql,
        executionMode: mode,
      });
    },
    onSuccess: async () => {
      setSaveTitle('');
      await queryClient.invalidateQueries({ queryKey: ['sql-history'] });
      showToast({ type: 'success', title: 'Query saved to history' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Save failed', description: getApiErrorMessage(err) }),
  });

  const lineCount = sql.split('\n').length;

  const exportCsv = () => {
    if (!result || result.rows.length === 0) return;
    const header = result.columns.join(',');
    const body = result.rows.map((r) => result.columns.map((c) => JSON.stringify(r[c] ?? '')).join(',')).join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `railconnect-sql-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const content = (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left: Database Explorer & Presets */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-4">
        <div className="border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#102A43]">
              <Database className="h-4 w-4 text-[#2563EB]" />
              {explorer?.database || 'railconnect_db'}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
              {explorer?.tables.length || 0} Tables
            </span>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
            {(['presets', 'tables', 'views', 'triggers'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setExplorerTab(tab)}
                className={`rounded-lg py-1.5 capitalize ${
                  explorerTab === tab ? 'bg-white text-[#2563EB] shadow-xs' : 'text-slate-600'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[580px] overflow-y-auto p-3 text-xs">
          {explorerTab === 'presets' && (
            <div className="space-y-1.5">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSql(p.sql)}
                  className="w-full rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-left transition hover:border-[#2563EB] hover:bg-blue-50/50"
                >
                  <div className="text-[10px] font-bold uppercase text-[#2563EB]">{p.category}</div>
                  <div className="mt-0.5 font-semibold text-[#102A43]">{p.title}</div>
                </button>
              ))}
            </div>
          )}

          {explorerTab === 'tables' && (
            <div className="space-y-1.5">
              {(explorer?.tables || []).map((t) => (
                <div key={t.TABLE_NAME} className="rounded-xl border border-slate-100">
                  <button
                    type="button"
                    onClick={() => setExpandedTable(expandedTable === t.TABLE_NAME ? null : t.TABLE_NAME)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left font-mono font-bold text-[#102A43] hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-1.5">
                      <Table2 className="h-3.5 w-3.5 text-[#2563EB]" />
                      {t.TABLE_NAME}
                    </span>
                    <span className="text-[10px] font-normal text-slate-400">~{t.TABLE_ROWS} rows</span>
                  </button>
                  {expandedTable === t.TABLE_NAME && (
                    <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 space-y-1">
                      {t.columns.map((c) => (
                        <div key={c.COLUMN_NAME} className="flex items-center justify-between font-mono text-[11px]">
                          <span className="text-[#172B4D]">
                            {c.COLUMN_KEY === 'PRI' ? '🔑 ' : c.COLUMN_KEY === 'MUL' ? '🔗 ' : ''}
                            {c.COLUMN_NAME}
                          </span>
                          <span className="text-slate-400">{c.COLUMN_TYPE}</span>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSql(`SELECT * FROM ${t.TABLE_NAME} LIMIT 50;`)}
                        className="mt-1.5 text-[11px] font-bold text-[#2563EB] hover:underline"
                      >
                        Load SELECT * query →
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {explorerTab === 'views' && (
            <div className="space-y-1.5">
              {(explorer?.views || []).map((v) => (
                <button
                  key={v.view_name}
                  type="button"
                  onClick={() => setSql(`SELECT * FROM ${v.view_name} LIMIT 50;`)}
                  className="flex w-full items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 font-mono font-bold text-[#102A43] hover:border-[#2563EB]"
                >
                  <Eye className="h-3.5 w-3.5 text-[#06B6D4]" />
                  {v.view_name}
                </button>
              ))}
              {(explorer?.procedures || []).map((pr) => (
                <button
                  key={pr.ROUTINE_NAME}
                  type="button"
                  onClick={() =>
                    setSql(
                      pr.ROUTINE_NAME === 'sp_get_segment_availability'
                        ? 'CALL sp_get_segment_availability(1, 1, 5);'
                        : `CALL ${pr.ROUTINE_NAME}();`
                    )
                  }
                  className="flex w-full items-center gap-2 rounded-xl border border-slate-100 bg-blue-50/50 p-2.5 font-mono font-bold text-[#2563EB]"
                >
                  <Zap className="h-3.5 w-3.5" />
                  PROC: {pr.ROUTINE_NAME}
                </button>
              ))}
            </div>
          )}

          {explorerTab === 'triggers' && (
            <div className="space-y-2">
              {(explorer?.triggers || []).map((tr) => (
                <div key={tr.TRIGGER_NAME} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                  <div className="font-mono font-bold text-[#102A43]">{tr.TRIGGER_NAME}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {tr.ACTION_TIMING} {tr.EVENT_MANIPULATION} ON <span className="font-mono">{tr.EVENT_OBJECT_TABLE}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Editor & Output */}
      <div className="flex flex-col gap-5 lg:col-span-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-[#102A43]">
                <Shield className="h-3.5 w-3.5 text-[#2563EB]" />
                Role: {user?.role}
              </span>

              <select
                value={user?.role === 'ADMIN' ? mode : 'READ_ONLY'}
                disabled={user?.role !== 'ADMIN'}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                aria-label="SQL Execution Mode"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#102A43]"
              >
                <option value="READ_ONLY">Read-Only Mode (SELECT / EXPLAIN)</option>
                {user?.role === 'ADMIN' && <option value="ADMIN">Admin Mode (DML Enabled)</option>}
                {user?.role === 'ADMIN' && <option value="SANDBOX">Sandbox Mode (Auto-Rollback)</option>}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSql((s) => formatBasicSql(s))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Wand2 className="h-3.5 w-3.5" /> Format
              </button>
              <button
                type="button"
                onClick={() => setSql('')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eraser className="h-3.5 w-3.5" /> Clear
              </button>
              <button
                type="button"
                onClick={() => executeMutation.mutate()}
                disabled={executeMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                {executeMutation.isPending ? 'Running...' : 'Execute SQL'}
              </button>
            </div>
          </div>

          {/* Code Editor with line numbers */}
          <div className="flex overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A] font-mono text-xs text-slate-100">
            <div className="select-none border-r border-slate-800 bg-[#0B1120] px-3 py-3 text-right text-slate-500">
              {Array.from({ length: Math.max(6, lineCount) }).map((_, i) => (
                <div key={i} className="leading-5">
                  {i + 1}
                </div>
              ))}
            </div>
            <textarea
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  executeMutation.mutate();
                }
              }}
              rows={Math.max(8, Math.min(16, lineCount + 1))}
              spellCheck={false}
              className="w-full resize-y bg-transparent p-3 leading-5 text-cyan-100 focus:outline-none"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                value={saveTitle}
                onChange={(e) => setSaveTitle(e.target.value)}
                placeholder="Query title to save..."
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#102A43] hover:bg-slate-50"
              >
                <BookmarkPlus className="h-3.5 w-3.5" /> Save Query
              </button>
            </div>
            <span className="text-[11px] text-slate-400">Tip: Press Ctrl + Enter to execute</span>
          </div>
        </div>

        {/* Result / History Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveBottomTab('results')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  activeBottomTab === 'results' ? 'bg-[#102A43] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Query Results
              </button>
              <button
                type="button"
                onClick={() => setActiveBottomTab('history')}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  activeBottomTab === 'history' ? 'bg-[#102A43] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Clock className="h-3.5 w-3.5" /> History ({history.length})
              </button>
            </div>

            {result && activeBottomTab === 'results' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono font-bold text-[#16A34A]">
                  {result.executionTimeMs} ms
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-semibold text-slate-700">
                  {result.rowCount} rows • {result.affectedRows} affected
                </span>
                {result.rolledBackSandbox && <StatusBadge status="SANDBOX ROLLED BACK" />}
                {result.rows.length > 0 && (
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-[#102A43] hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                )}
              </div>
            )}
          </div>

          {sqlError && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 font-mono text-xs text-[#DC2626]">
              {sqlError}
            </div>
          )}

          {activeBottomTab === 'results' && (
            result ? (
              result.rows.length > 0 ? (
                <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left font-mono text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-600">
                      <tr>
                        {result.columns.map((col) => (
                          <th key={col} className="border-b border-slate-200 px-3 py-2 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          {result.columns.map((col) => (
                            <td key={col} className="px-3 py-2 whitespace-nowrap text-[#172B4D]">
                              {row[col] === null ? <span className="text-slate-400">NULL</span> : String(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-600">
                  Statement executed cleanly ({result.affectedRows} affected rows).
                  {result.rolledBackSandbox && ' Sandbox transaction was automatically rolled back to protect live data.'}
                </div>
              )
            ) : (
              <div className="rounded-xl bg-slate-50 p-8 text-center text-xs text-slate-500">
                Select a preset or write an SQL statement above and click Execute SQL.
              </div>
            )
          )}

          {activeBottomTab === 'history' && (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {history.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSql(h.sql_text)}
                  className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-left hover:border-[#2563EB]"
                >
                  <div className="min-w-0 flex-1">
                    {h.query_title && <div className="text-xs font-bold text-[#2563EB]">{h.query_title}</div>}
                    <div className="truncate font-mono text-xs text-[#102A43]">{h.sql_text}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {h.execution_mode} • {h.execution_time_ms}ms • {h.row_count} rows
                    </div>
                  </div>
                  <StatusBadge status={h.status} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (!isAdminOrStaff) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <h1 className="mb-1 text-2xl font-extrabold text-[#102A43]">SQL Command Center (Student Read-Only Lab)</h1>
          <p className="mb-6 text-sm text-slate-500">Explore schema metadata, views, triggers, procedures, and DQL queries.</p>
          {content}
        </main>
      </div>
    );
  }

  return (
    <AdminLayout
      title={explorerOnly ? 'Database Explorer' : 'SQL Command Center'}
      subtitle="Inspect tables, views, triggers, and stored procedures, and run secured SQL queries against MariaDB/MySQL."
    >
      {content}
    </AdminLayout>
  );
}

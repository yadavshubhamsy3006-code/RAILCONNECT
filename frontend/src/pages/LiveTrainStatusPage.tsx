import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, MapPin, Radio, Search, Train } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { StatusBadge } from '../components/StatusBadge';
import { SkeletonTable } from '../components/Skeleton';

interface ScheduleRow {
  id: number;
  train_id: number;
  route_id: number;
  journey_date: string;
  departure_datetime: string;
  arrival_datetime: string;
  schedule_status: string;
  delay_minutes: number;
  train_number: string;
  train_name: string;
  train_type: string;
  route_code: string;
  route_name: string;
  origin_code: string;
  destination_code: string;
}

export function LiveTrainStatusPage() {
  const [queryText, setQueryText] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data: schedules = [], isLoading, isError, error } = useQuery({
    queryKey: ['live-schedules', statusFilter],
    queryFn: async () => {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await api.get<{ success: boolean; data: ScheduleRow[] }>(`/schedules${qs}`);
      return res.data.data;
    },
    refetchInterval: 30000,
  });

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return schedules;
    return schedules.filter(
      (s) =>
        s.train_number.toLowerCase().includes(q) ||
        s.train_name.toLowerCase().includes(q) ||
        s.origin_code.toLowerCase().includes(q) ||
        s.destination_code.toLowerCase().includes(q) ||
        s.route_name.toLowerCase().includes(q)
    );
  }, [schedules, queryText]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F9FF]">
      <Navbar />

      <section className="relative overflow-hidden bg-[#0B2545] py-14 text-white">
        <img
          src="/images/hero-vande-bharat.jpg"
          alt="Indian Vande Bharat train"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            Live Schedule &amp; Running Status
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Live Train Status &amp; Delay Board
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-sky-100/90 sm:text-base">
            Track live departures, arrivals, delay alerts, and route status powered directly by existing RAILCONNECT schedule data.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-sky-100 bg-white p-4 shadow-sm">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search by train number (e.g. 22436), name, or station code..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-medium text-[#0B2545] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by schedule status"
            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#0B2545] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="DELAYED">Delayed</option>
            <option value="DEPARTED">Departed</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {isLoading ? (
          <SkeletonTable />
        ) : isError ? (
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center text-sm text-[#DC2626]">
            {getApiErrorMessage(error)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <Train className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-3 text-base font-bold text-[#0B2545]">No Matching Train Schedules Found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search or status filter to view all scheduled Indian railway services.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-sky-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#1D4ED8]/40 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#0B2545] px-2.5 py-1 font-mono text-xs font-bold text-white">
                        {s.train_number}
                      </span>
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                        {s.train_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-extrabold text-[#0B2545]">{s.train_name}</h3>
                  </div>
                  <StatusBadge status={s.schedule_status} />
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0B2545]">
                    <MapPin className="h-4 w-4 text-[#1D4ED8]" />
                    <span className="font-mono">{s.origin_code}</span>
                    <span className="text-slate-400">→</span>
                    <span className="font-mono">{s.destination_code}</span>
                  </div>
                  <span className="text-xs font-medium text-slate-500">{s.journey_date}</span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#15803D]" />
                    Departs: <strong className="text-[#0B2545]">{new Date(s.departure_datetime).toLocaleString()}</strong>
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      s.delay_minutes > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-[#15803D]'
                    }`}
                  >
                    {s.delay_minutes > 0 ? `Delayed ${s.delay_minutes} min` : 'On Time'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

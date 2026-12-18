import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Clock, Filter, Train } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { StatusBadge } from '../components/StatusBadge';
import { SkeletonCard } from '../components/Skeleton';

export interface TrainClassOption {
  coachClass: '1A' | '2A' | '3A' | 'SL' | 'CC' | 'EC';
  totalSeats: number;
  occupiedSeats: number;
  availableSeats: number;
  fare: number;
}

export interface TrainSearchMatch {
  schedule_id: number;
  journey_date: string;
  departure_datetime: string;
  arrival_datetime: string;
  schedule_status: string;
  delay_minutes: number;
  train_id: number;
  train_number: string;
  train_name: string;
  train_type: string;
  from_station_id: number;
  from_code: string;
  from_name: string;
  to_station_id: number;
  to_code: string;
  to_name: string;
  distance_km: number;
  duration_minutes: number;
  classes: TrainClassOption[];
}

function formatTime(dt: string) {
  return new Date(dt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const from = searchParams.get('from') || 'NDLS';
  const to = searchParams.get('to') || 'HWH';
  const date = searchParams.get('date') || '';
  const coachClass = searchParams.get('coachClass') || '';

  const [sortBy, setSortBy] = useState<'departure' | 'duration' | 'fare'>('departure');
  const [typeFilter, setTypeFilter] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['train-search', from, to, date, coachClass],
    queryFn: async () => {
      const qs = new URLSearchParams({ from, to });
      if (date) qs.set('date', date);
      if (coachClass) qs.set('coachClass', coachClass);
      const res = await api.get<{ success: boolean; data: TrainSearchMatch[] }>(`/trains/search?${qs.toString()}`);
      return res.data.data;
    },
  });

  const trains = useMemo(() => {
    const list = (data || []).filter((t) => !typeFilter || t.train_type === typeFilter);
    return [...list].sort((a, b) => {
      if (sortBy === 'duration') return a.duration_minutes - b.duration_minutes;
      if (sortBy === 'fare') {
        const minA = Math.min(...a.classes.map((c) => c.fare), 999999);
        const minB = Math.min(...b.classes.map((c) => c.fare), 999999);
        return minA - minB;
      }
      return new Date(a.departure_datetime).getTime() - new Date(b.departure_datetime).getTime();
    });
  }, [data, sortBy, typeFilter]);

  const handleSelectClass = (train: TrainSearchMatch, cls: TrainClassOption) => {
    navigate('/book', {
      state: { train, selectedClass: cls },
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
      <Navbar />

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <div className="flex items-center gap-2 text-lg font-extrabold text-[#102A43]">
              <span className="font-mono text-[#2563EB]">{from}</span>
              <ArrowRight className="h-4 w-4 text-slate-400" />
              <span className="font-mono text-[#2563EB]">{to}</span>
              {date && <span className="ml-2 text-sm font-medium text-slate-500">• {date}</span>}
            </div>
            <p className="text-xs text-slate-500">
              {isLoading ? 'Searching live schedules...' : `${trains.length} scheduled train(s) found`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
              <Filter className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by train type"
                className="bg-transparent font-semibold text-[#102A43] focus:outline-none"
              >
                <option value="">All Train Types</option>
                <option value="RAJDHANI">Rajdhani</option>
                <option value="VANDE_BHARAT">Vande Bharat</option>
                <option value="SHATABDI">Shatabdi</option>
                <option value="SUPERFAST">Superfast</option>
                <option value="EXPRESS">Express</option>
              </select>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort trains"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#102A43] focus:outline-none"
            >
              <option value="departure">Sort: Departure</option>
              <option value="duration">Sort: Fastest</option>
              <option value="fare">Sort: Lowest Fare</option>
            </select>

            {date && (
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('date');
                  setSearchParams(next);
                }}
                className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100"
              >
                Show All Upcoming Dates
              </button>
            )}
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {isLoading && (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}

        {isError && (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#DC2626]" />
            <h3 className="mt-2 text-base font-bold text-[#102A43]">Unable to Search Trains</h3>
            <p className="mt-1 text-sm text-slate-600">{getApiErrorMessage(error)}</p>
          </div>
        )}

        {!isLoading && !isError && trains.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <Train className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-3 text-lg font-bold text-[#102A43]">No Trains Found for This Route &amp; Date</h3>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing the journey date filter to see all upcoming departures between {from} and {to}.
            </p>
            {date && (
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('date');
                  setSearchParams(next);
                }}
                className="mt-4 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                View All Upcoming Dates
              </button>
            )}
          </div>
        )}

        <div className="space-y-4">
          {trains.map((t) => (
            <div key={t.schedule_id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-[#102A43] px-2.5 py-1 font-mono text-xs font-bold text-white">
                      {t.train_number}
                    </span>
                    <h3 className="text-base font-extrabold text-[#102A43]">{t.train_name}</h3>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {t.train_type.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Journey Date: <span className="font-semibold text-[#172B4D]">{t.journey_date}</span> • Distance:{' '}
                    <span className="font-semibold text-[#172B4D]">{t.distance_km} km</span>
                  </p>
                </div>
                <StatusBadge status={t.schedule_status} />
              </div>

              <div className="mt-4 grid items-center gap-4 md:grid-cols-12">
                <div className="md:col-span-3">
                  <div className="text-xl font-extrabold text-[#102A43]">{formatTime(t.departure_datetime)}</div>
                  <div className="text-xs font-semibold text-[#2563EB]">{t.from_code} — {t.from_name}</div>
                </div>

                <div className="flex flex-col items-center md:col-span-2">
                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDuration(t.duration_minutes)}
                  </div>
                  <div className="my-1.5 h-[2px] w-full bg-slate-200" />
                  <span className="text-[11px] text-slate-400">{t.distance_km} km</span>
                </div>

                <div className="md:col-span-3">
                  <div className="text-xl font-extrabold text-[#102A43]">{formatTime(t.arrival_datetime)}</div>
                  <div className="text-xs font-semibold text-[#06B6D4]">{t.to_code} — {t.to_name}</div>
                </div>

                <div className="flex flex-wrap gap-2.5 md:col-span-4 md:justify-end">
                  {t.classes.map((cls) => (
                    <button
                      key={cls.coachClass}
                      type="button"
                      onClick={() => handleSelectClass(t, cls)}
                      className="min-w-[110px] rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-[#2563EB] hover:bg-blue-50/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#102A43]">{cls.coachClass}</span>
                        <span className="text-xs font-extrabold text-[#102A43]">₹{cls.fare}</span>
                      </div>
                      <div
                        className={`mt-1 text-xs font-bold ${
                          cls.availableSeats > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'
                        }`}
                      >
                        {cls.availableSeats > 0 ? `AVL ${cls.availableSeats}` : 'WAITLIST'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}

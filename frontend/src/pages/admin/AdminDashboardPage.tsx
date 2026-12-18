import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts';
import {
  Armchair,
  CheckCircle2,
  Clock,
  IndianRupee,
  Ticket,
  Train,
  Users,
  XCircle,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { SkeletonCard } from '../../components/Skeleton';

interface DashboardResponse {
  kpis: {
    total_trains: number;
    active_trains: number;
    total_passengers: number;
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    net_revenue: number;
    available_seats: number;
    waiting_list_count: number;
  };
  bookingTrends: Array<{ date: string; total_bookings: number; confirmed: number; cancelled: number; revenue: number }>;
  trainOccupancy: Array<{ train_number: string; train_name: string; total_seats: number; occupied_seats: number }>;
  paymentStats: Array<{ method: string; count: number; amount: number }>;
  revenueByTrain: Array<{ train_number: string; train_name: string; net_revenue: number; total_bookings: number }>;
}

const CHART_COLORS = ['#2563EB', '#06B6D4', '#16A34A', '#F59E0B', '#102A43'];

export function AdminDashboardPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: DashboardResponse }>('/admin/dashboard');
      return res.data.data;
    },
  });

  const kpis = data?.kpis;

  const cards = kpis
    ? [
        { label: 'Total Trains', value: kpis.total_trains, sub: `${kpis.active_trains} Active`, icon: Train, color: 'text-[#2563EB] bg-blue-50' },
        { label: 'Total Passengers', value: kpis.total_passengers, sub: 'Registered profiles', icon: Users, color: 'text-[#06B6D4] bg-cyan-50' },
        { label: 'Total Bookings', value: kpis.total_bookings, sub: 'All time reservations', icon: Ticket, color: 'text-[#102A43] bg-slate-100' },
        { label: 'Confirmed Bookings', value: kpis.confirmed_bookings, sub: 'Active confirmed', icon: CheckCircle2, color: 'text-[#16A34A] bg-emerald-50' },
        { label: 'Cancelled Bookings', value: kpis.cancelled_bookings, sub: 'Refunded / released', icon: XCircle, color: 'text-[#DC2626] bg-red-50' },
        { label: 'Net Revenue', value: `₹${Number(kpis.net_revenue || 0).toLocaleString()}`, sub: 'After refunds', icon: IndianRupee, color: 'text-[#16A34A] bg-emerald-50' },
        { label: 'Available Seats', value: kpis.available_seats, sub: 'Fleet-wide open seats', icon: Armchair, color: 'text-[#2563EB] bg-blue-50' },
        { label: 'Waiting List', value: kpis.waiting_list_count, sub: 'Queued passengers', icon: Clock, color: 'text-[#F59E0B] bg-amber-50' },
      ]
    : [];

  return (
    <AdminLayout
      title="Operations Dashboard"
      subtitle="Live railway telemetry, seat inventory, revenue metrics, and analytical trends directly from MariaDB/MySQL."
    >
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-[#DC2626]">
          {getApiErrorMessage(error)}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">{c.label}</span>
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${c.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#102A43]">{c.value}</div>
                  <div className="mt-1 text-xs text-slate-500">{c.sub}</div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {/* Revenue & Booking Trend */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#102A43]">Booking &amp; Revenue Trend</h3>
              <p className="mb-4 text-xs text-slate-500">Daily reservation volume and fare collection</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.bookingTrends || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="revenue" stroke="#2563EB" fill="#DBEAFE" name="Revenue (₹)" />
                    <Area type="monotone" dataKey="total_bookings" stroke="#06B6D4" fill="#CFFAFE" name="Bookings" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Train Occupancy */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#102A43]">Fleet Seat Capacity vs Occupied</h3>
              <p className="mb-4 text-xs text-slate-500">Active seat allocations per train</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.trainOccupancy || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="train_number" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="total_seats" fill="#CBD5E1" name="Total Seats" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="occupied_seats" fill="#2563EB" name="Occupied Seats" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Payment Method Mix */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#102A43]">Payment Method Distribution</h3>
              <p className="mb-4 text-xs text-slate-500">Successful transaction counts by channel</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data?.paymentStats || []}
                      dataKey="amount"
                      nameKey="method"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      label
                    >
                      {(data?.paymentStats || []).map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Net Revenue by Train */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#102A43]">Net Revenue by Train</h3>
              <p className="mb-4 text-xs text-slate-500">Derived from SQL view v_revenue_by_train</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.revenueByTrain || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="train_number" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="net_revenue" fill="#16A34A" name="Net Revenue (₹)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
}

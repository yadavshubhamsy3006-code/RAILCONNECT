import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { SkeletonTable } from '../../components/Skeleton';

interface ReportsData {
  revenueByTrain: Array<{
    train_number: string;
    train_name: string;
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    gross_revenue: number;
    total_refunds: number;
    net_revenue: number;
  }>;
  classDistribution: Array<{ coach_class: string; booking_count: number; total_fare: number }>;
  routeDemand: Array<{ corridor: string; trips: number; revenue: number }>;
  cancellationStats: { total_cancellations: number; total_charges: number; total_refunded: number };
}

export function AdminReportsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: ReportsData }>('/reports/summary');
      return res.data.data;
    },
  });

  return (
    <AdminLayout title="Analytical & DBMS Reports" subtitle="Aggregated operational analytics powered by SQL views and GROUP BY queries.">
      {isLoading || !data ? (
        <SkeletonTable />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#102A43]">Revenue by Travel Class</h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.classDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="coach_class" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="total_fare" fill="#2563EB" name="Fare Revenue (₹)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#102A43]">Top Route Corridors</h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.routeDemand}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="corridor" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="#06B6D4" name="Corridor Revenue (₹)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-extrabold text-[#102A43]">Train Financial Performance (v_revenue_by_train)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Train</th>
                    <th className="px-4 py-3">Bookings</th>
                    <th className="px-4 py-3">Confirmed</th>
                    <th className="px-4 py-3">Cancelled</th>
                    <th className="px-4 py-3">Gross</th>
                    <th className="px-4 py-3">Refunds</th>
                    <th className="px-4 py-3 text-right">Net Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.revenueByTrain.map((r) => (
                    <tr key={r.train_number}>
                      <td className="px-4 py-3 font-semibold text-[#102A43]">
                        <span className="font-mono text-[#2563EB]">{r.train_number}</span> {r.train_name}
                      </td>
                      <td className="px-4 py-3">{r.total_bookings}</td>
                      <td className="px-4 py-3 text-[#16A34A]">{r.confirmed_bookings}</td>
                      <td className="px-4 py-3 text-[#DC2626]">{r.cancelled_bookings}</td>
                      <td className="px-4 py-3 font-mono">₹{r.gross_revenue}</td>
                      <td className="px-4 py-3 font-mono text-[#DC2626]">₹{r.total_refunds}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#102A43]">₹{r.net_revenue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

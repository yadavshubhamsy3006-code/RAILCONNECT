import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpCircle, Search, XCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmModal } from '../../components/ConfirmModal';
import { SkeletonTable } from '../../components/Skeleton';
import { useToast } from '../../context/ToastContext';

export function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [cancelTarget, setCancelTarget] = useState<{ id: number; pnr: string } | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-bookings', search, status],
    queryFn: async () => {
      const qs = new URLSearchParams({ limit: '100' });
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      const res = await api.get<{
        success: boolean;
        data: Array<{
          id: number;
          pnr: string;
          booked_by_name: string;
          train_number: string;
          train_name: string;
          source_code: string;
          destination_code: string;
          journey_date: string;
          coach_class: string;
          booking_status: string;
          payment_status: string;
          total_fare: number;
          passenger_count: number;
        }>;
      }>(`/bookings?${qs.toString()}`);
      return res.data.data;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: number) =>
      api.post(`/bookings/${id}/cancel`, { reason: 'Cancelled by administrator' }),
    onSuccess: async () => {
      setCancelTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-waitlist'] });
      showToast({ type: 'success', title: 'Booking Cancelled & Waitlist Checked' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Cancellation failed', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Bookings Management" subtitle="Inspect all reservations, PNR statuses, and process cancellations.">
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PNR, passenger, or train..."
            className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium"
        >
          <option value="">All Statuses</option>
          <option value="CONFIRMED">CONFIRMED</option>
          <option value="WAITLISTED">WAITLISTED</option>
          <option value="PARTIAL">PARTIAL</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
      </div>

      {isLoading ? (
        <SkeletonTable />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">PNR</th>
                  <th className="px-4 py-3">Booked By</th>
                  <th className="px-4 py-3">Train &amp; Route</th>
                  <th className="px-4 py-3">Date / Class</th>
                  <th className="px-4 py-3">Fare</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{b.pnr}</td>
                    <td className="px-4 py-3 font-semibold text-[#102A43]">{b.booked_by_name}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-mono font-bold">{b.train_number}</span> ({b.source_code} → {b.destination_code})
                    </td>
                    <td className="px-4 py-3 text-xs">{b.journey_date} • {b.coach_class} ({b.passenger_count} pax)</td>
                    <td className="px-4 py-3 font-mono font-semibold">₹{b.total_fare}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.booking_status} /></td>
                    <td className="px-4 py-3 text-right">
                      {b.booking_status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget({ id: b.id, pnr: b.pnr })}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={`Cancel Booking ${cancelTarget?.pnr}?`}
        description="Releases seats, computes refund, and promotes waitlisted passengers transactionally."
        confirmLabel="Confirm Cancellation"
        loading={cancelMutation.isPending}
        onConfirm={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
      />
    </AdminLayout>
  );
}

export function AdminPaymentsPage() {
  const [method, setMethod] = useState('');
  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-payments', method],
    queryFn: async () => {
      const qs = method ? `?method=${method}` : '';
      const res = await api.get<{
        success: boolean;
        data: Array<{
          id: number;
          transaction_ref: string;
          pnr: string;
          passenger_user: string;
          amount: number;
          payment_method: string;
          payment_status: string;
          paid_at: string | null;
        }>;
      }>(`/payments${qs}`);
      return res.data.data;
    },
  });

  return (
    <AdminLayout title="Payment Transactions" subtitle="Track simulated UPI, Card, NetBanking, and Wallet transactions.">
      <div className="mb-5">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium">
          <option value="">All Payment Methods</option>
          <option value="UPI">UPI</option><option value="CARD">CARD</option>
          <option value="NETBANKING">NETBANKING</option><option value="WALLET">WALLET</option>
        </select>
      </div>
      {isLoading ? <SkeletonTable /> : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Transaction Ref</th>
                  <th className="px-4 py-3">PNR</th>
                  <th className="px-4 py-3">Passenger</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Paid At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#102A43]">{p.transaction_ref}</td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#2563EB]">{p.pnr}</td>
                    <td className="px-4 py-3">{p.passenger_user}</td>
                    <td className="px-4 py-3 font-semibold">{p.payment_method}</td>
                    <td className="px-4 py-3 font-mono font-bold">₹{p.amount}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.payment_status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500">{p.paid_at ? new Date(p.paid_at).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminCancellationsPage() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-cancellations'],
    queryFn: async () => {
      const res = await api.get<{
        success: boolean;
        data: Array<{
          id: number;
          pnr: string;
          train_number: string;
          cancelled_by_name: string;
          cancellation_charge: number;
          refund_amount: number;
          refund_status: string;
          reason: string;
          cancelled_at: string;
        }>;
      }>('/cancellations');
      return res.data.data;
    },
  });

  return (
    <AdminLayout title="Cancellations & Refunds" subtitle="Audit processed cancellations, charges, and refund disbursements.">
      {isLoading ? <SkeletonTable /> : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">PNR</th>
                  <th className="px-4 py-3">Train</th>
                  <th className="px-4 py-3">Cancelled By</th>
                  <th className="px-4 py-3">Charge</th>
                  <th className="px-4 py-3">Refund</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{c.pnr}</td>
                    <td className="px-4 py-3 font-mono">{c.train_number}</td>
                    <td className="px-4 py-3">{c.cancelled_by_name}</td>
                    <td className="px-4 py-3 font-mono text-[#DC2626]">₹{c.cancellation_charge}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#16A34A]">₹{c.refund_amount}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.refund_status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-600">{c.reason}</td>
                  </tr>
                ))}
                {data.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No cancellations recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminWaitlistPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-waitlist'],
    queryFn: async () => {
      const res = await api.get<{
        success: boolean;
        data: Array<{
          id: number;
          schedule_id: number;
          pnr: string;
          passenger_name: string;
          train_number: string;
          train_name: string;
          journey_date: string;
          coach_class: string;
          waitlist_position: number;
          status: string;
        }>;
      }>('/waitlist');
      return res.data.data;
    },
  });

  const promoteMutation = useMutation({
    mutationFn: async ({ scheduleId, coachClass }: { scheduleId: number; coachClass: string }) => {
      const res = await api.post<{ success: boolean; message: string }>(`/waitlist/${scheduleId}/promote`, { coachClass });
      return res.data;
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['admin-waitlist'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
      showToast({ type: 'info', title: 'Waitlist Check Complete', description: res.message });
    },
    onError: (err) => showToast({ type: 'error', title: 'Promotion failed', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Waiting List Queue" subtitle="Monitor FIFO waitlisted passengers and promote eligible entries when seats open.">
      {isLoading ? <SkeletonTable /> : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Pos</th>
                  <th className="px-4 py-3">PNR</th>
                  <th className="px-4 py-3">Passenger</th>
                  <th className="px-4 py-3">Train &amp; Date</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-mono font-bold">WL-{w.waitlist_position}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{w.pnr}</td>
                    <td className="px-4 py-3 font-semibold">{w.passenger_name}</td>
                    <td className="px-4 py-3 text-xs">{w.train_number} • {w.journey_date}</td>
                    <td className="px-4 py-3 font-mono">{w.coach_class}</td>
                    <td className="px-4 py-3"><StatusBadge status={w.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {w.status === 'WAITING' && (
                        <button
                          type="button"
                          onClick={() => promoteMutation.mutate({ scheduleId: w.schedule_id, coachClass: w.coach_class })}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#16A34A] hover:bg-emerald-100"
                        >
                          <ArrowUpCircle className="h-3.5 w-3.5" /> Promote Eligible
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {data.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Waitlist queue is currently empty.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminAuditLogsPage() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => {
      const res = await api.get<{
        success: boolean;
        data: Array<{
          id: number;
          action: string;
          entity_type: string;
          entity_id: string | null;
          details: string | null;
          actor_name: string | null;
          created_at: string;
        }>;
      }>('/admin/audit-logs?limit=100');
      return res.data.data;
    },
  });

  return (
    <AdminLayout title="System & Trigger Audit Logs" subtitle="Combined application and database trigger audit events.">
      {isLoading ? <SkeletonTable /> : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{new Date(a.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.action} /></td>
                    <td className="px-4 py-3 font-mono text-xs">{a.entity_type} #{a.entity_id ?? '—'}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{a.actor_name || 'DB Trigger / System'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

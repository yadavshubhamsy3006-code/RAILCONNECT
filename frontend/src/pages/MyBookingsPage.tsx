import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ticket, XCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmModal } from '../components/ConfirmModal';
import { SkeletonTable } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';

interface MyBookingRow {
  id: number;
  pnr: string;
  train_number: string;
  train_name: string;
  journey_date: string;
  source_code: string;
  destination_code: string;
  coach_class: string;
  booking_status: string;
  payment_status: string;
  total_fare: number;
  passenger_count: number;
}

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [cancelTarget, setCancelTarget] = useState<MyBookingRow | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: MyBookingRow[] }>('/bookings/my');
      return res.data.data;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (bookingId: number) => {
      const res = await api.post<{
        success: boolean;
        data: { refundAmount: number; cancellationCharge: number; promotedWaitlistCount: number };
      }>(`/bookings/${bookingId}/cancel`, { reason: 'Cancelled by passenger via portal' });
      return res.data.data;
    },
    onSuccess: async (res) => {
      setCancelTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['train-search'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      showToast({
        type: 'success',
        title: 'Ticket Cancelled & Refunded',
        description: `Refund ₹${res.refundAmount} processed. Waitlist promoted: ${res.promotedWaitlistCount}.`,
      });
    },
    onError: (err) => {
      showToast({ type: 'error', title: 'Cancellation failed', description: getApiErrorMessage(err) });
    },
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#102A43]">My Trips &amp; Reservations</h1>
            <p className="text-sm text-slate-500">Manage active bookings, check PNR status, or cancel eligible journeys.</p>
          </div>
          <Link to="/" className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
            + Book New Journey
          </Link>
        </div>

        {isLoading ? (
          <SkeletonTable />
        ) : data.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <Ticket className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-3 text-base font-bold text-[#102A43]">No Bookings Yet</h3>
            <p className="mt-1 text-sm text-slate-500">Search trains and complete a reservation to see your trips here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#2563EB]">PNR {b.pnr}</span>
                    <StatusBadge status={b.booking_status} />
                    <StatusBadge status={b.payment_status} />
                  </div>
                  <h3 className="mt-1.5 text-base font-extrabold text-[#102A43]">
                    {b.train_number} {b.train_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {b.source_code} → {b.destination_code} • {b.journey_date} • Class {b.coach_class} •{' '}
                    {b.passenger_count} passenger(s)
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Total Fare</div>
                    <div className="text-lg font-extrabold text-[#102A43]">₹{b.total_fare}</div>
                  </div>
                  {b.booking_status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(b)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                    >
                      <XCircle className="h-4 w-4" /> Cancel Ticket
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={`Cancel Booking ${cancelTarget?.pnr}?`}
        description="Cancelling releases your allocated seats back to inventory, calculates your refund automatically, and promotes eligible waitlisted passengers."
        confirmLabel="Confirm Cancellation"
        loading={cancelMutation.isPending}
        onConfirm={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
      />

      <Footer />
    </div>
  );
}

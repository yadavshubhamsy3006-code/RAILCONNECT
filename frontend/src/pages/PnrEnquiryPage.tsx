import { useState } from 'react';
import { Printer, Search, Ticket } from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { StatusBadge } from '../components/StatusBadge';

interface PnrDetails {
  pnr: string;
  booking_status: string;
  payment_status: string;
  total_fare: number;
  coach_class: string;
  journey_date: string;
  train_number: string;
  train_name: string;
  source_code: string;
  source_name: string;
  destination_code: string;
  destination_name: string;
  passengers: Array<{
    id: number;
    passenger_name: string;
    age: number;
    gender: string;
    passenger_status: string;
    coach_code: string | null;
    seat_number: number | null;
    berth_type: string | null;
    waitlist_number: number | null;
  }>;
  payment: { transaction_ref: string; payment_method: string; amount: number; payment_status: string } | null;
  cancellation: { refund_amount: number; cancellation_charge: number; reason: string } | null;
}

export function PnrEnquiryPage() {
  const [pnrInput, setPnrInput] = useState('8421950312');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<PnrDetails | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pnrInput.trim()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get<{ success: boolean; data: PnrDetails }>(`/bookings/pnr/${pnrInput.trim()}`);
      setResult(res.data.data);
    } catch (err) {
      setResult(null);
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="no-print rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#102A43]">PNR Status Enquiry</h1>
              <p className="text-xs text-slate-500">Enter a 10-digit PNR (e.g. 8421950312 or 7319402815) to inspect live status.</p>
            </div>
          </div>

          <form onSubmit={handleLookup} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={pnrInput}
              onChange={(e) => setPnrInput(e.target.value)}
              placeholder="Enter 10-digit PNR"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-sm font-semibold focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Check PNR'}
            </button>
          </form>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#DC2626]">
              {errorMsg}
            </div>
          )}
        </div>

        {result && (
          <div className="print-ticket mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-[#2563EB]">PNR {result.pnr}</span>
                <h2 className="text-lg font-extrabold text-[#102A43]">
                  {result.train_number} — {result.train_name}
                </h2>
                <p className="text-xs text-slate-500">
                  {result.source_code} ({result.source_name}) → {result.destination_code} ({result.destination_name}) •{' '}
                  {result.journey_date} • Class {result.coach_class}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={result.booking_status} />
                <StatusBadge status={result.payment_status} />
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print ml-2 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#102A43] hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2 pr-4">Passenger</th>
                    <th className="py-2 pr-4">Age / Gender</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Coach / Seat</th>
                    <th className="py-2">Berth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.passengers.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 font-semibold text-[#102A43]">{p.passenger_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{p.age} / {p.gender}</td>
                      <td className="py-3 pr-4"><StatusBadge status={p.passenger_status} /></td>
                      <td className="py-3 pr-4 font-mono font-bold text-[#102A43]">
                        {p.coach_code && p.seat_number
                          ? `${p.coach_code}-${p.seat_number}`
                          : p.waitlist_number
                            ? `WL-${p.waitlist_number}`
                            : '—'}
                      </td>
                      <td className="py-3 text-slate-600">{p.berth_type || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {result.cancellation && (
              <div className="mt-4 rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-xs text-cyan-900">
                Cancelled: Refund ₹{result.cancellation.refund_amount} (Cancellation Charge ₹{result.cancellation.cancellation_charge}) —{' '}
                {result.cancellation.reason}
              </div>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

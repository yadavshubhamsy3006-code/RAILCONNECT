import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../api/client';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { TrainClassOption, TrainSearchMatch } from './SearchResultsPage';

const bookingFormSchema = z.object({
  passengers: z
    .array(
      z.object({
        fullName: z.string().trim().min(2, 'Name must be at least 2 characters'),
        age: z.coerce.number().int().min(1, 'Valid age required').max(120),
        gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
        berthPreference: z.string().optional(),
        idProofType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID', 'DRIVING_LICENSE']).optional(),
        idProofNumber: z.string().optional(),
      })
    )
    .min(1)
    .max(6),
});

type BookingFormValues = z.infer<typeof bookingFormSchema>;

interface SeatItem {
  seat_id: number;
  seat_number: number;
  berth_type: string;
  coach_code: string;
  coach_class: string;
  is_available: number;
}

interface BookingResult {
  bookingId: number;
  pnr: string;
  bookingStatus: string;
  paymentStatus: string;
  transactionRef: string;
  totalFare: number;
  perPassengerFare: number;
  distanceKm: number;
  passengers: Array<{
    passengerName: string;
    status: string;
    coachCode: string | null;
    seatNumber: number | null;
    berthType: string | null;
    waitlistNumber: number | null;
    fare: number;
  }>;
}

export function BookingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const state = location.state as { train?: TrainSearchMatch; selectedClass?: TrainClassOption } | null;
  const train = state?.train;
  const selectedClass = state?.selectedClass;

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NETBANKING' | 'WALLET'>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingResult | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      passengers: [
        {
          fullName: user?.fullName || '',
          age: 28,
          gender: 'MALE',
          berthPreference: '',
          idProofType: 'AADHAAR',
          idProofNumber: '',
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'passengers' });
  const watchedPassengers = watch('passengers');

  const { data: availabilityData, isLoading: loadingSeats } = useQuery({
    queryKey: ['schedule-availability', train?.schedule_id, train?.from_station_id, train?.to_station_id],
    enabled: Boolean(train),
    queryFn: async () => {
      const res = await api.get<{
        success: boolean;
        data: { seats: SeatItem[]; routeStops: Array<{ station_code: string; station_name: string; stop_order: number; halt_minutes: number }> };
      }>(
        `/schedules/${train!.schedule_id}/availability?fromStationId=${train!.from_station_id}&toStationId=${train!.to_station_id}`
      );
      return res.data.data;
    },
  });

  useEffect(() => {
    setSelectedSeats([]);
  }, [selectedClass?.coachClass]);

  if (!train || !selectedClass) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
        <Navbar />
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
          <h2 className="text-xl font-bold text-[#102A43]">No Train Selected</h2>
          <p className="mt-2 text-sm text-slate-600">Search for a train and choose a travel class to start booking.</p>
          <Link to="/" className="mt-5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white">
            Back to Train Search
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const classSeats = (availabilityData?.seats || []).filter((s) => s.coach_class === selectedClass.coachClass);
  const availableCount = classSeats.filter((s) => s.is_available === 1).length;
  const passengerCount = watchedPassengers.length;
  const estimatedTotal = selectedClass.fare * passengerCount;

  const toggleSeat = (seatId: number) => {
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) return prev.filter((id) => id !== seatId);
      if (prev.length >= passengerCount) {
        return [...prev.slice(1), seatId];
      }
      return [...prev, seatId];
    });
  };

  const handleConfirmPayment = async () => {
    if (!user) {
      showToast({ type: 'info', title: 'Sign in required', description: 'Please sign in as a passenger to complete booking.' });
      navigate('/login');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ success: boolean; data: BookingResult }>('/bookings', {
        scheduleId: train.schedule_id,
        sourceStationId: train.from_station_id,
        destinationStationId: train.to_station_id,
        coachClass: selectedClass.coachClass,
        paymentMethod,
        preferredSeatIds: selectedSeats,
        passengers: watchedPassengers,
      });

      setConfirmation(res.data.data);
      setStep(6);
      await queryClient.invalidateQueries({ queryKey: ['train-search'] });
      await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      showToast({
        type: 'success',
        title: `Booking ${res.data.data.bookingStatus}`,
        description: `PNR ${res.data.data.pnr} generated successfully.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Booking failed',
        description: getApiErrorMessage(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = ['Train', 'Passengers', 'Seats', 'Summary', 'Payment', 'Ticket'];

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="no-print mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#102A43]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Results
        </button>

        {/* Stepper */}
        <div className="no-print mb-6 grid grid-cols-6 gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          {stepLabels.map((label, idx) => {
            const num = (idx + 1) as 1 | 2 | 3 | 4 | 5 | 6;
            const active = step === num;
            const done = step > num;
            return (
              <div
                key={label}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : done
                      ? 'bg-emerald-50 text-[#16A34A]'
                      : 'text-slate-400'
                }`}
              >
                <span>{num}.</span>
                <span className="hidden sm:inline">{label}</span>
              </div>
            );
          })}
        </div>

        {/* Step 1: Train Selection & Route Stops */}
        {step === 1 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-extrabold text-[#102A43]">Step 1: Verify Train &amp; Journey Segment</h2>
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#2563EB]">{train.train_number}</span>
                  <h3 className="text-base font-bold text-[#102A43]">{train.train_name}</h3>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-500">Selected Class</div>
                  <div className="font-mono text-sm font-extrabold text-[#102A43]">
                    {selectedClass.coachClass} • ₹{selectedClass.fare} / passenger
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-6 text-sm text-slate-600">
                <span>
                  From: <strong className="text-[#102A43]">{train.from_code} ({train.from_name})</strong>
                </span>
                <span>
                  To: <strong className="text-[#102A43]">{train.to_code} ({train.to_name})</strong>
                </span>
                <span>
                  Date: <strong className="text-[#102A43]">{train.journey_date}</strong>
                </span>
              </div>
            </div>

            {availabilityData?.routeStops && availabilityData.routeStops.length > 0 && (
              <div className="mt-5">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Ordered Route Stops</h4>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {availabilityData.routeStops.map((st, idx) => (
                    <div key={st.station_code} className="flex items-center gap-2">
                      <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#102A43]">
                        {idx + 1}. {st.station_code} ({st.station_name})
                      </span>
                      {idx < availabilityData.routeStops.length - 1 && <span className="text-slate-400">→</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
              >
                Continue to Passenger Details
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Passenger Information */}
        {step === 2 && (
          <form
            onSubmit={handleSubmit(() => setStep(3))}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#102A43]">Step 2: Passenger Information</h2>
              {fields.length < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    append({ fullName: '', age: 25, gender: 'MALE', berthPreference: '', idProofType: 'AADHAAR', idProofNumber: '' })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#2563EB] hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Passenger
                </button>
              )}
            </div>

            <div className="mt-5 space-y-4">
              {fields.map((field, index) => (
                <div key={field.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#102A43]">
                      <UserPlus className="h-3.5 w-3.5 text-[#2563EB]" /> Passenger {index + 1}
                    </span>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Full Name</label>
                      <input
                        {...register(`passengers.${index}.fullName`)}
                        placeholder="Passenger full name"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                      />
                      {errors.passengers?.[index]?.fullName && (
                        <p className="mt-1 text-xs text-[#DC2626]">{errors.passengers[index]?.fullName?.message}</p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Age</label>
                      <input
                        type="number"
                        {...register(`passengers.${index}.age`)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Gender</label>
                      <select
                        {...register(`passengers.${index}.gender`)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Berth Preference</label>
                      <select
                        {...register(`passengers.${index}.berthPreference`)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="">No Preference</option>
                        <option value="LOWER">Lower</option>
                        <option value="MIDDLE">Middle</option>
                        <option value="UPPER">Upper</option>
                        <option value="SIDE_LOWER">Side Lower</option>
                        <option value="WINDOW">Window</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">ID Proof Type</label>
                      <select
                        {...register(`passengers.${index}.idProofType`)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="AADHAAR">Aadhaar</option>
                        <option value="PAN">PAN</option>
                        <option value="PASSPORT">Passport</option>
                        <option value="VOTER_ID">Voter ID</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">ID Number (Optional)</label>
                      <input
                        {...register(`passengers.${index}.idProofNumber`)}
                        placeholder="e.g. XXXX-XXXX-1234"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700"
              >
                Back
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
              >
                Check Live Seat Availability
              </button>
            </div>
          </form>
        )}

        {/* Step 3: Seat Availability */}
        {step === 3 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#102A43]">
                  Step 3: Live Seat Availability ({selectedClass.coachClass})
                </h2>
                <p className="text-xs text-slate-500">
                  {availableCount} seat(s) open for segment {train.from_code} → {train.to_code}. Optionally pick up to{' '}
                  {passengerCount} seat(s) or leave blank for automatic allocation.
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A34A]">
                Selected: {selectedSeats.length}/{passengerCount}
              </span>
            </div>

            {loadingSeats ? (
              <p className="mt-6 text-sm text-slate-500">Loading coach seat map...</p>
            ) : (
              <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8">
                {classSeats.map((seat) => {
                  const isAvailable = seat.is_available === 1;
                  const isSelected = selectedSeats.includes(seat.seat_id);
                  return (
                    <button
                      key={seat.seat_id}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => toggleSeat(seat.seat_id)}
                      className={`rounded-xl border p-2 text-center transition ${
                        !isAvailable
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                          : isSelected
                            ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                            : 'border-emerald-200 bg-emerald-50/60 text-[#102A43] hover:border-[#2563EB]'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold">
                        {seat.coach_code}-{seat.seat_number}
                      </div>
                      <div className="text-[10px] opacity-80">{seat.berth_type.replace('_', ' ')}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {availableCount < passengerCount && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
                Available seats ({availableCount}) are fewer than passengers ({passengerCount}). Excess passengers will be
                automatically queued in the Waitlist with instant promotion priority on cancellation.
              </div>
            )}

            <div className="mt-6 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
              >
                Review Fare Summary
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Fare Summary */}
        {step === 4 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-extrabold text-[#102A43]">Step 4: Fare Summary</h2>
            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
              <div className="flex justify-between p-4 text-sm">
                <span className="text-slate-600">Train &amp; Class</span>
                <span className="font-bold text-[#102A43]">
                  {train.train_number} {train.train_name} ({selectedClass.coachClass})
                </span>
              </div>
              <div className="flex justify-between p-4 text-sm">
                <span className="text-slate-600">Journey Segment</span>
                <span className="font-semibold text-[#102A43]">
                  {train.from_code} → {train.to_code} ({train.distance_km} km)
                </span>
              </div>
              <div className="flex justify-between p-4 text-sm">
                <span className="text-slate-600">Passengers ({passengerCount} × ₹{selectedClass.fare})</span>
                <span className="font-semibold text-[#102A43]">₹{estimatedTotal}</span>
              </div>
              <div className="flex justify-between bg-slate-50 p-4 text-base font-extrabold text-[#102A43]">
                <span>Total Payable Fare</span>
                <span className="text-[#2563EB]">₹{estimatedTotal}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(5)}
                className="rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
              >
                Proceed to Payment
              </button>
            </div>
          </div>
        )}

        {/* Step 5: Simulated Payment */}
        {step === 5 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-extrabold text-[#102A43]">Step 5: Simulated Payment Gateway</h2>
            <p className="mt-1 text-xs text-slate-500">
              Academic simulation — executes a real ACID transaction in MariaDB/MySQL, locks seats, and records payment.
            </p>

            {!user && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                Please sign in before confirming payment.{' '}
                <Link to="/login" className="underline">
                  Sign in here
                </Link>
              </div>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              {(['UPI', 'CARD', 'NETBANKING', 'WALLET'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-bold transition ${
                    paymentMethod === method
                      ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <CreditCard className="h-5 w-5" />
                  {method}
                </button>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between rounded-xl bg-[#102A43] p-4 text-white">
              <div>
                <div className="text-xs text-slate-300">Amount Due</div>
                <div className="text-2xl font-extrabold">₹{estimatedTotal}</div>
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> Transactional Seat Lock Ready
              </div>
            </div>

            <div className="mt-6 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(4)}
                disabled={submitting}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmPayment}
                className="rounded-xl bg-[#16A34A] px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? 'Confirming Reservation...' : `Pay ₹${estimatedTotal} & Confirm Ticket`}
              </button>
            </div>
          </div>
        )}

        {/* Step 6: Ticket Confirmation */}
        {step === 6 && confirmation && (
          <div className="print-ticket rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-9 w-9 text-[#16A34A]" />
                <div>
                  <h2 className="text-xl font-extrabold text-[#102A43]">E-Ticket Reservation Summary</h2>
                  <p className="text-xs text-slate-500">Transaction Ref: {confirmation.transactionRef}</p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold uppercase text-slate-500">PNR Number</div>
                <div className="font-mono text-2xl font-extrabold tracking-wider text-[#2563EB]">
                  {confirmation.pnr}
                </div>
                <div className="mt-1 flex justify-end gap-2">
                  <StatusBadge status={confirmation.bookingStatus} />
                  <StatusBadge status={confirmation.paymentStatus} />
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
              <div>
                <div className="text-xs text-slate-500">Train</div>
                <div className="font-bold text-[#102A43]">
                  {train.train_number} {train.train_name}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Route</div>
                <div className="font-bold text-[#102A43]">
                  {train.from_code} → {train.to_code} ({confirmation.distanceKm} km)
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Journey Date &amp; Class</div>
                <div className="font-bold text-[#102A43]">
                  {train.journey_date} • {selectedClass.coachClass}
                </div>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Passenger</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Coach / Seat</th>
                    <th className="py-2.5 pr-4">Berth</th>
                    <th className="py-2.5 text-right">Fare</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {confirmation.passengers.map((p, i) => (
                    <tr key={i}>
                      <td className="py-3 pr-4 font-semibold text-[#102A43]">{p.passengerName}</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="py-3 pr-4 font-mono font-bold text-[#102A43]">
                        {p.coachCode && p.seatNumber ? `${p.coachCode}-${p.seatNumber}` : `WL-${p.waitlistNumber}`}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{p.berthType || 'Waitlisted'}</td>
                      <td className="py-3 text-right font-semibold text-[#102A43]">₹{p.fare}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="no-print mt-8 flex flex-wrap justify-between gap-3">
              <div className="flex gap-2.5">
                <Link
                  to="/my-bookings"
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-[#102A43] hover:bg-slate-50"
                >
                  View My Trips
                </Link>
                <Link
                  to="/"
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-[#102A43] hover:bg-slate-50"
                >
                  Book Another Ticket
                </Link>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#102A43] px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
              >
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

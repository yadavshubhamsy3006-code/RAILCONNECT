import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';

interface CoachRow {
  id: number;
  train_id: number;
  train_number: string;
  train_name: string;
  coach_code: string;
  coach_class: '1A' | '2A' | '3A' | 'SL' | 'CC' | 'EC';
  total_seats: number;
  active_seats: number;
  fare_multiplier: number;
  position_order: number;
}

interface SeatRow {
  id: number;
  seat_number: number;
  berth_type: string;
  is_active: number;
  coach_code: string;
  coach_class: string;
}

export function AdminCoachesSeatsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [selectedCoachId, setSelectedCoachId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    trainId: 1,
    coachCode: 'B2',
    coachClass: '3A' as CoachRow['coach_class'],
    totalSeats: 24,
    fareMultiplier: 1.25,
    positionOrder: 5,
  });

  const { data: coaches = [] } = useQuery({
    queryKey: ['admin-coaches'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: CoachRow[] }>('/coaches');
      return res.data.data;
    },
  });

  const { data: trains = [] } = useQuery({
    queryKey: ['trains-select'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: Array<{ id: number; train_number: string; train_name: string }> }>('/trains?limit=100');
      return res.data.data;
    },
  });

  const { data: seats = [] } = useQuery({
    queryKey: ['admin-seats', selectedCoachId],
    enabled: Boolean(selectedCoachId),
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: SeatRow[] }>(`/seats?coachId=${selectedCoachId}`);
      return res.data.data;
    },
  });

  const createCoach = useMutation({
    mutationFn: async () => api.post('/coaches', form),
    onSuccess: async () => {
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-coaches'] });
      showToast({ type: 'success', title: 'Coach & Seats Auto-Generated in Database' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Failed', description: getApiErrorMessage(err) }),
  });

  const deleteCoach = useMutation({
    mutationFn: async (id: number) => api.delete(`/coaches/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-coaches'] });
      showToast({ type: 'success', title: 'Coach Deleted' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Delete failed', description: getApiErrorMessage(err) }),
  });

  const toggleSeat = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) =>
      api.patch(`/seats/${id}`, { isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-seats', selectedCoachId] });
      await queryClient.invalidateQueries({ queryKey: ['admin-coaches'] });
    },
    onError: (err) => showToast({ type: 'error', title: 'Seat update failed', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Coaches & Seat Inventory" subtitle="Adding a coach automatically provisions relational seat rows; click a coach to toggle seats.">
      <div className="mb-5 flex justify-end">
        <button
          type="button"
          onClick={() => {
            setForm({ ...form, trainId: trains[0]?.id || 1 });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Coach
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Train</th>
                  <th className="px-4 py-3">Coach</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Mult</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coaches.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedCoachId(c.id)}
                    className={`cursor-pointer hover:bg-blue-50/40 ${selectedCoachId === c.id ? 'bg-blue-50/70' : ''}`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#102A43]">{c.train_number}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{c.coach_code}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.coach_class} /></td>
                    <td className="px-4 py-3 text-xs">{c.active_seats}/{c.total_seats}</td>
                    <td className="px-4 py-3 font-mono text-xs">{c.fare_multiplier}x</td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => deleteCoach.mutate(c.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h3 className="text-sm font-extrabold text-[#102A43]">Seat Map Inspector</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {selectedCoachId ? 'Click any seat to toggle maintenance/active status.' : 'Select a coach on the left to inspect its seats.'}
          </p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {seats.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleSeat.mutate({ id: s.id, isActive: !s.is_active })}
                className={`rounded-xl border p-2 text-center text-xs transition ${
                  s.is_active
                    ? 'border-emerald-200 bg-emerald-50 text-[#102A43]'
                    : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                }`}
              >
                <div className="font-mono font-bold">#{s.seat_number}</div>
                <div className="text-[10px]">{s.berth_type}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#102A43]">Add Coach to Train</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Train</label>
                <select value={form.trainId} onChange={(e) => setForm({ ...form, trainId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                  {trains.map((t) => <option key={t.id} value={t.id}>{t.train_number} — {t.train_name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Coach Code</label>
                  <input value={form.coachCode} onChange={(e) => setForm({ ...form, coachCode: e.target.value.toUpperCase() })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Class</label>
                  <select value={form.coachClass} onChange={(e) => setForm({ ...form, coachClass: e.target.value as CoachRow['coach_class'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                    <option value="1A">1A</option><option value="2A">2A</option><option value="3A">3A</option>
                    <option value="SL">SL</option><option value="CC">CC</option><option value="EC">EC</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Seats</label>
                  <input type="number" value={form.totalSeats} onChange={(e) => setForm({ ...form, totalSeats: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Fare Mult</label>
                  <input type="number" step="0.05" value={form.fareMultiplier} onChange={(e) => setForm({ ...form, fareMultiplier: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Order</label>
                  <input type="number" value={form.positionOrder} onChange={(e) => setForm({ ...form, positionOrder: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
                <button type="button" onClick={() => createCoach.mutate()} disabled={createCoach.isPending} className="rounded-xl bg-[#2563EB] px-5 py-2 font-bold text-white">
                  {createCoach.isPending ? 'Generating...' : 'Create Coach'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmModal } from '../../components/ConfirmModal';
import { SkeletonTable } from '../../components/Skeleton';
import { useToast } from '../../context/ToastContext';

interface ScheduleRow {
  id: number;
  train_id: number;
  route_id: number;
  journey_date: string;
  departure_datetime: string;
  arrival_datetime: string;
  schedule_status: 'SCHEDULED' | 'DELAYED' | 'DEPARTED' | 'COMPLETED' | 'CANCELLED';
  delay_minutes: number;
  train_number: string;
  train_name: string;
  route_code: string;
  origin_code: string;
  destination_code: string;
}

export function AdminSchedulesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduleRow | null>(null);

  const [form, setForm] = useState({
    trainId: 1,
    routeId: 1,
    journeyDate: new Date().toISOString().slice(0, 10),
    departureDatetime: `${new Date().toISOString().slice(0, 10)} 08:00:00`,
    arrivalDatetime: `${new Date().toISOString().slice(0, 10)} 20:00:00`,
    scheduleStatus: 'SCHEDULED' as ScheduleRow['schedule_status'],
    delayMinutes: 0,
  });

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ['admin-schedules'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: ScheduleRow[] }>('/schedules');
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

  const { data: routes = [] } = useQuery({
    queryKey: ['routes-select'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: Array<{ id: number; route_code: string; route_name: string }> }>('/routes');
      return res.data.data;
    },
  });

  const openCreate = () => {
    setEditing(null);
    const d = new Date().toISOString().slice(0, 10);
    setForm({
      trainId: trains[0]?.id || 1,
      routeId: routes[0]?.id || 1,
      journeyDate: d,
      departureDatetime: `${d} 08:00:00`,
      arrivalDatetime: `${d} 20:00:00`,
      scheduleStatus: 'SCHEDULED',
      delayMinutes: 0,
    });
    setModalOpen(true);
  };

  const openEdit = (s: ScheduleRow) => {
    setEditing(s);
    const padFmt = (dt: string) => new Date(dt).toISOString().slice(0, 19).replace('T', ' ');
    setForm({
      trainId: s.train_id,
      routeId: s.route_id,
      journeyDate: s.journey_date,
      departureDatetime: padFmt(s.departure_datetime),
      arrivalDatetime: padFmt(s.arrival_datetime),
      scheduleStatus: s.schedule_status,
      delayMinutes: s.delay_minutes,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) await api.put(`/schedules/${editing.id}`, form);
      else await api.post('/schedules', form);
    },
    onSuccess: async () => {
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
      await queryClient.invalidateQueries({ queryKey: ['train-search'] });
      showToast({ type: 'success', title: editing ? 'Schedule Updated' : 'Schedule Added' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Save failed', description: getApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/schedules/${id}`),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-schedules'] });
      showToast({ type: 'success', title: 'Schedule Deleted' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Delete failed', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Schedule Management" subtitle="Assign trains to routes by journey date and update running statuses.">
      <div className="mb-5 flex justify-end">
        <button type="button" onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
          <Plus className="h-4 w-4" /> Add Schedule
        </button>
      </div>

      {isLoading ? (
        <SkeletonTable />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Train</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Departure</th>
                  <th className="px-4 py-3">Delay</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold">{s.journey_date}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-bold text-[#2563EB]">{s.train_number}</span>{' '}
                      <span className="font-semibold text-[#102A43]">{s.train_name}</span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                      {s.route_code} ({s.origin_code} → {s.destination_code})
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{new Date(s.departure_datetime).toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs">{s.delay_minutes} min</td>
                    <td className="px-4 py-3"><StatusBadge status={s.schedule_status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => openEdit(s)} className="mr-1.5 rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(s)} className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#DC2626]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#102A43]">{editing ? 'Edit Schedule' : 'Add Schedule'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Train</label>
                <select value={form.trainId} onChange={(e) => setForm({ ...form, trainId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                  {trains.map((t) => <option key={t.id} value={t.id}>{t.train_number} — {t.train_name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Route</label>
                <select value={form.routeId} onChange={(e) => setForm({ ...form, routeId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                  {routes.map((r) => <option key={r.id} value={r.id}>{r.route_code} — {r.route_name}</option>)}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Journey Date</label>
                  <input type="date" value={form.journeyDate} onChange={(e) => setForm({ ...form, journeyDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
                  <select value={form.scheduleStatus} onChange={(e) => setForm({ ...form, scheduleStatus: e.target.value as ScheduleRow['schedule_status'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                    <option value="SCHEDULED">SCHEDULED</option>
                    <option value="DELAYED">DELAYED</option>
                    <option value="DEPARTED">DEPARTED</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Departure (YYYY-MM-DD HH:MM:SS)</label>
                  <input value={form.departureDatetime} onChange={(e) => setForm({ ...form, departureDatetime: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Arrival (YYYY-MM-DD HH:MM:SS)</label>
                  <input value={form.arrivalDatetime} onChange={(e) => setForm({ ...form, arrivalDatetime: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Delay Minutes</label>
                <input type="number" value={form.delayMinutes} onChange={(e) => setForm({ ...form, delayMinutes: Number(e.target.value) })} className="w-32 rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
                <button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-xl bg-[#2563EB] px-5 py-2 font-bold text-white">
                  {saveMutation.isPending ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Schedule?"
        description="Schedules without active bookings can be deleted."
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}

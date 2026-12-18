import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmModal } from '../../components/ConfirmModal';
import { SkeletonTable } from '../../components/Skeleton';
import { useToast } from '../../context/ToastContext';

interface StationRow {
  id: number;
  station_code: string;
  station_name: string;
  city: string;
  state: string;
  zone: string;
  platforms_count: number;
  is_active: number;
}

const stationSchema = z.object({
  stationCode: z.string().trim().min(2).max(12),
  stationName: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  zone: z.string().trim().min(1).max(32),
  platformsCount: z.coerce.number().int().min(1).max(40),
  isActive: z.boolean(),
});

type StationForm = z.infer<typeof stationSchema>;

export function AdminStationsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StationRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StationRow | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-stations', search],
    queryFn: async () => {
      const qs = search ? `?search=${encodeURIComponent(search)}&limit=100` : '?limit=100';
      const res = await api.get<{ success: boolean; data: StationRow[] }>(`/stations${qs}`);
      return res.data.data;
    },
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<StationForm>({
    resolver: zodResolver(stationSchema),
    defaultValues: { stationCode: '', stationName: '', city: '', state: '', zone: 'NR', platformsCount: 4, isActive: true },
  });

  const openCreate = () => {
    setEditing(null);
    reset({ stationCode: '', stationName: '', city: '', state: '', zone: 'NR', platformsCount: 4, isActive: true });
    setModalOpen(true);
  };

  const openEdit = (s: StationRow) => {
    setEditing(s);
    reset({
      stationCode: s.station_code,
      stationName: s.station_name,
      city: s.city,
      state: s.state,
      zone: s.zone,
      platformsCount: s.platforms_count,
      isActive: Boolean(s.is_active),
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (d: StationForm) => {
      if (editing) await api.put(`/stations/${editing.id}`, d);
      else await api.post('/stations', d);
    },
    onSuccess: async () => {
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-stations'] });
      await queryClient.invalidateQueries({ queryKey: ['stations-public'] });
      showToast({ type: 'success', title: editing ? 'Station Updated' : 'Station Added' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Save failed', description: getApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/stations/${id}`),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-stations'] });
      showToast({ type: 'success', title: 'Station Deleted' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Delete blocked', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Station Network" subtitle="Manage railway stations, zones, and platform counts.">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search station code or city..."
            className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Station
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
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Station Name</th>
                  <th className="px-4 py-3">City / State</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3">Platforms</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{s.station_code}</td>
                    <td className="px-4 py-3 font-semibold text-[#102A43]">{s.station_name}</td>
                    <td className="px-4 py-3 text-slate-600">{s.city}, {s.state}</td>
                    <td className="px-4 py-3 font-mono text-xs">{s.zone}</td>
                    <td className="px-4 py-3">{s.platforms_count}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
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
              <h3 className="text-base font-extrabold text-[#102A43]">{editing ? 'Edit Station' : 'Add Station'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Station Code</label>
                  <input {...register('stationCode')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase" />
                  {errors.stationCode && <p className="mt-1 text-xs text-[#DC2626]">{errors.stationCode.message}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Railway Zone</label>
                  <input {...register('zone')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Station Name</label>
                <input {...register('stationName')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">City</label>
                  <input {...register('city')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">State</label>
                  <input {...register('state')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Platforms</label>
                  <input type="number" {...register('platformsCount')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" {...register('isActive')} /> Station is active
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={saveMutation.isPending} className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-bold text-white">
                  {saveMutation.isPending ? 'Saving...' : 'Save Station'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.station_code}?`}
        description="Stations referenced by routes or bookings cannot be deleted due to foreign key constraints."
        confirmLabel="Delete Station"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}

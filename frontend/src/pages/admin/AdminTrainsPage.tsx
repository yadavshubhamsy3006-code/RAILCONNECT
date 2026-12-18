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

interface TrainRow {
  id: number;
  train_number: string;
  train_name: string;
  train_type: 'EXPRESS' | 'SUPERFAST' | 'RAJDHANI' | 'SHATABDI' | 'INTERCITY' | 'VANDE_BHARAT';
  base_fare_per_km: number;
  running_days: string;
  status: 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';
  coach_count: number;
  total_seats: number;
}

const trainSchema = z.object({
  trainNumber: z.string().trim().min(3, 'Train number required').max(16),
  trainName: z.string().trim().min(2, 'Train name required').max(140),
  trainType: z.enum(['EXPRESS', 'SUPERFAST', 'RAJDHANI', 'SHATABDI', 'INTERCITY', 'VANDE_BHARAT']),
  baseFarePerKm: z.coerce.number().positive('Fare must be positive'),
  runningDays: z.string().trim().min(3),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']),
});

type TrainForm = z.infer<typeof trainSchema>;

export function AdminTrainsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TrainRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TrainRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-trains', search, statusFilter, page],
    queryFn: async () => {
      const qs = new URLSearchParams({ page: String(page), limit: '10' });
      if (search) qs.set('search', search);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await api.get<{
        success: boolean;
        data: TrainRow[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/trains?${qs.toString()}`);
      return res.data;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TrainForm>({
    resolver: zodResolver(trainSchema),
    defaultValues: {
      trainNumber: '',
      trainName: '',
      trainType: 'SUPERFAST',
      baseFarePerKm: 1.5,
      runningDays: 'MON,TUE,WED,THU,FRI,SAT,SUN',
      status: 'ACTIVE',
    },
  });

  const openCreate = () => {
    setEditing(null);
    reset({
      trainNumber: '',
      trainName: '',
      trainType: 'SUPERFAST',
      baseFarePerKm: 1.5,
      runningDays: 'MON,TUE,WED,THU,FRI,SAT,SUN',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEdit = (t: TrainRow) => {
    setEditing(t);
    reset({
      trainNumber: t.train_number,
      trainName: t.train_name,
      trainType: t.train_type,
      baseFarePerKm: Number(t.base_fare_per_km),
      runningDays: t.running_days,
      status: t.status,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (form: TrainForm) => {
      if (editing) {
        await api.put(`/trains/${editing.id}`, form);
      } else {
        await api.post('/trains', form);
      }
    },
    onSuccess: async () => {
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-trains'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      showToast({
        type: 'success',
        title: editing ? 'Train Updated in MariaDB/MySQL' : 'Train Added to MariaDB/MySQL',
      });
    },
    onError: (err) => {
      showToast({ type: 'error', title: 'Save failed', description: getApiErrorMessage(err) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/trains/${id}`);
    },
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-trains'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      showToast({ type: 'success', title: 'Train Deleted' });
    },
    onError: (err) => {
      showToast({ type: 'error', title: 'Cannot delete train', description: getApiErrorMessage(err) });
    },
  });

  return (
    <AdminLayout title="Train Fleet Management" subtitle="Create, edit, and manage railway trains synced with the relational database.">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search train number or name..."
              className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium focus:border-[#2563EB] focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Train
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
                  <th className="px-4 py-3">Number</th>
                  <th className="px-4 py-3">Train Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Base Fare/km</th>
                  <th className="px-4 py-3">Coaches / Seats</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.data || []).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{t.train_number}</td>
                    <td className="px-4 py-3 font-semibold text-[#102A43]">{t.train_name}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-600">{t.train_type}</td>
                    <td className="px-4 py-3 font-mono">₹{t.base_fare_per_km}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {t.coach_count} coaches / {t.total_seats} seats
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        aria-label={`Edit ${t.train_name}`}
                        className="mr-1.5 rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        aria-label={`Delete ${t.train_name}`}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {(data?.data || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                      No trains match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {data?.pagination && data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} trains)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#102A43]">{editing ? 'Edit Train' : 'Add New Train'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Train Number</label>
                  <input {...register('trainNumber')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                  {errors.trainNumber && <p className="mt-1 text-xs text-[#DC2626]">{errors.trainNumber.message}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Train Type</label>
                  <select {...register('trainType')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                    <option value="RAJDHANI">RAJDHANI</option>
                    <option value="VANDE_BHARAT">VANDE_BHARAT</option>
                    <option value="SHATABDI">SHATABDI</option>
                    <option value="SUPERFAST">SUPERFAST</option>
                    <option value="EXPRESS">EXPRESS</option>
                    <option value="INTERCITY">INTERCITY</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Train Name</label>
                <input {...register('trainName')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                {errors.trainName && <p className="mt-1 text-xs text-[#DC2626]">{errors.trainName.message}</p>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Base Fare / km (₹)</label>
                  <input type="number" step="0.05" {...register('baseFarePerKm')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
                  <select {...register('status')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Running Days</label>
                <input {...register('runningDays')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saveMutation.isPending ? 'Saving...' : 'Save Train'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete Train ${deleteTarget?.train_number}?`}
        description="Eligible trains without dependent schedules or reservations will be permanently deleted from the database."
        confirmLabel="Delete Train"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}

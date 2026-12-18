import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { ConfirmModal } from '../../components/ConfirmModal';
import { SkeletonTable } from '../../components/Skeleton';
import { useToast } from '../../context/ToastContext';

interface PassengerRow {
  id: number;
  full_name: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  email: string | null;
  phone: string | null;
  id_proof_type: 'AADHAAR' | 'PAN' | 'PASSPORT' | 'VOTER_ID' | 'DRIVING_LICENSE' | null;
  id_proof_number: string | null;
}

export function AdminPassengersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PassengerRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PassengerRow | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    age: 25,
    gender: 'MALE' as 'MALE' | 'FEMALE' | 'OTHER',
    email: '',
    phone: '',
    idProofType: 'AADHAAR' as NonNullable<PassengerRow['id_proof_type']>,
    idProofNumber: '',
  });

  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-passengers', search],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: PassengerRow[] }>(
        `/passengers?search=${encodeURIComponent(search)}&limit=100`
      );
      return res.data.data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) await api.put(`/passengers/${editing.id}`, form);
      else await api.post('/passengers', form);
    },
    onSuccess: async () => {
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-passengers'] });
      showToast({ type: 'success', title: editing ? 'Passenger Updated' : 'Passenger Created' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Save failed', description: getApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/passengers/${id}`),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-passengers'] });
      showToast({ type: 'success', title: 'Passenger Deleted' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Delete failed', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Passenger Directory" subtitle="Inspect, create, update, and manage passenger records.">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or phone..."
            className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ fullName: '', age: 25, gender: 'MALE', email: '', phone: '', idProofType: 'AADHAAR', idProofNumber: '' });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Passenger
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
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Age / Gender</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">ID Proof</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-[#102A43]">{p.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{p.age} / {p.gender}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.email || '—'} • {p.phone || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {p.id_proof_type ? `${p.id_proof_type}: ${p.id_proof_number || ''}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(p);
                          setForm({
                            fullName: p.full_name,
                            age: p.age,
                            gender: p.gender,
                            email: p.email || '',
                            phone: p.phone || '',
                            idProofType: p.id_proof_type || 'AADHAAR',
                            idProofNumber: p.id_proof_number || '',
                          });
                          setModalOpen(true);
                        }}
                        className="mr-1.5 rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(p)} className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#DC2626]">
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
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#102A43]">{editing ? 'Edit Passenger' : 'Add Passenger'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Full Name" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <div className="grid grid-cols-2 gap-3">
                <input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} placeholder="Age" className="rounded-xl border border-slate-200 px-3 py-2" />
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER' })} className="rounded-xl border border-slate-200 px-3 py-2">
                  <option value="MALE">MALE</option><option value="FEMALE">FEMALE</option><option value="OTHER">OTHER</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="rounded-xl border border-slate-200 px-3 py-2" />
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone" className="rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.idProofType} onChange={(e) => setForm({ ...form, idProofType: e.target.value as NonNullable<PassengerRow['id_proof_type']> })} className="rounded-xl border border-slate-200 px-3 py-2">
                  <option value="AADHAAR">AADHAAR</option><option value="PAN">PAN</option><option value="PASSPORT">PASSPORT</option><option value="VOTER_ID">VOTER_ID</option>
                </select>
                <input value={form.idProofNumber} onChange={(e) => setForm({ ...form, idProofNumber: e.target.value })} placeholder="ID Number" className="rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
                <button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-xl bg-[#2563EB] px-5 py-2 font-bold text-white">Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete Passenger ${deleteTarget?.full_name}?`}
        description="Removes the passenger profile from the directory."
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}

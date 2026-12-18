import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Database, RefreshCw, Shield, UserPlus, XCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';

interface DbHealthDetail {
  connected: boolean;
  database: string;
  serverVersion: string | null;
  latencyMs: number;
  queryExecuted: string;
  diagnostic?: {
    title: string;
    code: string;
    possibleReason: string;
    suggestedSolutions: string[];
  };
}

interface UserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: number;
  role_id: number;
  role_name: string;
}

interface RoleRow {
  id: number;
  name: string;
  description: string;
  permissions: Array<{ code: string; description: string }>;
}

export function AdminUsersSettingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [newUser, setNewUser] = useState({ fullName: '', email: '', password: '', roleId: 3 });

  const { data: dbHealth, refetch: refetchDb, isFetching: checkingDb } = useQuery({
    queryKey: ['db-health-detail'],
    queryFn: async () => {
      try {
        const res = await api.get<DbHealthDetail>('/health/database');
        return res.data;
      } catch (err) {
        const axiosErr = err as { response?: { data?: DbHealthDetail } };
        if (axiosErr.response?.data) return axiosErr.response.data;
        throw err;
      }
    },
  });

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: UserRow[] }>('/admin/users');
      return res.data.data;
    },
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: RoleRow[] }>('/admin/roles');
      return res.data.data;
    },
  });

  const createUserMutation = useMutation({
    mutationFn: async () => api.post('/admin/users', newUser),
    onSuccess: async () => {
      setNewUser({ fullName: '', email: '', password: '', roleId: 3 });
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      showToast({ type: 'success', title: 'User Account Created' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Failed', description: getApiErrorMessage(err) }),
  });

  const roleMutation = useMutation({
    mutationFn: async ({ id, roleId }: { id: number; roleId: number }) =>
      api.patch(`/admin/users/${id}/role`, { roleId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      showToast({ type: 'success', title: 'User Role Updated' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Update failed', description: getApiErrorMessage(err) }),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) =>
      api.patch(`/admin/users/${id}/status`, { isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      showToast({ type: 'success', title: 'User Status Updated' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Update failed', description: getApiErrorMessage(err) }),
  });

  return (
    <AdminLayout title="Settings, Users & Database Health" subtitle="Inspect live MariaDB/MySQL diagnostics, manage users, and review role permissions.">
      <div className="space-y-6">
        {/* Database Health Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${dbHealth?.connected ? 'bg-emerald-50 text-[#16A34A]' : 'bg-red-50 text-[#DC2626]'}`}>
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#102A43]">MariaDB / MySQL Connection Diagnostics</h2>
                <p className="text-xs text-slate-500">Live query check: <code className="font-mono">{dbHealth?.queryExecuted || 'SELECT 1'}</code></p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetchDb()}
              disabled={checkingDb}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-[#102A43] hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingDb ? 'animate-spin' : ''}`} />
              Test Connection
            </button>
          </div>

          {dbHealth?.connected ? (
            <div className="mt-4 grid gap-4 rounded-xl bg-emerald-50/70 p-4 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-2 font-bold text-[#16A34A]">
                <CheckCircle2 className="h-4 w-4" /> Connected ({dbHealth.latencyMs}ms)
              </div>
              <div>Database: <strong className="font-mono text-[#102A43]">{dbHealth.database}</strong></div>
              <div>Engine Version: <strong className="font-mono text-[#102A43]">{dbHealth.serverVersion}</strong></div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <div className="flex items-center gap-2 font-bold text-[#DC2626]">
                <XCircle className="h-4 w-4" /> {dbHealth?.diagnostic?.title || 'DATABASE CONNECTION FAILED'}
              </div>
              <p className="mt-1">{dbHealth?.diagnostic?.possibleReason}</p>
              {dbHealth?.diagnostic?.suggestedSolutions && (
                <ul className="mt-2 list-disc pl-5 space-y-0.5">
                  {dbHealth.diagnostic.suggestedSolutions.map((s) => <li key={s}>{s}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* User Management */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-[#102A43]">User &amp; Role Management</h2>

          <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-5">
            <input
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              placeholder="Full Name"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              placeholder="Email"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="password"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              placeholder="Password (min 6)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <select
              value={newUser.roleId}
              onChange={(e) => setNewUser({ ...newUser, roleId: Number(e.target.value) })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => createUserMutation.mutate()}
              disabled={createUserMutation.isPending}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add User
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 pr-4">Email</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Toggle Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-semibold text-[#102A43]">{u.full_name}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="py-3 pr-4">
                      <select
                        value={u.role_id}
                        onChange={(e) => roleMutation.mutate({ id: u.id, roleId: Number(e.target.value) })}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                      >
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </td>
                    <td className="py-3 pr-4"><StatusBadge status={u.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => statusMutation.mutate({ id: u.id, isActive: !u.is_active })}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Role & Permission Matrix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-[#102A43]">
            <Shield className="h-4 w-4 text-[#2563EB]" /> Role &amp; Permission Matrix
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {roles.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-4">
                <div className="font-mono text-xs font-bold text-[#2563EB]">{r.name}</div>
                <p className="mt-1 text-xs text-slate-500">{r.description}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {r.permissions.length > 0 ? (
                    r.permissions.map((p) => (
                      <span key={p.code} className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-[#102A43]">
                        {p.code}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400">Passenger self-service scope</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

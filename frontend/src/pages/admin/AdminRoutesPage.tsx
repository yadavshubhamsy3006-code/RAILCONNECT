import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../api/client';
import { AdminLayout } from '../../components/AdminLayout';
import { ConfirmModal } from '../../components/ConfirmModal';
import { SkeletonTable } from '../../components/Skeleton';
import { useToast } from '../../context/ToastContext';

interface RouteRow {
  id: number;
  route_code: string;
  route_name: string;
  origin_code: string;
  destination_code: string;
  total_distance_km: number;
  stops: Array<{
    id: number;
    stop_order: number;
    station_code: string;
    station_name: string;
    distance_from_origin_km: number;
    halt_minutes: number;
    platform_number: number;
  }>;
}

interface StationOption {
  id: number;
  station_code: string;
  station_name: string;
}

export function AdminRoutesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RouteRow | null>(null);

  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [totalDistanceKm, setTotalDistanceKm] = useState(500);
  const [stops, setStops] = useState([
    { stationId: 0, stopOrder: 1, arrivalOffsetMinutes: 0, departureOffsetMinutes: 0, distanceFromOriginKm: 0, haltMinutes: 0, platformNumber: 1 },
    { stationId: 0, stopOrder: 2, arrivalOffsetMinutes: 300, departureOffsetMinutes: 300, distanceFromOriginKm: 500, haltMinutes: 0, platformNumber: 1 },
  ]);

  const { data: routes = [], isLoading } = useQuery({
    queryKey: ['admin-routes'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: RouteRow[] }>('/routes');
      return res.data.data;
    },
  });

  const { data: stations = [] } = useQuery({
    queryKey: ['stations-public'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: StationOption[] }>('/stations?limit=100');
      return res.data.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const ordered = stops.map((s, idx) => ({ ...s, stopOrder: idx + 1 }));
      await api.post('/routes', {
        routeCode,
        routeName,
        originStationId: ordered[0].stationId,
        destinationStationId: ordered[ordered.length - 1].stationId,
        totalDistanceKm,
        stops: ordered,
      });
    },
    onSuccess: async () => {
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-routes'] });
      showToast({ type: 'success', title: 'Route & Ordered Stops Created' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Route creation failed', description: getApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/routes/${id}`),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-routes'] });
      showToast({ type: 'success', title: 'Route Deleted' });
    },
    onError: (err) => showToast({ type: 'error', title: 'Delete failed', description: getApiErrorMessage(err) }),
  });

  const openModal = () => {
    setRouteCode('');
    setRouteName('');
    setTotalDistanceKm(500);
    setStops([
      { stationId: stations[0]?.id || 1, stopOrder: 1, arrivalOffsetMinutes: 0, departureOffsetMinutes: 0, distanceFromOriginKm: 0, haltMinutes: 0, platformNumber: 1 },
      { stationId: stations[1]?.id || 2, stopOrder: 2, arrivalOffsetMinutes: 300, departureOffsetMinutes: 300, distanceFromOriginKm: 500, haltMinutes: 0, platformNumber: 1 },
    ]);
    setModalOpen(true);
  };

  return (
    <AdminLayout title="Routes & Stop Ordering" subtitle="Define railway corridors and ordered intermediate stations.">
      <div className="mb-5 flex justify-end">
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Create Route
        </button>
      </div>

      {isLoading ? (
        <SkeletonTable />
      ) : (
        <div className="space-y-4">
          {routes.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-[#2563EB]">{r.route_code}</span>
                  <h3 className="text-base font-extrabold text-[#102A43]">{r.route_name}</h3>
                  <p className="text-xs text-slate-500">
                    {r.origin_code} → {r.destination_code} • Total Distance: {r.total_distance_km} km • {r.stops.length} stops
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(r)}
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                >
                  <Trash2 className="inline h-3.5 w-3.5 mr-1" /> Delete
                </button>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {r.stops.map((st, idx) => (
                  <div key={st.id} className="flex items-center gap-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                      <span className="font-mono font-bold text-[#102A43]">#{st.stop_order} {st.station_code}</span>
                      <span className="ml-1.5 text-slate-500">{st.distance_from_origin_km} km</span>
                    </div>
                    {idx < r.stops.length - 1 && <span className="text-slate-400">→</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#102A43]">Create New Route</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  value={routeCode}
                  onChange={(e) => setRouteCode(e.target.value)}
                  placeholder="Code (e.g. RT-NDLS-SBC)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
                />
                <input
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  placeholder="Route Name"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Total Distance (km)</label>
                <input
                  type="number"
                  value={totalDistanceKm}
                  onChange={(e) => setTotalDistanceKm(Number(e.target.value))}
                  className="mt-1 w-40 rounded-xl border border-slate-200 px-3 py-2 text-sm block"
                />
              </div>

              <div className="pt-2">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">Ordered Route Stops</span>
                  <button
                    type="button"
                    onClick={() =>
                      setStops((prev) => [
                        ...prev,
                        { stationId: stations[0]?.id || 1, stopOrder: prev.length + 1, arrivalOffsetMinutes: 120, departureOffsetMinutes: 125, distanceFromOriginKm: 200, haltMinutes: 5, platformNumber: 1 },
                      ])
                    }
                    className="text-xs font-bold text-[#2563EB] hover:underline"
                  >
                    + Add Stop
                  </button>
                </div>
                <div className="space-y-2">
                  {stops.map((st, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                      <span className="col-span-1 font-mono font-bold">#{idx + 1}</span>
                      <select
                        value={st.stationId}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setStops((prev) => prev.map((x, i) => (i === idx ? { ...x, stationId: v } : x)));
                        }}
                        className="col-span-5 rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                      >
                        {stations.map((s) => (
                          <option key={s.id} value={s.id}>{s.station_code} — {s.station_name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={st.distanceFromOriginKm}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setStops((prev) => prev.map((x, i) => (i === idx ? { ...x, distanceFromOriginKm: v } : x)));
                        }}
                        placeholder="km"
                        className="col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                      />
                      <input
                        type="number"
                        value={st.arrivalOffsetMinutes}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setStops((prev) => prev.map((x, i) => (i === idx ? { ...x, arrivalOffsetMinutes: v, departureOffsetMinutes: v + 5 } : x)));
                        }}
                        placeholder="min"
                        className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                      />
                      {stops.length > 2 && (
                        <button type="button" onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))} className="col-span-1 text-[#DC2626]">
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">Cancel</button>
                <button
                  type="button"
                  onClick={() => createMutation.mutate()}
                  disabled={createMutation.isPending}
                  className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-bold text-white"
                >
                  {createMutation.isPending ? 'Saving...' : 'Save Route'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete Route ${deleteTarget?.route_code}?`}
        description="Routes without active schedules can be deleted safely."
        confirmLabel="Delete Route"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}

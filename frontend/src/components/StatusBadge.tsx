const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
  CONFIRMED: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
  SUCCESS: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
  PAID: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
  PROMOTED: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
  SCHEDULED: 'bg-blue-50 text-[#2563EB] border-blue-200',
  PROCESSED: 'bg-blue-50 text-[#2563EB] border-blue-200',
  WAITLISTED: 'bg-amber-50 text-[#D97706] border-amber-200',
  WAITING: 'bg-amber-50 text-[#D97706] border-amber-200',
  PARTIAL: 'bg-amber-50 text-[#D97706] border-amber-200',
  DELAYED: 'bg-amber-50 text-[#D97706] border-amber-200',
  MAINTENANCE: 'bg-amber-50 text-[#D97706] border-amber-200',
  PENDING: 'bg-slate-100 text-slate-700 border-slate-200',
  CANCELLED: 'bg-red-50 text-[#DC2626] border-red-200',
  FAILED: 'bg-red-50 text-[#DC2626] border-red-200',
  BLOCKED: 'bg-red-50 text-[#DC2626] border-red-200',
  ERROR: 'bg-red-50 text-[#DC2626] border-red-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
  REFUNDED: 'bg-cyan-50 text-cyan-700 border-cyan-200',
};

export function StatusBadge({ status }: { status: string }) {
  const key = (status || '').toUpperCase();
  const cls = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {key.replace(/_/g, ' ')}
    </span>
  );
}

import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Armchair,
  BarChart3,
  Bell,
  CalendarClock,
  ChevronRight,
  CreditCard,
  Database,
  Home,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  MapPin,
  Menu,
  Route,
  Settings,
  ShieldAlert,
  Terminal,
  Ticket,
  Train,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/trains', label: 'Trains', icon: Train },
  { to: '/admin/stations', label: 'Stations', icon: MapPin },
  { to: '/admin/routes', label: 'Routes', icon: Route },
  { to: '/admin/schedules', label: 'Schedules', icon: CalendarClock },
  { to: '/admin/coaches', label: 'Coaches & Seats', icon: Armchair },
  { to: '/admin/passengers', label: 'Passengers', icon: Users },
  { to: '/admin/bookings', label: 'Bookings', icon: Ticket },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/cancellations', label: 'Cancellations', icon: XCircle },
  { to: '/admin/waitlist', label: 'Waiting List', icon: ListOrdered },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/sql', label: 'SQL Command Center', icon: Terminal },
  { to: '/admin/explorer', label: 'Database Explorer', icon: Database },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldAlert },
  { to: '/admin/settings', label: 'Settings & Users', icon: Settings },
];

export function AdminLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickFilter, setQuickFilter] = useState('');

  const { data: health } = useQuery({
    queryKey: ['health-status'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; database: { connected: boolean; name: string; latencyMs: number } }>('/health');
      return res.data;
    },
    refetchInterval: 20000,
    retry: false,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['my-notifications'],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: Array<{ id: number; is_read: number }> }>('/auth/notifications');
      return res.data.data;
    },
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const dbOk = health?.database?.connected ?? false;

  const filteredNav = NAV_ITEMS.filter(
    (item) => !quickFilter.trim() || item.label.toLowerCase().includes(quickFilter.toLowerCase())
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[#F5F7FB] text-[#172B4D]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#102A43]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#102A43] text-slate-200 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-700/60 px-4">
          <Link to="/admin">
            <BrandLogo light />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-3 pt-3">
          <input
            type="text"
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            placeholder="Filter menu..."
            className="w-full rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs text-white placeholder-slate-400 focus:border-[#06B6D4] focus:outline-none"
          />
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-700/60 p-3">
          <Link
            to="/"
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Home className="h-3.5 w-3.5" /> Passenger Website
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <span>Admin</span>
                <ChevronRight className="h-3 w-3" />
                <span className="text-[#2563EB]">{title}</span>
              </div>
              <h1 className="text-base font-extrabold text-[#102A43] sm:text-lg">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/admin/settings"
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold sm:inline-flex ${
                dbOk
                  ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
                  : 'border-red-200 bg-red-50 text-[#DC2626]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              {dbOk ? `MariaDB/MySQL (${health?.database?.latencyMs ?? 0}ms)` : 'DB Disconnected'}
            </Link>

            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </div>

            <div className="hidden text-right sm:block">
              <div className="text-xs font-bold text-[#102A43]">{user?.fullName}</div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">{user?.role}</div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {subtitle && <p className="mb-5 text-sm text-slate-500">{subtitle}</p>}
          {children}
        </main>
      </div>
    </div>
  );
}

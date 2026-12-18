import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  ShieldCheck,
  Terminal,
  Ticket,
  Train,
  User,
  X,
} from 'lucide-react';
import { BrandLogo, IrctcOfficialLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function Navbar() {
  const { user, logout, isAdminOrStaff, canAccessSql } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const { data: health } = useQuery({
    queryKey: ['health-status'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; database: { connected: boolean } }>('/health');
      return res.data;
    },
    refetchInterval: 30000,
    retry: false,
  });

  const dbOk = health?.database?.connected ?? false;

  const navLinks = [
    { to: '/', label: 'Home' },
    { to: '/#book-tickets', label: 'Book Tickets', icon: Train },
    { to: '/pnr', label: 'PNR Status', icon: Ticket },
    { to: '/live-status', label: 'Live Train Status', icon: Radio },
    ...(user ? [{ to: '/my-bookings', label: 'My Bookings', icon: User }] : []),
    { to: '/about', label: 'About Us', icon: Info },
    ...(isAdminOrStaff ? [{ to: '/admin', label: 'Admin', icon: LayoutDashboard }] : []),
    ...(canAccessSql && !isAdminOrStaff
      ? [{ to: '/sql-lab', label: 'SQL Lab', icon: Terminal }]
      : []),
  ];

  const handleNavClick = (to: string) => {
    setMobileOpen(false);
    if (to === '/#book-tickets') {
      if (location.pathname === '/') {
        document.getElementById('book-tickets')?.scrollIntoView({ behavior: 'smooth' });
      } else {
        navigate('/');
        setTimeout(() => {
          document.getElementById('book-tickets')?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
      return;
    }
    navigate(to);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
    setMobileOpen(false);
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-sky-100/80 bg-white/95 shadow-xs backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <Link to="/" aria-label="RAILCONNECT Home" className="shrink-0">
            <BrandLogo />
          </Link>
          <div className="hidden h-7 w-px bg-slate-200 xl:block" />
          <div className="hidden xl:block">
            <IrctcOfficialLogo compact />
          </div>
        </div>

        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((item) => {
            const active =
              item.to === '/'
                ? location.pathname === '/'
                : item.to !== '/#book-tickets' && location.pathname.startsWith(item.to);
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => handleNavClick(item.to)}
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-[#0B2545] text-white shadow-xs'
                    : 'text-[#0F2340] hover:bg-sky-50 hover:text-[#1D4ED8]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <div
            title={dbOk ? 'Database connected' : 'Database disconnected or checking'}
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold xl:flex ${
              dbOk
                ? 'border-emerald-200 bg-emerald-50 text-[#15803D]'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${dbOk ? 'bg-[#16A34A]' : 'bg-[#F59E0B]'}`} />
            {dbOk ? 'DB Live' : 'DB Check'}
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-1.5">
                <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" />
                <div className="text-left leading-tight">
                  <div className="max-w-[110px] truncate text-xs font-bold text-[#0B2545]">{user.fullName}</div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{user.role}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm font-bold text-[#0B2545] transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800"
              >
                Register
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle Menu"
          className="rounded-xl p-2 text-[#0B2545] hover:bg-sky-50 lg:hidden"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-sky-100 bg-white px-4 py-4 shadow-lg lg:hidden">
          <div className="mb-3 flex items-center justify-between">
            <IrctcOfficialLogo compact />
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                dbOk ? 'border-emerald-200 bg-emerald-50 text-[#15803D]' : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dbOk ? 'bg-[#16A34A]' : 'bg-[#F59E0B]'}`} />
              {dbOk ? 'DB Live' : 'DB Check'}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => handleNavClick(item.to)}
                className="rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#0F2340] hover:bg-sky-50 hover:text-[#1D4ED8]"
              >
                {item.label}
              </button>
            ))}
            <hr className="my-2 border-slate-200" />
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold text-[#DC2626] hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Logout ({user.fullName})
              </button>
            ) : (
              <div className="flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-xl border border-slate-200 py-2.5 text-center text-sm font-bold text-[#0B2545]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-xl bg-[#1D4ED8] py-2.5 text-center text-sm font-bold text-white"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

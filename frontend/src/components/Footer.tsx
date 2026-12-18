import { Link } from 'react-router-dom';
import { BrandLogo, IrctcOfficialLogo } from './BrandLogo';

export function Footer() {
  return (
    <footer className="no-print border-t border-slate-800 bg-[#0B2545] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandLogo light />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-sky-100/80">
              Experience smarter Indian railway travel with seamless ticket reservations, real-time train status updates,
              PNR enquiry, and intelligent rail operations.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <IrctcOfficialLogo />
              <span className="text-xs text-slate-400">
                Displayed as official Indian Railways reference branding.
              </span>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Passenger Services</h4>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link to="/" className="transition hover:text-sky-300">Home &amp; Search Trains</Link></li>
              <li><Link to="/pnr" className="transition hover:text-sky-300">PNR Status Enquiry</Link></li>
              <li><Link to="/live-status" className="transition hover:text-sky-300">Live Train Status</Link></li>
              <li><Link to="/my-bookings" className="transition hover:text-sky-300">My Bookings</Link></li>
              <li><Link to="/about" className="transition hover:text-sky-300">About Us</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Operations &amp; Access</h4>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link to="/login" className="transition hover:text-sky-300">Login / Register</Link></li>
              <li><Link to="/admin" className="transition hover:text-sky-300">Admin Portal</Link></li>
              <li><Link to="/admin/sql" className="transition hover:text-sky-300">SQL Command Center</Link></li>
              <li><Link to="/admin/reports" className="transition hover:text-sky-300">Operational Reports</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-700/70 pt-6 text-xs text-slate-400 sm:flex-row">
          <p>© {new Date().getFullYear()} RAILCONNECT – SMART RAIL OPS. Academic Reservation Simulation.</p>
          <p>Not an official government portal • Built for seamless railway booking experience</p>
        </div>
      </div>
    </footer>
  );
}

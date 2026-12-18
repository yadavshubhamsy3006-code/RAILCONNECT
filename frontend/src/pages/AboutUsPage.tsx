import { Link } from 'react-router-dom';
import { Award, Compass, Leaf, ShieldCheck, Train, Users } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';

export function AboutUsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F9FF]">
      <Navbar />

      <section className="relative overflow-hidden bg-[#0B2545] py-20 text-white">
        <img
          src="/images/hero-vande-bharat.jpg"
          alt="Vande Bharat Express amidst misty green mountains"
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2545]/95 via-[#0B2545]/80 to-[#0B2545]/40" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-300/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-sky-200 backdrop-blur-sm">
            About RAILCONNECT — SMART RAIL OPS
          </span>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight sm:text-5xl">
            Connecting India Through Modern, Scenic &amp; Reliable Rail Travel
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-sky-100/90">
            RAILCONNECT combines a clean commercial travel experience with enterprise-grade railway operations software—making
            ticket booking, PNR enquiry, schedule monitoring, and journey management effortless.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Train,
              title: 'Smart Rail Operations',
              desc: 'Built around accurate route-ordered timetables, live seat segment inventory, and automated waitlist management.',
            },
            {
              icon: ShieldCheck,
              title: 'Trusted Transactional Integrity',
              desc: 'Every booking, payment simulation, and cancellation runs securely through validated relational database transactions.',
            },
            {
              icon: Leaf,
              title: 'Sustainable Journeys',
              desc: 'Rail remains one of the greenest ways to explore India’s diverse mountains, coastlines, plains, and heritage cities.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-2xl border border-sky-100 bg-white p-6 shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-[#1D4ED8]">
                  <Icon className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-lg font-extrabold text-[#0B2545]">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-12 grid gap-8 rounded-3xl border border-sky-100 bg-white p-8 shadow-sm lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="text-2xl font-extrabold text-[#0B2545]">Our Mission</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              RAILCONNECT – SMART RAIL OPS is an academic Indian railway reservation simulation platform designed to showcase
              how modern web design and reliable relational database engineering can deliver a smooth passenger experience.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-4 text-center">
              {[
                { icon: Compass, label: 'Scenic Corridors', val: 'Pan-India' },
                { icon: Users, label: 'Passenger First', val: '24/7 Portal' },
                { icon: Award, label: 'Smart Booking', val: 'Real-Time' },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-2xl bg-sky-50/70 p-3">
                    <Icon className="mx-auto h-5 w-5 text-[#15803D]" />
                    <div className="mt-1 text-sm font-extrabold text-[#0B2545]">{stat.val}</div>
                    <div className="text-[11px] text-slate-500">{stat.label}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/"
                className="rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800"
              >
                Book Your Journey
              </Link>
              <Link
                to="/pnr"
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-bold text-[#0B2545] transition hover:bg-slate-50"
              >
                Check PNR Status
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl shadow-md">
            <img
              src="/images/hero-vande-bharat.jpg"
              alt="Scenic Indian railway journey"
              className="h-72 w-full object-cover"
            />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

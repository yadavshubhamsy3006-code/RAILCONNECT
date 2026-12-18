import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Leaf,
  MapPin,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Train,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { IrctcOfficialLogo } from '../components/BrandLogo';

interface StationItem {
  id: number;
  station_code: string;
  station_name: string;
  city: string;
}

const QUICK_SERVICES = [
  {
    title: 'Train Ticket Booking',
    desc: 'Search live schedules, compare classes, and reserve seats effortlessly.',
    icon: Train,
    accent: 'from-[#1D4ED8] to-[#0EA5E9]',
    action: 'scroll-book',
    badge: 'Instant PNR',
  },
  {
    title: 'Check PNR Status',
    desc: 'Get real-time reservation status, coach allocation, and berth details.',
    icon: Ticket,
    accent: 'from-[#0B2545] to-[#1D4ED8]',
    to: '/pnr',
    badge: '10-Digit Lookup',
  },
  {
    title: 'Live Train Tracking',
    desc: 'Monitor departures, arrivals, delay alerts, and route running status.',
    icon: Radio,
    accent: 'from-[#15803D] to-[#16A34A]',
    to: '/live-status',
    badge: 'Live Board',
  },
  {
    title: 'Manage My Bookings',
    desc: 'View upcoming journeys, print e-tickets, or cancel eligible reservations.',
    icon: Compass,
    accent: 'from-[#0284C7] to-[#06B6D4]',
    to: '/my-bookings',
    badge: 'Self Service',
  },
];

const DESTINATIONS = [
  {
    name: 'Varanasi & Prayagraj',
    route: 'NDLS → PRYJ',
    from: 'NDLS',
    to: 'PRYJ',
    train: '22436 Vande Bharat Express',
    desc: 'Sacred riverfronts, golden sunrise mist, and high-speed rail comfort across the Gangetic plains.',
    image: '/images/dest-varanasi.jpg',
    tag: 'Heritage Express',
  },
  {
    name: 'Goa & Konkan Coast',
    route: 'NDLS → BCT',
    from: 'NDLS',
    to: 'BCT',
    train: '12952 Mumbai Rajdhani',
    desc: 'Emerald Western Ghats, dramatic viaduct bridges, waterfalls, and monsoon greenery.',
    image: '/images/dest-goa.jpg',
    tag: 'Scenic Viaducts',
  },
  {
    name: 'Darjeeling & Eastern Hills',
    route: 'NDLS → HWH',
    from: 'NDLS',
    to: 'HWH',
    train: '12302 Howrah Rajdhani',
    desc: 'Journey east toward misty tea gardens, pine forests, and iconic mountain railways.',
    image: '/images/dest-darjeeling.jpg',
    tag: 'Mountain Mist',
  },
  {
    name: 'Mumbai Grand Terminus',
    route: 'SBC → NDLS',
    from: 'SBC',
    to: 'NDLS',
    train: '12627 Karnataka Superfast',
    desc: 'Timeless railway architecture connecting India’s thriving western and southern corridors.',
    image: '/images/dest-mumbai.jpg',
    tag: 'Iconic Corridor',
  },
];

const JOURNEY_STORIES = [
  {
    title: 'Monsoon Express Through the Western Ghats',
    region: 'Maharashtra • Goa • Karnataka',
    duration: 'Overnight Scenic Route',
    image: '/images/hero-vande-bharat.jpg',
  },
  {
    title: 'Sunrise Crossing Over Sacred River Bridges',
    region: 'Delhi • Kanpur • Prayagraj',
    duration: '6h High-Speed Vande Bharat',
    image: '/images/dest-varanasi.jpg',
  },
  {
    title: 'Emerald Tea Hills & Alpine Rail Trails',
    region: 'Kolkata • Siliguri • Darjeeling',
    duration: 'Classic Heritage Corridor',
    image: '/images/dest-darjeeling.jpg',
  },
];

const TESTIMONIALS = [
  {
    name: 'Aarav Kulkarni',
    role: 'Frequent Business Traveller • Mumbai',
    quote:
      'Booking my Vande Bharat seat took under a minute. The clean interface and instant PNR status made my morning commute stress-free.',
    rating: 5,
  },
  {
    name: 'Meera Nair',
    role: 'Family Traveller • Bengaluru',
    quote:
      'I love how easy it is to compare coach availability and check live train delays before leaving for the station. Looks truly world-class.',
    rating: 5,
  },
  {
    name: 'Rohan Deshmukh',
    role: 'Weekend Explorer • Pune',
    quote:
      'The scenic destination guides inspired our Konkan trip, and managing our return tickets from My Bookings was completely seamless.',
    rating: 5,
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [from, setFrom] = useState('NDLS');
  const [to, setTo] = useState('HWH');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [coachClass, setCoachClass] = useState('');

  const { data: stations = [] } = useQuery({
    queryKey: ['stations-public'],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: StationItem[] }>('/stations?activeOnly=true&limit=100');
      return res.data.data;
    },
  });

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({ from, to });
    if (date) params.set('date', date);
    if (coachClass) params.set('coachClass', coachClass);
    navigate(`/search?${params.toString()}`);
  };

  const handleQuickRoute = (routeFrom: string, routeTo: string) => {
    const params = new URLSearchParams({ from: routeFrom, to: routeTo });
    navigate(`/search?${params.toString()}`);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F9FF]">
      <Navbar />

      {/* 1. Scenic Hero Section Featuring Uploaded Vande Bharat Express */}
      <section className="relative overflow-hidden bg-[#0B2545] text-white">
        <div className="relative min-h-[590px] sm:min-h-[650px] flex items-center">
          <img
            src="/images/hero-vande-bharat.jpg"
            alt="Vande Bharat Express gliding through misty green mountains on wet railway tracks"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          {/* Rich atmospheric overlay keeping train and green mountains vividly visible */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B2545]/90 via-[#0B2545]/55 to-[#0B2545]/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B2545]/80 via-transparent to-[#0B2545]/30" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-32 pt-16 sm:px-6 lg:px-8">
            <div className="animate-fade-up max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-4 py-1.5 text-xs font-bold tracking-wide text-emerald-100 backdrop-blur-sm">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                  Welcome to RAILCONNECT
                </span>
                <div className="sm:hidden">
                  <IrctcOfficialLogo compact />
                </div>
              </div>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-white drop-shadow-sm sm:text-6xl">
                Every Journey Begins with a Connection.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-sky-50/95 sm:text-lg">
                Experience smarter railway travel with seamless bookings, real-time train updates, and everything you need
                for a comfortable journey.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => scrollToSection('book-tickets')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-950/40 transition hover:-translate-y-0.5 hover:bg-blue-700"
                >
                  Book Your Journey
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('quick-services')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/15 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white/25"
                >
                  Explore Train Services
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-sky-100/90">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Instant 10-Digit PNR
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Leaf className="h-4 w-4 text-emerald-400" /> Eco-Friendly Rail Travel
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-sky-300" /> Secure Reservation System
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Modern Floating Train Search Card */}
      <section id="book-tickets" className="relative z-20 mx-auto -mt-20 w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-sky-100 bg-white p-5 shadow-2xl shadow-[#0B2545]/10 sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#1D4ED8]">
                <Train className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#0B2545]">Plan Your Railway Journey</h2>
                <p className="text-xs text-slate-500">Live route-based availability powered by RAILCONNECT</p>
              </div>
            </div>
            <IrctcOfficialLogo compact />
          </div>

          <form onSubmit={handleSearch} className="grid gap-4 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-3">
              <label
                htmlFor="from-station"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                <MapPin className="h-3.5 w-3.5 text-[#1D4ED8]" /> From Station
              </label>
              <select
                id="from-station"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-sky-50/40 px-3.5 py-3 text-sm font-semibold text-[#0B2545] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {stations.length === 0 ? (
                  <option value="NDLS">NDLS — New Delhi Junction</option>
                ) : (
                  stations.map((s) => (
                    <option key={s.id} value={s.station_code}>
                      {s.station_code} — {s.station_name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex justify-center lg:col-span-1">
              <button
                type="button"
                onClick={handleSwap}
                aria-label="Swap source and destination stations"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-[#1D4ED8] shadow-xs transition hover:rotate-180 hover:border-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="to-station"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                <MapPin className="h-3.5 w-3.5 text-[#15803D]" /> To Station
              </label>
              <select
                id="to-station"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-sky-50/40 px-3.5 py-3 text-sm font-semibold text-[#0B2545] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {stations.length === 0 ? (
                  <option value="HWH">HWH — Howrah Junction</option>
                ) : (
                  stations.map((s) => (
                    <option key={s.id} value={s.station_code}>
                      {s.station_code} — {s.station_name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="journey-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                <Calendar className="h-3.5 w-3.5 text-[#1D4ED8]" /> Journey Date
              </label>
              <input
                id="journey-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-sky-50/40 px-3.5 py-2.5 text-sm font-semibold text-[#0B2545] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="lg:col-span-1">
              <label htmlFor="travel-class" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Class
              </label>
              <select
                id="travel-class"
                value={coachClass}
                onChange={(e) => setCoachClass(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-sky-50/40 px-2.5 py-3 text-sm font-semibold text-[#0B2545] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                <option value="">All</option>
                <option value="1A">1A</option>
                <option value="2A">2A</option>
                <option value="3A">3A</option>
                <option value="EC">EC</option>
                <option value="CC">CC</option>
                <option value="SL">SL</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/25 transition hover:-translate-y-0.5 hover:bg-blue-800"
              >
                <Search className="h-4 w-4" />
                Search Trains
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 3. Quick Services */}
      <section id="quick-services" className="mx-auto w-full max-w-7xl px-4 pb-12 pt-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#15803D]">Quick Services</span>
            <h2 className="mt-1 text-2xl font-extrabold text-[#0B2545] sm:text-3xl">
              Everything You Need for a Smooth Journey
            </h2>
          </div>
          <Link to="/live-status" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1D4ED8] hover:underline">
            View Live Board <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_SERVICES.map((svc) => {
            const Icon = svc.icon;
            const inner = (
              <div className="group flex h-full flex-col rounded-2xl border border-sky-100 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#1D4ED8]/40 hover:shadow-lg">
                <div className="flex items-start justify-between">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${svc.accent} text-white shadow-md`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#1D4ED8]">
                    {svc.badge}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-extrabold text-[#0B2545] group-hover:text-[#1D4ED8]">
                  {svc.title}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{svc.desc}</p>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
                  Open Service <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                </div>
              </div>
            );

            if (svc.action === 'scroll-book') {
              return (
                <button
                  key={svc.title}
                  type="button"
                  onClick={() => scrollToSection('book-tickets')}
                  className="text-left"
                >
                  {inner}
                </button>
              );
            }
            return (
              <Link key={svc.title} to={svc.to!}>
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4. Popular Indian Railway Destinations */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">Explore India by Rail</span>
            <h2 className="mt-1.5 text-2xl font-extrabold text-[#0B2545] sm:text-3xl">
              Popular Indian Railway Destinations
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
              Click any scenic corridor to immediately inspect scheduled departures and real-time berth availability.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {DESTINATIONS.map((dest) => (
              <button
                key={dest.name}
                type="button"
                onClick={() => handleQuickRoute(dest.from, dest.to)}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
              >
                <div className="relative h-48 overflow-hidden bg-[#0B2545]">
                  <img
                    src={dest.image}
                    alt={dest.name}
                    onError={(e) => {
                      e.currentTarget.src = '/images/hero-vande-bharat.jpg';
                    }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B2545]/75 via-transparent to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#0B2545]">
                    {dest.tag}
                  </span>
                  <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-emerald-300">
                    {dest.route}
                  </span>
                </div>
                <div className="p-5">
                  <h3 className="text-base font-extrabold text-[#0B2545] group-hover:text-[#1D4ED8]">{dest.name}</h3>
                  <p className="mt-1 text-xs font-semibold text-[#15803D]">{dest.train}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{dest.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Why Choose RAILCONNECT? & Smart Railway Travel Features */}
      <section className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#15803D]">Why Choose RAILCONNECT?</span>
            <h2 className="mt-2 text-3xl font-extrabold leading-tight text-[#0B2545]">
              Modern Indian Rail Booking Designed for Clarity &amp; Trust
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              From finding the fastest Vande Bharat Express to tracking your PNR or cancelling a trip with transparent
              refund calculation, every workflow is streamlined and backed by real relational database reliability.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <div className="rounded-2xl border border-sky-100 bg-white px-4 py-3 shadow-xs">
                <div className="text-xl font-extrabold text-[#1D4ED8]">100%</div>
                <div className="text-[11px] font-semibold text-slate-500">Live API Sync</div>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-white px-4 py-3 shadow-xs">
                <div className="text-xl font-extrabold text-[#15803D]">ACID</div>
                <div className="text-[11px] font-semibold text-slate-500">Seat Protection</div>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-white px-4 py-3 shadow-xs">
                <div className="text-xl font-extrabold text-[#0B2545]">24/7</div>
                <div className="text-[11px] font-semibold text-slate-500">PNR &amp; Status</div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {[
              {
                icon: Zap,
                title: 'Smart Route-Ordered Search',
                desc: 'Finds exact station-to-station segments with accurate intermediate halts and dynamic fare calculation.',
              },
              {
                icon: ShieldCheck,
                title: 'Zero Double-Booking Guarantee',
                desc: 'Transactional seat allocation prevents overlapping segment conflicts even during peak booking hours.',
              },
              {
                icon: Clock,
                title: 'Automatic Waitlist Promotion',
                desc: 'When a confirmed seat opens up, the next eligible waitlisted passenger is promoted automatically.',
              },
              {
                icon: CreditCard,
                title: 'Transparent Refunds & E-Tickets',
                desc: 'Instant printable ticket summaries with clear cancellation charge tiers and payment tracking.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-sky-100 bg-white p-5 shadow-sm transition hover:border-[#1D4ED8]/40 hover:shadow-md"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#1D4ED8]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-extrabold text-[#0B2545]">{feat.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Beautiful Indian Railway Journeys */}
      <section className="bg-gradient-to-b from-[#0B2545] to-[#0F2F56] py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">Travel Inspiration</span>
              <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">Beautiful Indian Railway Journeys</h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('book-tickets')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              Book a Scenic Route <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {JOURNEY_STORIES.map((story) => (
              <div key={story.title} className="group relative overflow-hidden rounded-2xl bg-slate-900 shadow-lg">
                <img
                  src={story.image}
                  alt={story.title}
                  onError={(e) => {
                    e.currentTarget.src = '/images/hero-vande-bharat.jpg';
                  }}
                  className="h-64 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B2545]/95 via-[#0B2545]/30 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-5">
                  <span className="inline-block rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200 backdrop-blur-sm">
                    {story.duration}
                  </span>
                  <h3 className="mt-2 text-lg font-extrabold leading-snug text-white">{story.title}</h3>
                  <p className="mt-1 text-xs text-sky-100/80">{story.region}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Customer Experience / Testimonials */}
      <section className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">Passenger Stories</span>
          <h2 className="mt-1.5 text-2xl font-extrabold text-[#0B2545] sm:text-3xl">
            Loved by Modern Rail Travellers
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <div key={t.name} className="rounded-2xl border border-sky-100 bg-white p-6 shadow-sm">
              <div className="flex gap-1 text-amber-400">
                {Array.from({ length: t.rating }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-current" />
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">&ldquo;{t.quote}&rdquo;</p>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="text-sm font-extrabold text-[#0B2545]">{t.name}</div>
                <div className="text-xs text-slate-500">{t.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof schema>;

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: LoginForm) => {
    setSubmitting(true);
    try {
      const user = await login(data.email, data.password);
      showToast({ type: 'success', title: `Welcome back, ${user.fullName}` });
      if (user.role === 'ADMIN' || user.role === 'STAFF') {
        navigate('/admin');
      } else if (user.role === 'STUDENT_SQL') {
        navigate('/sql-lab');
      } else {
        navigate('/');
      }
    } catch (err) {
      showToast({ type: 'error', title: 'Login failed', description: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email: string, password: string) => {
    setValue('email', email);
    setValue('password', password);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex justify-center">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>

        <h1 className="mt-6 text-center text-xl font-extrabold text-[#102A43]">Sign in to RailConnect</h1>
        <p className="mt-1 text-center text-xs text-slate-500">Access passenger booking, admin operations, or SQL lab</p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="email"
                {...register('email')}
                placeholder="you@railconnect.in"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
            {errors.email && <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                {...register('password')}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
            {errors.password && <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#2563EB] py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Quick Demo Seed Accounts</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('admin@railconnect.in', 'Admin@1234')}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-[#102A43] hover:border-[#2563EB]"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => fillDemo('aarav@railconnect.in', 'Passenger@1234')}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-[#102A43] hover:border-[#2563EB]"
            >
              Passenger
            </button>
            <button
              type="button"
              onClick={() => fillDemo('student@railconnect.in', 'Student@1234')}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-[#102A43] hover:border-[#2563EB]"
            >
              SQL Student
            </button>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-slate-600">
          New passenger?{' '}
          <Link to="/register" className="font-bold text-[#2563EB] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Eye, EyeOff, Loader2, Lock, LogIn, Mail } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { ERROR_CODES, login } from '../core/api';
import AnimatedShape from '../design/AnimatedShape';
import { Button, ErrorText, FIELD_CLASS, GlassCard, cx } from '../design/ui';

const ERROR_MESSAGES = {
  [ERROR_CODES.NOT_ADMIN]: 'هذا الحساب لا يملك صلاحيات المشرف',
  [ERROR_CODES.NETWORK]: 'تعذر الاتصال بالخادم، تحقق من اتصالك بالإنترنت وحاول مرة أخرى',
  [ERROR_CODES.SERVER]: 'حدث خطأ في الخادم، حاول مرة أخرى لاحقاً',
  [ERROR_CODES.INVALID_CREDENTIALS]: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  DEFAULT: 'تعذر تسجيل الدخول، حاول مرة أخرى'
};

function messageFor(error) {
  return ERROR_MESSAGES[error?.message] ?? ERROR_MESSAGES.DEFAULT;
}

function IconInput({ id, label, icon: Icon, trailing, ...inputProps }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium mb-1.5 text-content">
        {label}
      </label>
      <div className="relative">
        <Icon aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-content-muted pointer-events-none" />
        <input id={id} className={cx(FIELD_CLASS, 'h-11 ps-10', trailing && 'pe-11')} {...inputProps} />
        {trailing && <div className="absolute inset-y-0 end-1 flex items-center">{trailing}</div>}
      </div>
    </div>
  );
}

export default function LoginPage({ onLoggedIn }) {
  const reduce = useReducedMotion();
  const [form, setForm] = useState({ email: '', pwd: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const updateField = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const session = await login(form.email.trim(), form.pwd);
      onLoggedIn(session);
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout>
      <div className="relative w-full max-w-md flex items-center justify-center">
        {/* the 3D shape sits centred behind the card and shows through the glass */}
        <div
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
          aria-hidden="true"
        >
          <AnimatedShape size={150} className="scale-[0.6] sm:scale-90 lg:scale-100 origin-center" />
        </div>
        <div className="absolute -bottom-24 -start-24 hidden sm:block" aria-hidden="true">
          <div className="w-56 h-56 rounded-full bg-accent-gradient opacity-25 blur-3xl" />
        </div>

        <motion.div
          className="relative z-10 w-full"
          initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <GlassCard as="section" aria-label="بطاقة تسجيل الدخول" className="p-8 sm:p-10">
            <div className="flex flex-col items-center text-center mb-8">
              <div className="w-14 h-14 rounded-2xl bg-accent-gradient text-white font-bold flex items-center justify-center text-2xl shadow-glow mb-4">
                ع
              </div>
              <h1 className="text-2xl font-bold text-content">لوحة تحكم المشرف</h1>
              <p className="text-sm text-content-muted mt-1">سجل دخولك لإدارة متجر الأزياء</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" aria-busy={submitting ? 'true' : undefined}>
              <IconInput
                id="login-email"
                label="البريد الإلكتروني"
                icon={Mail}
                type="email"
                dir="ltr"
                autoComplete="username"
                placeholder="admin@example.com"
                value={form.email}
                onChange={updateField('email')}
                required
              />
              <IconInput
                id="login-pwd"
                label="كلمة المرور"
                icon={Lock}
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                value={form.pwd}
                onChange={updateField('pwd')}
                required
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPwd((prev) => !prev)}
                    aria-label={showPwd ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    aria-pressed={showPwd}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-control text-content-muted hover:text-content hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    {showPwd ? <EyeOff aria-hidden="true" className="w-4 h-4" /> : <Eye aria-hidden="true" className="w-4 h-4" />}
                  </button>
                }
              />

              <ErrorText>{error}</ErrorText>

              <Button type="submit" disabled={submitting} className="w-full h-11" icon={submitting ? undefined : LogIn}>
                {submitting && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
                تسجيل الدخول
              </Button>
            </form>
          </GlassCard>
          <p className="mt-6 text-center text-xs text-content-muted">الدخول متاح لحسابات المشرفين فقط</p>
        </motion.div>
      </div>
    </AdminLayout>
  );
}

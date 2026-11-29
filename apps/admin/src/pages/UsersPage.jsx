import React, { useEffect, useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { describeError } from '../core/validation';
import { Avatar, Badge, ErrorText, GlassCard, PageHeader, Skeleton } from '../design/ui';
import { DataTable, FilterChips, Pagination, SearchInput, usePagination } from '../design/dataTable';

const LOAD_ERROR = 'تعذر تحميل المستخدمين، حاول مرة أخرى';

const ROLE_LABELS = { CUSTOMER: 'عملاء', ADMIN: 'مشرفون' };
const ROLE_BADGES = { CUSTOMER: { label: 'عميل', tone: 'primary' }, ADMIN: { label: 'مشرف', tone: 'accent' } };
const ROLE_FILTERS = [
  { value: 'ALL', label: 'الكل' },
  { value: 'CUSTOMER', label: 'العملاء' },
  { value: 'ADMIN', label: 'المشرفون' }
];

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('ar');
}

function matchesQuery(user, query) {
  if (query === '') return true;
  return [user.name, user.email].some((value) => String(value ?? '').toLowerCase().includes(query));
}

function countByRole(users) {
  const counts = {};
  users.forEach((user) => {
    const role = user.role ?? 'CUSTOMER';
    counts[role] = (counts[role] ?? 0) + 1;
  });
  return Object.entries(counts).map(([role, count]) => ({ role, count }));
}

function RegistrationsChart({ users, loading }) {
  const bars = countByRole(users);
  const max = Math.max(1, ...bars.map((bar) => bar.count));

  return (
    <GlassCard as="section" className="p-5" aria-label="شارت المسجلين">
      <p className="font-semibold text-sm mb-4 text-content">إجمالي المسجلين: {loading ? '…' : users.length}</p>
      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ) : (
        <ul className="space-y-3">
          {bars.map(({ role, count }) => (
            <li key={role} className="flex items-center gap-3 text-xs">
              <span className="w-16 shrink-0 text-content-muted">{ROLE_LABELS[role] ?? role}</span>
              <div className="flex-1 h-3 rounded-full bg-surface-muted overflow-hidden">
                <div
                  role="presentation"
                  className="h-full rounded-full bg-accent-gradient transition-[width] duration-500"
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </div>
              <span className="w-8 text-end font-semibold text-content">{count}</span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}

export default function UsersPage({ api }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('ALL');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const items = await api.list('/api/admin/users');
        if (active) setUsers(items);
      } catch (err) {
        if (active) setError(describeError(err, LOAD_ERROR));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [api]);

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => (role === 'ALL' || (user.role ?? 'CUSTOMER') === role) && matchesQuery(user, query));
  }, [users, search, role]);
  const paging = usePagination(visibleUsers, { resetKey: `${search}|${role}` });

  const columns = [
    {
      key: 'name',
      header: 'الاسم',
      render: (user) => (
        <div className="flex items-center gap-3">
          <Avatar name={user.name || user.email} size="sm" label={`صورة ${user.name || user.email}`} />
          <span className="font-semibold text-content">{user.name}</span>
        </div>
      )
    },
    { key: 'email', header: 'البريد الإلكتروني', className: 'text-content-muted', render: (user) => <span dir="ltr">{user.email}</span> },
    {
      key: 'role',
      header: 'الدور',
      render: (user) => {
        const badge = ROLE_BADGES[user.role] ?? { label: user.role, tone: 'neutral' };
        return (
          <Badge tone={badge.tone} data-role={user.role}>
            {badge.label}
          </Badge>
        );
      }
    },
    { key: 'createdAt', header: 'تاريخ التسجيل', className: 'whitespace-nowrap', render: (user) => formatDate(user.createdAt) }
  ];

  return (
    <section aria-label="قسم المستخدمين" className="space-y-6">
      <PageHeader title="المستخدمون" description="العملاء والمشرفون المسجلون في المتجر." />
      <ErrorText>{error}</ErrorText>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <GlassCard className="overflow-hidden xl:col-span-2">
          <div className="flex flex-col gap-3 p-4 border-b border-border">
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <h3 className="font-bold text-base text-content">قائمة العملاء والمشرفين</h3>
              <SearchInput
                label="بحث عن المستخدمين"
                placeholder="ابحث بالاسم أو البريد الإلكتروني"
                value={search}
                onChange={setSearch}
              />
            </div>
            <FilterChips label="فلتر الدور" options={ROLE_FILTERS} value={role} onChange={setRole} />
          </div>
          <DataTable
            caption="قائمة المستخدمين"
            columns={columns}
            rows={paging.rows}
            loading={loading}
            emptyIcon={Users}
            emptyTitle="لا يوجد مستخدمون"
            emptyHint={users.length > 0 ? 'لا يوجد مستخدم يطابق البحث أو الدور المختار.' : 'سيظهر هنا كل من يسجّل في المتجر.'}
          />
          <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
        </GlassCard>
        <RegistrationsChart users={users} loading={loading} />
      </div>
    </section>
  );
}

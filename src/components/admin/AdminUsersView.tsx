import React, { useMemo, useState } from 'react';
import { Search, Shield } from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { UserRole } from '../../types/hamnava';
import {
  filterUsers,
  formatPersianNumber,
  getRoleLabel,
} from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton, FramedAvatar } from '../ui/CalmKit';

export const AdminUsersView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, adminSearch, setUserRole, toggleUserSuspend, toggleUserVerify, reviewVerificationRequest } = store;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'verified' | 'moderators' | 'suspended'>('all');

  const combinedQuery = (query || adminSearch).trim();

  const users = useMemo(
    () => filterUsers(state.users, combinedQuery, filter),
    [state.users, combinedQuery, filter]
  );

  const pendingVerifications = state.verificationRequests.filter((r) => r.status === 'pending');
  const onlineUsers = state.users.filter((user) => user.isOnline).length;
  const suspendedUsers = state.users.filter((user) => user.status === 'suspended').length;

  return (
    <AdminLayout
      store={store}
      title="مدیریت کاربران و نقش‌ها"
      subtitle="کنترل دسترسی، تایید هویت سبز و بررسی تخلفات کاربری"
      headerRight={
        <CalmBadge tone="emerald">{formatPersianNumber(state.users.length)} کاربر ثبت‌شده</CalmBadge>
      }
    >
      {/* KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">کل کاربران</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">{formatPersianNumber(state.users.length)}</div>
          <div className="text-[11px] font-semibold text-[#006B47] mt-0.5">کاربر در سامانه</div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">آنلاین هم‌اکنون</div>
          <div className="text-2xl font-extrabold text-[#006B47] tabular-nums mt-1">{formatPersianNumber(onlineUsers)}</div>
          <div className="text-[11px] text-[#64736C] mt-0.5">{formatPersianNumber(state.users.length ? Math.round((onlineUsers / state.users.length) * 100) : 0)}٪ کاربران فعال</div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">درخواست تایید هویت</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {formatPersianNumber(pendingVerifications.length)}
          </div>
          <div className="text-[11px] text-[#64736C] mt-0.5">در صف بررسی مدیر</div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#8C2D3D] font-semibold">مسدودشده</div>
          <div className="text-2xl font-extrabold text-[#8C2D3D] tabular-nums mt-1">
            {formatPersianNumber(suspendedUsers)}
          </div>
          <div className="text-[11px] text-[#64736C] mt-0.5">اسپم و تخلف</div>
        </div>
      </section>

      {/* Main Users Table */}
      <section className="calm-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-[16px] font-extrabold text-[#111815]">
            فهرست جامع کاربران و مدیریت دسترسی
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'همه' },
              { id: 'verified', label: 'تاییدشده' },
              { id: 'moderators', label: 'ناظران' },
              { id: 'suspended', label: 'محدودشده' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as typeof filter)}
                className={`calm-control px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap cursor-pointer ${
                  filter === t.id
                    ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                    : 'bg-white text-[#43504A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#64736C] absolute right-3 top-3 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو بر اساس نام، @آیدی یا شهر..."
            className="calm-input w-full h-10 pr-9 pl-3 text-[13px]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#DEE5E0] text-[12px] text-[#64736C]">
                <th className="py-2.5 px-2 font-semibold">نام و شناسه</th>
                <th className="py-2.5 px-2 font-semibold">شهر</th>
                <th className="py-2.5 px-2 font-semibold">پست / مسابقه</th>
                <th className="py-2.5 px-2 font-semibold">نقش و وضعیت</th>
                <th className="py-2.5 px-2 font-semibold text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#F9FBFA]">
                  <td className="py-3 px-2">
                    <div className="flex items-center gap-2.5">
                      <FramedAvatar
                        src={u.avatarUrl}
                        initials={u.avatarInitials}
                        tint={u.avatarTint}
                        alt={u.name}
                        isOnline={u.isOnline}
                        size="sm"
                      />
                      <div>
                        <div className="text-[13px] font-bold text-[#111815]">{u.name}</div>
                        <div dir="ltr" className="text-[11px] text-[#64736C] inline-block">
                          {u.handle}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2 text-[12.5px] text-[#43504A]">{u.city}</td>
                  <td className="py-3 px-2 text-[12px] text-[#43504A] tabular-nums">
                    {formatPersianNumber(u.postsCount)} پست · {formatPersianNumber(u.contestsEntered)} مسابقه
                  </td>
                  <td className="py-3 px-2">
                    {u.status === 'suspended' ? (
                      <CalmBadge tone="danger">محدودشده</CalmBadge>
                    ) : u.role !== 'user' ? (
                      <CalmBadge tone="emerald">{getRoleLabel(u.role)}</CalmBadge>
                    ) : (
                      <CalmBadge tone="neutral">{u.verified ? 'تاییدشده' : 'کاربر'}</CalmBadge>
                    )}
                  </td>
                  <td className="py-3 px-2">
                    <div className="flex items-center justify-end gap-1.5">
                      <CalmButton
                        size="sm"
                        variant={u.verified ? 'secondary' : 'primary'}
                        onClick={() => toggleUserVerify(u.id)}
                      >
                        {u.verified ? 'حذف تیک آبی' : 'اعطای تیک آبی'}
                      </CalmButton>
                      {u.role !== 'super_admin' && (
                        <select
                          aria-label={`نقش ${u.name}`}
                          value={u.role}
                          onChange={(event) => setUserRole(u.id, event.target.value as UserRole)}
                          className="calm-input h-8 px-2 text-[11px]"
                        >
                          <option value="user">کاربر</option>
                          <option value="moderator">ناظر محتوا</option>
                          <option value="contest_admin">مدیر مسابقات</option>
                        </select>
                      )}
                      {u.role !== 'super_admin' && (
                        <CalmButton
                          size="sm"
                          variant={u.status === 'suspended' ? 'primary' : 'danger'}
                          onClick={() => toggleUserSuspend(u.id)}
                        >
                          {u.status === 'suspended' ? 'رفع محدودیت' : 'محدودسازی'}
                        </CalmButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Row: Verification Queue + Role Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 calm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[15px] font-extrabold text-[#111815]">
                صف درخواست‌های تایید هویت (نشان سبز)
              </h2>
              <p className="text-[12px] text-[#64736C]">بررسی مدارک هماهنگ‌کنندگان تجمعات و فعالان</p>
            </div>
            <CalmBadge tone="emerald">{formatPersianNumber(pendingVerifications.length)} درخواست</CalmBadge>
          </div>
          {pendingVerifications.length > 0 ? (
            <div className="space-y-2.5">
              {pendingVerifications.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-3 flex-wrap"
                >
                  <div>
                    <div className="text-[13px] font-bold text-[#111815]">
                      {req.name} • {req.roleLabel}
                    </div>
                    <div className="text-[11.5px] text-[#64736C] mt-0.5">{req.statsLabel}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalmButton
                      variant="primary"
                      size="sm"
                      onClick={() => reviewVerificationRequest(req.id, true)}
                    >
                      تایید نشان
                    </CalmButton>
                    <CalmButton
                      variant="secondary"
                      size="sm"
                      onClick={() => reviewVerificationRequest(req.id, false)}
                    >
                      رد
                    </CalmButton>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center text-sm text-[#64736C] bg-[#F7FAF8] rounded-xl">
              تمامی درخواست‌های تایید هویت بررسی شده‌اند.
            </div>
          )}
        </section>

        <section className="xl:col-span-5 calm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-[#111815]">ماتریس دسترسی نقش‌ها</h2>
            <Shield className="w-4 h-4 text-[#006B47]" />
          </div>
          <div className="space-y-2.5 text-[12.5px]">
            <div className="p-3 rounded-xl bg-[#EFF7F2] border border-[#C6E2D2] flex items-center justify-between">
              <strong className="text-[#111815]">سوپرادمین</strong>
              <span className="text-[#005437] font-semibold">دسترسی کامل + امنیت</span>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between">
              <strong className="text-[#111815]">ناظر محتوا</strong>
              <span className="text-[#43504A]">پست، کاوش و گزارش‌ها</span>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between">
              <strong className="text-[#111815]">مدیر مسابقات</strong>
              <span className="text-[#43504A]">طرح سوال و قرعه‌کشی</span>
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};

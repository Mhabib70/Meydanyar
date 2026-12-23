import React from 'react';
import { Database, HardDrive, RotateCcw, Server, Trash2 } from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton, CalmSwitch } from '../ui/CalmKit';

export const AdminSettingsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    toggleSystemSetting,
    runInstantBackup,
    clearSystemCache,
    resetAllDemoData,
  } = store;

  const s = state.systemSettings;

  const services = [
    { name: 'پاسخگویی هسته API', value: '۴۲ ms', status: 'پایدار', icon: <Server className="w-4 h-4 text-[#006B47]" /> },
    { name: 'مصرف پایگاه داده', value: '۳۸٪', status: 'عادی', icon: <Database className="w-4 h-4 text-[#006B47]" /> },
    { name: 'صف پیام‌رسان و اعلان', value: '۰ تاخیر', status: 'فعال', icon: <HardDrive className="w-4 h-4 text-[#006B47]" /> },
  ];

  return (
    <AdminLayout
      store={store}
      title="تنظیمات کلان و امنیت سیستم"
      subtitle="پیکربندی هسته وب‌اپ، پشتیبان‌گیری فوری، کش و گزارش ممیزی مدیران"
      headerRight={<CalmBadge tone="emerald">نسخه سیستم ۲.۴.۱</CalmBadge>}
    >
      {/* Core Services Health */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {services.map((srv) => (
          <div key={srv.name} className="calm-card p-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-[12px] text-[#64736C] font-semibold">{srv.name}</div>
              <div className="text-xl font-extrabold text-[#111815] tabular-nums mt-1">
                {srv.value}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              {srv.icon}
              <CalmBadge tone="emerald">{srv.status}</CalmBadge>
            </div>
          </div>
        ))}
      </section>

      {/* Global Security Toggles */}
      <section className="calm-card p-5 space-y-4">
        <h2 className="text-[16px] font-extrabold text-[#111815]">
          پیکربندی کلان وب‌اپ و امنیت
        </h2>

        {[
          {
            key: 'openRegistration' as const,
            title: 'ثبت‌نام آزاد کاربران جدید',
            desc: 'فعال‌سازی فرم ثبت‌نام در صفحه ورود و احراز پیامکی',
            danger: false,
          },
          {
            key: 'autoSpamFilter' as const,
            title: 'پایش هوشمند محتوای اسپم و تخلف',
            desc: 'فیلتر خودکار دیدگاه‌ها، لینک‌های تبلیغاتی و پست‌های مشکوک',
            danger: false,
          },
          {
            key: 'adminTwoFactor' as const,
            title: 'احراز هویت دومرحله‌ای مدیران (2FA)',
            desc: 'الزامی برای ورود به مرکز فرماندهی و اجرای قرعه‌کشی',
            danger: false,
          },
          {
            key: 'maintenanceMode' as const,
            title: 'حالت نگهداری و تعمیرات (Maintenance Mode)',
            desc: 'مسدودسازی موقت دسترسی کاربران عادی هنگام به‌روزرسانی',
            danger: true,
          },
        ].map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-4 py-2.5 border-b border-[#EDF2EE] last:border-b-0"
          >
            <div>
              <div
                className={`text-[13.5px] font-bold ${
                  item.danger ? 'text-[#8C2D3D]' : 'text-[#111815]'
                }`}
              >
                {item.title}
              </div>
              <div className="text-[12px] text-[#64736C] mt-0.5">{item.desc}</div>
            </div>
            <CalmSwitch
              checked={s[item.key]}
              onChange={() => toggleSystemSetting(item.key)}
              label={item.title}
            />
          </div>
        ))}
      </section>

      {/* Backup & Cache */}
      <section className="calm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[15.5px] font-extrabold text-[#111815]">
              پشتیبان‌گیری و مدیریت حافظه کش
            </h2>
            <CalmBadge tone="emerald">خودکار · هر ۶ ساعت</CalmBadge>
          </div>
          <p className="text-[12px] text-[#64736C] mt-1 tabular-nums">
            آخرین نسخه پشتیبان کامل: {s.lastBackupAt} · حجم کش فعلی: {formatPersianNumber(s.cacheSizeMb)} مگابایت
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <CalmButton variant="primary" size="md" onClick={runInstantBackup}>
            <Database className="w-4 h-4" />
            <span>تهیه نسخه پشتیبان فوری</span>
          </CalmButton>
          <CalmButton variant="secondary" size="md" onClick={clearSystemCache}>
            <Trash2 className="w-4 h-4" />
            <span>پاک‌سازی کش سیستم</span>
          </CalmButton>
          <CalmButton variant="danger" size="md" onClick={resetAllDemoData}>
            <RotateCcw className="w-4 h-4" />
            <span>بازنشانی داده‌ها</span>
          </CalmButton>
        </div>
      </section>

      {/* Audit Log */}
      <section className="calm-card p-5 space-y-3">
        <h2 className="text-[15.5px] font-extrabold text-[#111815]">
          گزارش وقایع و ممیزی مدیران (Audit Log)
        </h2>
        <div className="space-y-2">
          {state.auditLogs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-3 text-[12.5px]"
            >
              <div className="min-w-0">
                <span className="font-semibold text-[#111815]">{log.action}</span>
                <span className="text-[#64736C] mr-2">({log.actor})</span>
              </div>
              <span className="text-[11px] text-[#64736C] whitespace-nowrap">{log.createdAt}</span>
            </div>
          ))}
        </div>
      </section>
    </AdminLayout>
  );
};

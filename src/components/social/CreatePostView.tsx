import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  Image as ImageIcon,
  MapPin,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { toPersianDigits } from '../../utils/hamnavaLogic';
import { CalmButton, FramedAvatar, MediaImage } from '../ui/CalmKit';

const PHOTO_PRESETS = [
  { url: ASSETS.rashtSquare, label: 'میدان شهرداری رشت' },
  { url: ASSETS.azadiTower, label: 'برج آزادی تهران' },
  { url: ASSETS.mirzaMemorial, label: 'یادمان میرزا کوچک‌خان' },
  { url: ASSETS.iranFlag, label: 'پرچم سه‌رنگ ایران' },
];

export const CreatePostView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, createPost, uploadImageFile, saveDraft, deleteDraft, navigate, pushToast } = store;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'post' | 'poll' | 'event'>('post');
  const [content, setContent] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [city, setCity] = useState('رشت، میدان شهرداری');
  const [audience, setAudience] = useState<'public' | 'followers' | 'group'>('public');
  const [groupId, setGroupId] = useState('');
  const memberGroups = state.groups.filter((group) => group.memberIds.includes(state.currentUser.id));

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');
  const [pollOpt4, setPollOpt4] = useState('');
  const [eventDate, setEventDate] = useState('امشب • ساعت ۲۱:۰۰');
  const [eventLocation, setEventLocation] = useState('روبروی عمارت ساعت میدان شهرداری رشت');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true);
    for (const file of files.slice(0, 6 - imageUrls.length)) {
      if (!file.type.startsWith('image/')) {
        pushToast('ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.', 'error');
        continue;
      }
      const url = await uploadImageFile(file);
      if (url) {
        setImageUrls((prev) => [...prev, url].slice(0, 6));
      }
    }
    setUploading(false);
    e.target.value = '';
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'poll' && (!pollQuestion.trim() || !pollOpt1.trim() || !pollOpt2.trim())) {
      pushToast('سوال و حداقل دو گزینه نظرسنجی را کامل کنید.', 'error');
      return;
    }
    if (audience === 'group' && !groupId) {
      pushToast('برای انتشار در گروه، گروه موردنظر را انتخاب کنید.', 'error');
      return;
    }
    setPublishing(true);
    const res = await createPost({
      content,
      city,
      imageUrl: imageUrls[0],
      imageUrls,
      imageAlt: `تصویر ارسالی از ${city}`,
      audience,
      groupId: audience === 'group' ? groupId : undefined,
      poll:
        mode === 'poll' && pollQuestion.trim() && pollOpt1.trim() && pollOpt2.trim()
          ? {
              question: pollQuestion.trim(),
              endsLabel: 'تا ۲۴ ساعت آینده',
              options: [pollOpt1, pollOpt2, pollOpt3, pollOpt4]
                .filter((option) => option.trim())
                .map((option, index) => ({ id: `np-${index + 1}`, text: option.trim(), votes: 0 })),
            }
          : undefined,
      eventInfo:
        mode === 'event'
          ? { dateLabel: eventDate, location: eventLocation }
          : undefined,
    });
    setPublishing(false);
    if (res.ok) navigate('timeline');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Composer (8 cols) */}
      <form onSubmit={handlePublish} className="lg:col-span-8 calm-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('timeline')}
              aria-label="بازگشت"
              className="calm-control w-9 h-9 flex items-center justify-center bg-white cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-[#111815]">ایجاد پست جدید</h1>
              <p className="text-[12px] text-[#64736C]">اشتراک‌گذاری گزارش، تصویر، نظرسنجی یا رویداد</p>
            </div>
          </div>

          <CalmButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => saveDraft({ content, city, imageUrls, audience, groupId: audience === 'group' ? groupId : undefined })}
          >
            ذخیره پیش‌نویس
          </CalmButton>
        </div>

        {/* Mode Tabs & Audience */}
        <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-[#EDF2EE]">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'post', label: 'متن و تصویر', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              { id: 'poll', label: 'نظرسنجی', icon: <BarChart3 className="w-3.5 h-3.5" /> },
              { id: 'event', label: 'رویداد', icon: <Calendar className="w-3.5 h-3.5" /> },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id as typeof mode)}
                className={`calm-control inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                  mode === m.id
                    ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                    : 'bg-white text-[#43504A]'
                }`}
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as typeof audience)}
            aria-label="انتخاب مخاطب"
            className="calm-control h-9 px-3 text-[12px] font-semibold bg-white cursor-pointer"
          >
            <option value="public">عمومی (همه)</option>
            <option value="followers">فقط دنبال‌کنندگان</option>
            <option value="group">اعضای گروه</option>
          </select>
          {audience === 'group' && (
            <select
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              aria-label="انتخاب گروه"
              className="calm-control h-9 px-3 text-[12px] font-semibold bg-white cursor-pointer"
            >
              <option value="">انتخاب گروه</option>
              {memberGroups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          )}
        </div>

        {/* Textarea */}
        <div>
          <textarea
            rows={5}
            maxLength={500}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="گزارش تجمع شبانه یا پیام حمایت خود را بنویسید..."
            className="calm-input w-full p-3.5 text-[14px] leading-relaxed"
          />
          <div className="mt-1 flex items-center justify-between text-[11.5px] text-[#64736C] tabular-nums">
            <span>{toPersianDigits(content.length)} / ۵۰۰</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="موقعیت مکانی"
                className="bg-transparent text-left text-[#006B47] font-semibold focus:outline-none w-44"
              />
            </span>
          </div>
        </div>

        {/* Optional Poll Inputs */}
        {mode === 'poll' && (
          <div className="p-4 rounded-xl bg-[#F7FAF8] border border-[#DEE5E0] space-y-2.5">
            <div className="text-[13px] font-bold">ساخت نظرسنجی جدید</div>
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="سوال نظرسنجی را بنویسید..."
              className="calm-input w-full h-9 px-3 text-[13px]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={pollOpt1}
                onChange={(e) => setPollOpt1(e.target.value)}
                placeholder="گزینه اول"
                className="calm-input h-9 px-3 text-[13px]"
              />
              <input
                type="text"
                value={pollOpt2}
                onChange={(e) => setPollOpt2(e.target.value)}
                placeholder="گزینه دوم"
                className="calm-input h-9 px-3 text-[13px]"
              />
              <input
                type="text"
                value={pollOpt3}
                onChange={(e) => setPollOpt3(e.target.value)}
                placeholder="گزینه سوم (اختیاری)"
                className="calm-input h-9 px-3 text-[13px]"
              />
              <input
                type="text"
                value={pollOpt4}
                onChange={(e) => setPollOpt4(e.target.value)}
                placeholder="گزینه چهارم (اختیاری)"
                className="calm-input h-9 px-3 text-[13px]"
              />
            </div>
          </div>
        )}

        {/* Optional Event Inputs */}
        {mode === 'event' && (
          <div className="p-4 rounded-xl bg-[#F7FAF8] border border-[#DEE5E0] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-[#43504A] mb-1">زمان تجمع</label>
              <input
                type="text"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="calm-input w-full h-9 px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[#43504A] mb-1">محل تجمع</label>
              <input
                type="text"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                className="calm-input w-full h-9 px-3 text-[13px]"
              />
            </div>
          </div>
        )}

        {/* Uploaded / Selected Images Grid */}
        {imageUrls.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {imageUrls.map((url, idx) => (
              <div key={`${url}-${idx}`} className="relative overflow-hidden rounded-xl border border-[#DEE5E0] aspect-[4/3]">
                <button
                  type="button"
                  onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="حذف تصویر"
                  className="absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-lg bg-[#111815]/80 text-white flex items-center justify-center cursor-pointer hover:bg-[#111815]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <MediaImage src={url} alt={`تصویر ${idx + 1}`} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        )}

        {/* Real Upload + Preset Picker */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[12px] font-semibold text-[#43504A]">
              آپلود تصویر واقعی (حداکثر ۶ تصویر، تا ۵ مگابایت) یا انتخاب از آرشیو
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <CalmButton
              type="button"
              variant="soft"
              size="sm"
              disabled={uploading || imageUrls.length >= 6}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'در حال بارگذاری...' : 'بارگذاری از دستگاه'}</span>
            </CalmButton>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {PHOTO_PRESETS.map((p) => {
              const chosen = imageUrls.includes(p.url);
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setImageUrls((prev) =>
                      prev.includes(p.url)
                        ? prev.filter((x) => x !== p.url)
                        : [...prev, p.url].slice(0, 6)
                    )
                  }
                  className={`flex items-center gap-2 p-1.5 pl-3 rounded-lg border text-[11.5px] font-semibold shrink-0 cursor-pointer ${
                    chosen
                      ? 'bg-[#E1F2E9] border-[#006B47] text-[#005437]'
                      : 'bg-white border-[#DEE5E0] text-[#43504A]'
                  }`}
                >
                  <img src={p.url} alt="" className="w-8 h-8 rounded object-cover" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Suggested Hashtags */}
        <div className="flex flex-wrap gap-1.5 pt-2">
          {['#میدان_شهرداری_رشت', '#میرزا_کوچک_خان', '#پرچم_ایران', '#همبستگی_ملی'].map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                if (!content.includes(tag)) setContent((c) => `${c} ${tag}`);
              }}
              className="calm-control px-2.5 py-1 text-[11.5px] font-semibold bg-[#F4F8F6] text-[#006B47] hover:bg-[#E1F2E9] cursor-pointer"
            >
              {tag}
            </button>
          ))}
        </div>

        <div className="pt-3 border-t border-[#EDF2EE] flex items-center justify-end gap-2">
          <CalmButton type="button" variant="secondary" onClick={() => navigate('timeline')}>
            انصراف
          </CalmButton>
          <CalmButton type="submit" variant="primary" size="lg" disabled={publishing || uploading}>
            {publishing ? 'در حال انتشار...' : 'انتشار پست'}
          </CalmButton>
        </div>
      </form>

      {/* Live Preview (4 cols) */}
      <aside className="lg:col-span-4 calm-card p-4 sticky top-20">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[14px] font-bold text-[#111815]">پیش‌نمایش در تایم‌لاین</h2>
          <span className="text-[11px] font-bold text-[#006B47]">زنده</span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#F4F8F6] border border-[#DCE6DF]">
          <div className="flex items-center gap-2.5">
            <FramedAvatar
              src={state.currentUser.avatarUrl}
              initials={state.currentUser.avatarInitials}
              tint={state.currentUser.avatarTint}
              alt={state.currentUser.name}
              isOnline={true}
              size="sm"
            />
            <div>
              <div className="text-[13px] font-bold text-[#111815]">{state.currentUser.name}</div>
              <div className="text-[11px] text-[#64736C]">هم‌اکنون • {city}</div>
            </div>
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#2D3833] whitespace-pre-line">
            {content || 'متن پست شما در این بخش نمایش داده می‌شود...'}
          </p>
          {imageUrls[0] && (
            <MediaImage
              src={imageUrls[0]}
              alt=""
              className="w-full h-40 object-cover rounded-lg mt-2.5 border border-[#DEE5E0]"
            />
          )}
        </div>

        {/* Saved Drafts */}
        {state.drafts.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#EDF2EE] space-y-2">
            <h3 className="text-[13px] font-bold text-[#111815]">
              پیش‌نویس‌های ذخیره‌شده ({toPersianDigits(state.drafts.length)})
            </h3>
            {state.drafts.map((dr) => (
              <div
                key={dr.id}
                className="p-2.5 rounded-lg bg-[#F7FAF8] border border-[#DEE5E0] flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    setContent(dr.content);
                    setCity(dr.city);
                    setImageUrls(dr.imageUrls);
                    setAudience(dr.audience);
                    setGroupId(dr.groupId ?? '');
                  }}
                  className="text-right text-[12px] text-[#111815] truncate flex-1 cursor-pointer hover:text-[#006B47]"
                >
                  {dr.content}
                </button>
                <button
                  type="button"
                  onClick={() => deleteDraft(dr.id)}
                  aria-label="حذف پیش‌نویس"
                  className="text-[#8C2D3D] p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
};

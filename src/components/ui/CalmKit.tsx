import React, { useState } from 'react';
import { CheckCircle2, Info, AlertCircle, X, Image as ImageIcon } from 'lucide-react';
import type { ToastItem } from '../../types/hamnava';

export const BrandLogo: React.FC<{ subtitle?: string; compact?: boolean }> = ({
  subtitle,
  compact = false,
}) => (
  <div className="flex items-center gap-2.5 shrink-0">
    <div className="w-9 h-9 rounded-lg bg-[#006B47] flex items-center justify-center text-white shadow-xs shrink-0">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="M8 9h8" />
        <path d="M8 13h5" />
      </svg>
    </div>
    {!compact && (
      <div className="leading-tight">
        <div className="text-[17px] font-extrabold text-[#111815] whitespace-nowrap tracking-tight">
          میدان یار
        </div>
        {subtitle && (
          <div className="text-[11px] font-medium text-[#64736C] whitespace-nowrap">
            {subtitle}
          </div>
        )}
      </div>
    )}
  </div>
);

interface FramedAvatarProps {
  src?: string;
  initials: string;
  tint?: string;
  alt: string;
  isOnline?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showStatus?: boolean;
}

const sizeMap = {
  xs: { box: 'w-8 h-8', img: 'rounded-[6px]', dot: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5', text: 'text-[11px]' },
  sm: { box: 'w-10 h-10', img: 'rounded-[8px]', dot: 'w-3 h-3 -bottom-0.5 -right-0.5', text: 'text-xs' },
  md: { box: 'w-11 h-11', img: 'rounded-[9px]', dot: 'w-3 h-3 -bottom-0.5 -right-0.5', text: 'text-sm' },
  lg: { box: 'w-14 h-14', img: 'rounded-[10px]', dot: 'w-3.5 h-3.5 -bottom-0.5 -right-0.5', text: 'text-base' },
  xl: { box: 'w-24 h-24', img: 'rounded-[12px]', dot: 'w-4 h-4 bottom-0 -right-0.5', text: 'text-2xl' },
};

export const FramedAvatar: React.FC<FramedAvatarProps> = ({
  src,
  initials,
  tint = '#006B47',
  alt,
  isOnline = false,
  size = 'md',
  showStatus = true,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const s = sizeMap[size];

  return (
    <div className={`relative inline-flex shrink-0 ${s.box} calm-avatar-frame`}>
      {src && !imgFailed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover ${s.img}`}
        />
      ) : (
        <div
          aria-label={alt}
          style={{ backgroundColor: tint }}
          className={`w-full h-full ${s.img} flex items-center justify-center text-white font-bold select-none ${s.text}`}
        >
          {initials}
        </div>
      )}
      {showStatus && (
        <span
          title={isOnline ? 'آنلاین' : 'آفلاین'}
          className={`absolute ${s.dot} rounded-full border-2 border-white ${
            isOnline ? 'bg-[#0C9A63]' : 'bg-[#94A39B]'
          }`}
        />
      )}
    </div>
  );
};

interface VerifiedBadgeProps {
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ className = '' }) => (
  <span
    title="حساب تاییدشده"
    aria-label="حساب تاییدشده"
    className={`inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#006B47] text-white shrink-0 ${className}`}
  >
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  </span>
);

interface CalmButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'soft' | 'danger' | 'danger-solid' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const CalmButton: React.FC<CalmButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const variantClasses: Record<NonNullable<CalmButtonProps['variant']>, string> = {
    primary: 'bg-[#006B47] hover:bg-[#005638] text-white border-[#005C3D]',
    secondary: 'bg-white hover:bg-[#F7FAF8] text-[#111815] border-[#D5DDD8]',
    soft: 'bg-[#E1F2E9] hover:bg-[#D2EBDD] text-[#005437] border-[#A8D5BE]',
    danger: 'bg-[#F9ECEE] hover:bg-[#F2DCE0] text-[#8C2D3D] border-[#EBCED3]',
    'danger-solid': 'bg-[#8C2D3D] hover:bg-[#732331] text-white border-[#732331]',
    ghost: 'bg-transparent hover:bg-[#F1F5F2] text-[#43504A] border-transparent shadow-none',
  };

  const sizeClasses: Record<NonNullable<CalmButtonProps['size']>, string> = {
    sm: 'px-3 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2 text-[13px] min-h-[38px]',
    lg: 'px-5 py-2.5 text-sm min-h-[44px]',
  };

  return (
    <button
      {...props}
      className={`calm-control inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  );
};

interface CalmBadgeProps {
  tone?: 'emerald' | 'danger' | 'warning' | 'neutral';
  children: React.ReactNode;
  className?: string;
}

export const CalmBadge: React.FC<CalmBadgeProps> = ({
  tone = 'emerald',
  children,
  className = '',
}) => {
  const toneClasses = {
    emerald: 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]',
    danger: 'bg-[#F9ECEE] text-[#8C2D3D] border-[#EBCED3]',
    warning: 'bg-[#FBF4E6] text-[#8A5A10] border-[#EBD8B0]',
    neutral: 'bg-[#F1F5F2] text-[#43504A] border-[#D5DDD8]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold border rounded-[6px] whitespace-nowrap shrink-0 ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

interface CalmSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
}

export const CalmSwitch: React.FC<CalmSwitchProps> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-[7px] border p-0.5 transition-colors ${
      checked
        ? 'bg-[#006B47] border-[#005638]'
        : 'bg-[#E2E8E4] border-[#CDD6D0]'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-5 w-5 rounded-[5px] bg-white shadow-xs transition-transform ${
        checked ? '-translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

interface MediaImageProps {
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export const MediaImage: React.FC<MediaImageProps> = ({
  src,
  alt,
  className = '',
  onClick,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#E1F2E9] to-[#F1F5F2] text-[#005437] p-6 ${className}`}
      >
        <ImageIcon className="w-7 h-7 opacity-60" />
        <span className="text-xs font-medium text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      onClick={onClick}
      className={`${className} ${onClick ? 'cursor-zoom-in' : ''}`}
    />
  );
};

export const LightboxModal: React.FC<{
  image: { url: string; alt: string } | null;
  onClose: () => void;
}> = ({ image, onClose }) => {
  if (!image) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="نمایش بزرگ تصویر"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#DEE5E0]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن تصویر"
          className="absolute top-3 left-3 z-10 w-10 h-10 rounded-lg bg-white/95 border border-[#DEE5E0] flex items-center justify-center text-[#111815] hover:bg-[#F4F7F5] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <MediaImage
          src={image.url}
          alt={image.alt}
          className="w-full max-h-[80vh] object-contain bg-[#111815]"
        />
        <div className="px-4 py-3 text-sm font-medium text-[#43504A] bg-white border-t border-[#DEE5E0]">
          {image.alt}
        </div>
      </div>
    </div>
  );
};

export const ToastContainer: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 lg:right-auto lg:w-96 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const toneMap = {
          success: {
            wrap: 'bg-white border-[#A8D5BE] text-[#005437]',
            icon: <CheckCircle2 className="w-4 h-4 shrink-0 text-[#006B47]" />,
          },
          error: {
            wrap: 'bg-white border-[#EBCED3] text-[#8C2D3D]',
            icon: <AlertCircle className="w-4 h-4 shrink-0 text-[#8C2D3D]" />,
          },
          info: {
            wrap: 'bg-white border-[#D5DDD8] text-[#111815]',
            icon: <Info className="w-4 h-4 shrink-0 text-[#006B47]" />,
          },
        }[toast.tone];

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-[13px] font-semibold ${toneMap.wrap}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toneMap.icon}
              <span className="leading-snug">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="بستن پیام"
              className="p-1 text-[#64736C] hover:text-[#111815] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

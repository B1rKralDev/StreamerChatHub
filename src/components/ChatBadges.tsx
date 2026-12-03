import { useState } from 'react';
import type { ChatBadge } from '../shared/types';

interface ChatBadgesProps {
  badges: ChatBadge[];
  iconSizeClass?: string;
  textClass?: string;
}

function RoleBadgeSvg({
  type,
  label,
  sizeClass,
}: {
  type: string;
  label: string;
  sizeClass: string;
}) {
  const normalized = type.toLowerCase();

  // Broadcaster / Yayıncı: Emerald broadcast badge with camera silhouette
  if (normalized === 'broadcaster') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#53FC18" />
        <path
          d="M4.2 6.2a1.2 1.2 0 0 1 1.2-1.2h4.8a1.2 1.2 0 0 1 1.2 1.2v1.3l2.4-1.5a.5.5 0 0 1 .75.43v5.14a.5.5 0 0 1-.75.43l-2.4-1.5v1.3a1.2 1.2 0 0 1-1.2 1.2H5.4a1.2 1.2 0 0 1-1.2-1.2V6.2Z"
          fill="#090B0E"
        />
      </svg>
    );
  }

  // Moderator / Mod: Green shield + sword
  if (normalized === 'moderator' || normalized === 'mod') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#00B84D" />
        <path
          d="M12.9 4.5 13.5 5.1 7.9 10.7l1.3 1.3-.9.9-1.5-1.5-1.6 1.6-.9-.9 1.6-1.6-1.5-1.5.9-.9 1.3 1.3L12.9 4.5Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // VIP: Purple/Magenta faceted diamond gem
  if (normalized === 'vip') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#9333EA" />
        <path
          d="M5.4 5h7.2l2.1 3.2L9 14 3.3 8.2 5.4 5Z"
          fill="#F0ABFC"
        />
        <path
          d="M3.3 8.2h11.4L9 14 3.3 8.2Z"
          fill="#E879F9"
          opacity="0.7"
        />
      </svg>
    );
  }

  // Founder / Kurucu: Golden crown crest
  if (normalized === 'founder') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#B45309" />
        <path
          d="M3.5 12.2 4.3 6.2 7.2 8.7 9 5.2l1.8 3.5 2.9-2.5.8 6H3.5Zm0 1.1h11v1.2h-11v-1.2Z"
          fill="#FACC15"
        />
      </svg>
    );
  }

  // Sub Gifter / Hediye: Sky-blue gift box
  if (
    normalized === 'sub_gifter' ||
    normalized === 'sub_gifter_tier' ||
    normalized === 'gift' ||
    normalized.includes('gifter')
  ) {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#0284C7" />
        <path
          d="M4 7.3h10v2H4v-2Zm.8 2.6h3.6v4.3H4.8V9.9Zm4.8 0h3.6v4.3H9.6V9.9Zm-1.9-5a1.5 1.5 0 0 1 1.3 2H6.6a1.4 1.4 0 0 1 1.1-2Zm2.6 0a1.4 1.4 0 0 1 1.1 2H9a1.5 1.5 0 0 1 1.3-2Z"
          fill="#E0F2FE"
        />
      </svg>
    );
  }

  // OG: Warm amber hexagon emblem
  if (normalized === 'og') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#EA580C" />
        <path
          d="M9 3.6 13.7 6.3v5.4L9 14.4 4.3 11.7V6.3L9 3.6Z"
          fill="#FDBA74"
          opacity="0.28"
        />
        <text
          x="9"
          y="11.6"
          textAnchor="middle"
          fontSize="7"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          fill="#FFFFFF"
        >
          OG
        </text>
      </svg>
    );
  }

  // Verified / Doğrulanmış: Teal/Blue checkmark seal
  if (normalized === 'verified') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <circle cx="9" cy="9" r="7.5" fill="#0EA5E9" />
        <path
          d="m6 9.1 2 2.1 4.2-4.4"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Staff / Yetkili: Wrench badge
  if (normalized === 'staff') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#334155" />
        <path
          d="M11.6 4.3a3 3 0 0 0-3.7 3.8L4.4 11.6a1 1 0 0 0 1.4 1.4l3.5-3.5a3 3 0 0 0 3.8-3.7l-1.5 1.5-1.4-1.4 1.4-1.6Z"
          fill="#FBBF24"
        />
      </svg>
    );
  }

  // Sidekick: Electric lime bolt badge
  if (normalized === 'sidekick') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#3F6212" />
        <path d="M10.1 3.5 5.3 9.7h3.4l-.8 4.8 4.8-6.2H9.3l.8-4.8Z" fill="#BEF264" />
      </svg>
    );
  }

  // Subscriber / Member fallback star badge (e.g. Chatroom ID only or YouTube member without custom thumb)
  if (normalized === 'subscriber' || normalized === 'member') {
    return (
      <svg
        viewBox="0 0 18 18"
        className={`inline-block align-middle shrink-0 ${sizeClass}`}
        role="img"
        aria-label={label}
      >
        <title>{label}</title>
        <rect width="18" height="18" rx="4" fill="#15803D" />
        <path
          d="m9 3.8 1.55 3.15 3.47.5-2.51 2.45.59 3.46L9 11.73l-3.1 1.63.59-3.46-2.51-2.45 3.47-.5L9 3.8Z"
          fill="#53FC18"
        />
      </svg>
    );
  }

  // Generic badge icon fallback for any other platform badge
  return (
    <svg
      viewBox="0 0 18 18"
      className={`inline-block align-middle shrink-0 ${sizeClass}`}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <rect width="18" height="18" rx="4" fill="#475569" />
      <circle cx="9" cy="9" r="3.4" fill="#E2E8F0" />
    </svg>
  );
}

function SingleBadge({
  badge,
  iconSizeClass,
}: {
  badge: ChatBadge;
  iconSizeClass: string;
}) {
  const [failed, setFailed] = useState(false);

  if (badge.imageUrl && !failed) {
    return (
      <img
        src={badge.imageUrl}
        alt={badge.label}
        title={badge.label}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`inline-block align-middle object-contain shrink-0 rounded-[2px] ${iconSizeClass}`}
      />
    );
  }

  return (
    <RoleBadgeSvg
      type={badge.type}
      label={badge.label}
      sizeClass={iconSizeClass}
    />
  );
}

export function ChatBadges({
  badges,
  iconSizeClass = 'w-4 h-4',
}: ChatBadgesProps) {
  if (!badges || badges.length === 0) return null;

  return (
    <span className="inline-flex items-center gap-1 align-middle">
      {badges.map((badge, idx) => (
        <SingleBadge
          key={`${badge.type}-${badge.label}-${idx}`}
          badge={badge}
          iconSizeClass={iconSizeClass}
        />
      ))}
    </span>
  );
}

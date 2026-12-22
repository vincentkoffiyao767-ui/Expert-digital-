import React, { useState } from 'react';
import { getInitials } from '../../utils/format';

interface AvatarProps {
  src?: string;
  firstName: string;
  lastName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-xl',
};

const BG_PALETTE = [
  'bg-[#101B35] text-white',
  'bg-blue-700 text-white',
  'bg-slate-700 text-white',
  'bg-emerald-700 text-white',
  'bg-indigo-700 text-white',
];

export const Avatar: React.FC<AvatarProps> = ({
  src,
  firstName,
  lastName = '',
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const initials = getInitials(firstName, lastName);
  const colorIdx = (firstName.charCodeAt(0) + (lastName.charCodeAt(0) || 0)) % BG_PALETTE.length;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${firstName} ${lastName}`.trim()}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-lg object-cover object-top border border-slate-200 dark:border-slate-700 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${firstName} ${lastName}`.trim()}
      className={`${SIZE_CLASSES[size]} ${BG_PALETTE[colorIdx]} shrink-0 rounded-lg font-display font-semibold flex items-center justify-center select-none ${className}`}
    >
      {initials}
    </div>
  );
};

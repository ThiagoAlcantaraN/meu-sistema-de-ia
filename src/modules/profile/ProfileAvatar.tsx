import React from 'react';
import { PROFILE } from './profileData';

const SIZES = {
  sm: 'h-9 w-9 ring-2',
  md: 'h-16 w-16 ring-[3px]',
  xl: 'h-20 w-20 ring-[3px]',
  lg: 'h-36 w-36 ring-4',
} as const;

interface ProfileAvatarProps {
  size?: keyof typeof SIZES;
  className?: string;
}

/** Foto de perfil em círculo, reutilizada no menu, na Home e na página "Quem sou eu". */
export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({ size = 'md', className = '' }) => (
  <img
    src={PROFILE.photo}
    alt={PROFILE.photoAlt}
    width={400}
    height={400}
    className={`shrink-0 rounded-full object-cover ring-white shadow-sm ${SIZES[size]} ${className}`}
  />
);

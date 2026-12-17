import type { AccessProfile } from '../types/domain';

/**
 * Hierarquia e matriz de permissões RBAC.
 * Define exatamente quais classificações de chunks cada perfil pode recuperar.
 */
export const RBAC_PERMISSIONS: Record<AccessProfile, AccessProfile[]> = {
  'Público Interno': ['Público Interno'],
  Engenharia: ['Público Interno', 'Engenharia'],
  'Jurídico & Compliance': ['Público Interno', 'Jurídico & Compliance'],
  'Diretoria & Segurança': [
    'Público Interno',
    'Engenharia',
    'Jurídico & Compliance',
    'Diretoria & Segurança',
  ],
};

export const ACCESS_PROFILES: AccessProfile[] = [
  'Público Interno',
  'Engenharia',
  'Jurídico & Compliance',
  'Diretoria & Segurança',
];

/**
 * Verifica se um perfil RBAC de usuário possui autorização para acessar um chunk.
 */
export function isChunkAuthorized(
  userProfile: AccessProfile,
  chunkProfile: AccessProfile
): boolean {
  const allowed = RBAC_PERMISSIONS[userProfile] ?? ['Público Interno'];
  return allowed.includes(chunkProfile);
}

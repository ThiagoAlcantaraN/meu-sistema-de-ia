import type { AccessProfile } from '../types/domain';

/**
 * Hierarquia e matriz de permissões RBAC.
 * Define exatamente quais classificações de chunks cada perfil pode recuperar.
 * O Cliente é alguém de fora da empresa: só vê o que foi liberado para ele, e nem o
 * Público Interno (qualquer pessoa que trabalha aqui) entra nessa conta.
 */
export const RBAC_PERMISSIONS: Record<AccessProfile, AccessProfile[]> = {
  Cliente: ['Cliente'],
  'Público Interno': ['Cliente', 'Público Interno'],
  Engenharia: ['Cliente', 'Público Interno', 'Engenharia'],
  'Jurídico & Compliance': ['Cliente', 'Público Interno', 'Jurídico & Compliance'],
  'Diretoria & Segurança': [
    'Cliente',
    'Público Interno',
    'Engenharia',
    'Jurídico & Compliance',
    'Diretoria & Segurança',
  ],
};

export const ACCESS_PROFILES: AccessProfile[] = [
  'Cliente',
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

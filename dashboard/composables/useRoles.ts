/**
 * Rôles des utilisateurs : libellé en français, description et droits, définis une seule fois.
 * Les noms techniques (ADMIN, OPERATOR, VIEWER) restent ceux de l'API et du journal d'audit.
 */
export type Role = 'ADMIN' | 'OPERATOR' | 'VIEWER';

const ROLES: Record<Role, { label: string; description: string; manageTeam: boolean; manageOps: boolean; replay: boolean }> = {
  ADMIN: {
    label: 'Administrateur',
    description: "Contrôle total : gestion de l'équipe, des clés d'API, des destinations et des planifications.",
    manageTeam: true,
    manageOps: true,
    replay: true,
  },
  OPERATOR: {
    label: 'Opérateur',
    description: 'Exploitation au quotidien : événements, rejeux de la file DLQ, destinations et planifications.',
    manageTeam: false,
    manageOps: true,
    replay: true,
  },
  VIEWER: {
    label: 'Lecteur',
    description: 'Consultation seule des journaux, des indicateurs et du journal d’audit, sans droit de modification.',
    manageTeam: false,
    manageOps: false,
    replay: false,
  },
};

export const roleInfo = (role: string) =>
  ROLES[role as Role] ?? { label: role || 'Inconnu', description: '', manageTeam: false, manageOps: false, replay: false };

export const ROLE_OPTIONS: Array<{ value: Role; label: string; hint: string }> = [
  { value: 'ADMIN', label: 'Administrateur', hint: "accès total et gestion de l'équipe" },
  { value: 'OPERATOR', label: 'Opérateur', hint: 'flux, rejeux et planifications' },
  { value: 'VIEWER', label: 'Lecteur', hint: 'consultation seule' },
];

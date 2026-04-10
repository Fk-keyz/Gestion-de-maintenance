// Model/permission.model.ts

export interface Permission {
  id?: number;
  name: string;
  description?: string;
  category?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Role {
  id?: number;
  name: string;
  description?: string;
  permissions: Permission[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RoleWithPermissions {
  id?: number;
  name: string;
  description?: string;
  permissionNames: string[];
  userCount?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RolePermissionDTO {
  roleId: number;
  permissionIds: number[];
}

export interface MenuPermission {
  menuKey: string;
  menuName: string;
  icon?: string;
  parent?: string;
  requiredPermissions: string[];
  roles?: string[]; // Rôles autorisés (pour rétrocompatibilité)
}

export interface PermissionCategory {
  name: string;
  displayName: string;
  permissions: Permission[];
  menus?: MenuPermission[];
}

export const PERMISSION_CATEGORIES: PermissionCategory[] = [
  {
    name: 'DASHBOARD',
    displayName: 'Tableau de Bord',
    permissions: [
      { name: 'view_dashboard', description: 'Voir le tableau de bord' }
    ],
    menus: [
      { menuKey: 'dashboard', menuName: 'Tableau de Bord', requiredPermissions: ['view_dashboard'] }
    ]
  },
  {
    name: 'ORGANISATION',
    displayName: 'Organisation',
    permissions: [
      { name: 'manage_filiales', description: 'Gérer les filiales' },
      { name: 'manage_sfd', description: 'Gérer les SFD' },
      { name: 'manage_agences', description: 'Gérer les agences' }
    ],
    menus: [
      { menuKey: 'filiales', menuName: 'Filiales', requiredPermissions: ['manage_filiales'] },
      { menuKey: 'sfd', menuName: 'SFD', requiredPermissions: ['manage_sfd'] },
      { menuKey: 'agences', menuName: 'Agences', requiredPermissions: ['manage_agences'] }
    ]
  },
  {
    name: 'ACTIVITES',
    displayName: 'Activités',
    permissions: [
      { name: 'manage_prestations', description: 'Gérer les prestations' },
      { name: 'view_realisations', description: 'Voir les réalisations' }
    ],
    menus: [
      { menuKey: 'prestation', menuName: 'Planning', requiredPermissions: ['manage_prestations'] },
      { menuKey: 'realisations', menuName: 'Réalisations', requiredPermissions: ['view_realisations'] }
    ]
  },
  {
    name: 'PARAMETRAGE',
    displayName: 'Paramétrage',
    permissions: [
      { name: 'manage_parameters', description: 'Gérer les paramètres' },
      { name: 'manage_solutions', description: 'Gérer les solutions' },
      { name: 'manage_villes', description: 'Gérer les villes' },
      { name: 'manage_pays', description: 'Gérer les pays' },
      { name: 'manage_types', description: 'Gérer les types' },
      { name: 'manage_categories', description: 'Gérer les catégories' },
      { name: 'manage_acteurs', description: 'Gérer les acteurs' },
      { name: 'manage_statuts', description: 'Gérer les statuts' },
      { name: 'manage_urgences', description: 'Gérer les urgences' },
      { name: 'manage_adurgences', description: 'Gérer les AD urgences' },
      { name: 'manage_typeRapports', description: 'Gérer les types de rapports' }
    ],
    menus: [
      { menuKey: 'solution', menuName: 'Solutions', requiredPermissions: ['manage_solutions'] },
      { menuKey: 'ville', menuName: 'Villes', requiredPermissions: ['manage_villes'] },
      { menuKey: 'pays', menuName: 'Pays', requiredPermissions: ['manage_pays'] },
      { menuKey: 'type', menuName: 'Types', requiredPermissions: ['manage_types'] },
      { menuKey: 'categorie', menuName: 'Catégories', requiredPermissions: ['manage_categories'] },
      { menuKey: 'acteur', menuName: 'Acteurs', requiredPermissions: ['manage_acteurs'] },
      { menuKey: 'statut', menuName: 'Statuts', requiredPermissions: ['manage_statuts'] },
      { menuKey: 'urgence', menuName: 'Urgences', requiredPermissions: ['manage_urgences'] },
      { menuKey: 'adurgence', menuName: 'AD Urgences', requiredPermissions: ['manage_adurgences'] },
      { menuKey: 'typeRapport', menuName: 'Types Rapports', requiredPermissions: ['manage_typeRapports'] }
    ]
  },
  {
    name: 'RAPPORTS',
    displayName: 'Rapports',
    permissions: [
      { name: 'view_reports', description: 'Voir les rapports' }
    ],
    menus: [
      { menuKey: 'rapport', menuName: 'Rapports', requiredPermissions: ['view_reports'] }
    ]
  },
  {
    name: 'SECURITE',
    displayName: 'Sécurité',
    permissions: [
      { name: 'manage_users', description: 'Gérer les utilisateurs' },
      { name: 'manage_profile', description: 'Gérer son profil' },
      { name: 'manage_roles', description: 'Gérer les rôles' },
      { name: 'manage_permissions', description: 'Gérer les permissions' }
    ],
    menus: [
      { menuKey: 'utilisateur', menuName: 'Utilisateurs', requiredPermissions: ['manage_users'] },
      { menuKey: 'roles', menuName: 'Rôles', requiredPermissions: ['manage_roles'] },
      { menuKey: 'profile', menuName: 'Profil', requiredPermissions: ['manage_profile'] }
    ]
  }
];
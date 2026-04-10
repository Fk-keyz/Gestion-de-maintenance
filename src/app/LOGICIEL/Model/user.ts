// user.model.ts
export enum UserRole {
  ADMIN = 'ADMIN',
  USER = 'USER',
  CE = 'CE',
  DGAP = 'DGAP',
  DSL = 'DSL',
  SUPPORT = 'SUPPORT'
}

export interface User {
  id: number;
  publicId: string;
  accessToken?: string;
  type?: string;
  tokenType?: string;
  nom: string;
  fullName?: string;
  username: string;
  filialeNom?: string;
  email?: string;
  roles: string;
  enable: boolean;
  filiale?: string;
  observation?: string;
  createdAt?: Date;
  lastModifiedAt?: Date;
  premiereConnexion?: boolean;
}


// Dans votre fichier Model/client.ts
export interface UserIntervenant {
  id?: number;           // optionnel
  publicId: string;      // requis
  fullName: string;      // requis
  username?: string;     // optionnel
  email?: string;        // optionnel
  role: string;          // requis
  enable?: boolean;      // optionnel
  filiale?: any;         // optionnel
  createdAt?: Date;      // optionnel
  updatedAt?: Date;      // optionnel
  nom?: string;          // optionnel
  prenom?: string;       // optionnel
}

export interface LoginDTO {
  username: string;
  password: string;
}

export interface AuthenticationResponse {
  filiale: any;
  id: any;
  fullName: any;
  email: any;
  token: string;
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  expiresIn?: number;
  user?: User;
  roles?: string[];
  accessTokenType?: string;
  username?: string;
  premiereConnexion?: boolean; // NOUVEAU CHAMP
}

export interface PasswordDTO {
  currentPassword: string;
  newPassword: string;
  confirmPassword?: string;
  userId?: string; // NOUVEAU CHAMP POUR L'API
}

export interface UserDTO {
  id?: number;
  publicId?: string;
  username: string;
  email?: string;
  password?: string;
  roles: string;
  nom: string;
  fullName?: string;
  enable?: boolean;
  filiale?: string;
  observation?: string;
  premiereConnexion?: boolean;
}

// Dans ../../Model/user.ts

export interface UserRoleResponse {
  id: number;
  publicId: string;
  fullName: string;  // Changé de 'nom' à 'fullName' pour correspondre à l'API
  username: string;
  email: string | null;  // Peut être null de l'API
  roles: string;
  enable: boolean;
  filiale?: string;
  observation?: string;
  premiereConnexion?: boolean;
  createdAt?: Date;
  lastModifiedAt?: Date;
}

export interface RoleDTO {
  id?: number;
  name: string;
}

export interface HistoryResponse {
  id: number;
  action: string;
 user: User;
   timestamp: Date;
  details?: string;
}

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  [UserRole.ADMIN]: [
    'view_dashboard', 'manage_filiales', 'manage_sfd', 'manage_agences',
    'manage_prestations', 'manage_parameters', 'view_reports', 'manage_users',
    'manage_profile', 'manage_solutions', 'manage_villes', 'manage_pays',
    'manage_types', 'manage_categories', 'manage_acteurs', 'manage_statuts',
    'manage_urgences', 'manage_typeRapports', 'manage_adurgences','view_realisations','manage_roles','manage_mails','view_annulers'
  ],
  [UserRole.DGAP]: [
    'view_dashboard', 'manage_filiales', 'manage_sfd', 'manage_agences',
    'manage_prestations', 'manage_parameters', 'view_reports', 'manage_profile',
    'manage_solutions', 'manage_villes', 'manage_pays', 'manage_types',
    'manage_categories', 'manage_acteurs', 'manage_statuts', 'manage_typeRapports',
    'manage_adurgences','manage_profile','view_realisations','manage_urgences','view_annulers','manage_adurgences'
  ],
  [UserRole.DSL]: [
  'view_dashboard', 'manage_filiales', 'manage_sfd', 'manage_agences',
    'manage_prestations', 'manage_parameters', 'view_reports', 'manage_profile',
    'manage_solutions', 'manage_villes', 'manage_pays', 'manage_types',
    'manage_categories', 'manage_acteurs', 'manage_statuts', 'manage_typeRapports',
    'manage_adurgences','manage_profile','view_realisations','manage_urgences','view_annulers','manage_adurgences', 'manage_users'
  ],
  [UserRole.CE]: [
    'view_dashboard', 'manage_sfd', 'manage_agences', 'manage_prestations',
    'manage_users', 'manage_profile', 'manage_solutions',
    'manage_villes', 'manage_pays', 'manage_types', 'manage_categories',
    'manage_acteurs', 'manage_statuts', 'manage_urgences', 'manage_typeRapports','view_realisations'
  ],
  [UserRole.USER]: [
    'view_dashboard', 'manage_profile', 'manage_urgences'
  ],
  [UserRole.SUPPORT]: [
    'view_dashboard', 'manage_agences', 'manage_prestations',
    'manage_users', 'manage_profile', 'manage_solutions',
    'manage_villes', 'manage_pays', 'manage_types', 'manage_categories',
    'manage_acteurs', 'manage_statuts', 'manage_typeRapports','view_realisations', 'manage_urgences'
  ],
};

// Interface pour le modèle de profil
export interface ProfileData {
  id: number;
  publicId: string;
  nom: string;
  username: string;
  email?: string;
  roles: string;
  enable: boolean;
  filiale?: string;
  observation?: string;
  createdAt?: Date;
  lastModifiedAt?: Date;
   premiereConnexion?: boolean; // AJOUTER CETTE LIGNE

}

export interface UpdateProfileRequest {
  publicId: string;
  nom: string;
  username: string;
  email?: string;
  filiale?: string;
  observation?: string;

    premiereConnexion?: boolean; // AJOUTER CETTE LIGNE

}

export interface ProfileResponse {
  success: boolean;
  message: string;
  user?: any;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword?: string;
  userId?: string;
    premiereConnexion?: boolean;

}

// Interface pour la réponse de modification de mot de passe
export interface ChangePasswordResponse {
  success: boolean;
  message: string;
  premiereConnexion?: boolean;
}
export interface BackendUserDTO {
  fullName?: string;
  username: string;
  password?: string;
  roles: string;
  enable?: boolean;
  filiale?: string;
  email?: string;
  observation?: string;
  publicId?: string;
  premiereConnexion?: boolean; // AJOUTER CETTE LIGNE
}




export interface ProfilUserDTO {
  fullName: string;
  username: string;
  email: string | null;
  publicId: string;
}
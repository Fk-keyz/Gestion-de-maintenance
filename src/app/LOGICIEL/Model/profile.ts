// profile.model.ts
export interface ProfileData {
  premiereConnexion?: boolean;
  id: number;
  publicId: string;
  nom: string;
  username: string;
  email: string;
  roles: string;
  enable: boolean;
  filiale: string;
  observation: string;
  createdAt?: Date;
  lastModifiedAt?: Date;
}

export interface UpdateProfileRequest {
  nom: string;
  username: string;
  email: string;
  filiale: string;
  observation: string;
  premiereConnexion?:boolean;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ProfileResponse {
  success: boolean;
  message: string;
  user?: ProfileData;
}
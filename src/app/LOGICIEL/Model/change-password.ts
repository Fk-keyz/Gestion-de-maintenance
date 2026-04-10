

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  userId: string; // UUID de l'utilisateur
}

export interface ChangePasswordResponse {
  message: string;
  status: string;
}


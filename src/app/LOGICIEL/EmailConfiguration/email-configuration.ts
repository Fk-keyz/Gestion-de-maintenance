// models/email-configuration.model.ts
export interface EmailConfiguration {
  id?: number;
  publicId?: string;          // uuid
  host: string;
  port: number;
  username: string;
  password: string;
  protocol: string;
  smtpAuth: boolean;
  startTls: boolean;
  fromEmail: string;
  actif: boolean;
  status?: 'SUPPRIMER' | 'ACTIF' | 'INACTIF' | string;  // Statut selon votre exemple
  createdAt?: string;          // format date-time
  updatedAt?: string;          // format date-time
}

export interface ApiResponse<T> {
  code: number;                // Code de retour (0 = succès)
  description: string;         // Description du résultat
  data: T;                     // Les données retournées
}

// Types spécifiques pour les différentes réponses
export type EmailConfigurationResponse = ApiResponse<EmailConfiguration>;
export type EmailConfigurationListResponse = ApiResponse<EmailConfiguration[]>;
import { CategoriePrestation } from "./categorie-prestation";

export interface Prestation {
  remarques: never[];
  rapports: never[];
  id: any;
  client: any;
  valide: boolean;
  publicId?: string;
  libelle: string;
  nom?: string;
  prenom?: string;
  dateDebut: Date | string;
  dateFin?: Date | string;
  dateDebutEffective? : Date | string;
  dateFinEffective? : Date | string;
  statut: string;

  solution: {
    libelle: any;
    publicId: string;
    nom?: string;
  };
  typePrestation: {
    publicId: string;
    libelle?: string;
    categoriePrestation?: CategoriePrestation;
  };
  agence: {
    ceId: any;
    chargeExploitation: any;
    libelle: string | undefined;
    publicId: string;
    nom?: string;
    client?: {
      userIntervenants: any;
      publicId?: string;
      nom?: string;
      centralise?: boolean;
    };
  };
  createdAt?: Date;
  updatedAt?: Date;
  observations?: Observation[];
  // NOUVEAUX CHAMPS
  versionSolution?: string;
  priorite?: 'URGENT' | 'NON_URGENT';  // ✅ Présent
  planificateurs?: string;         // Ceux qui ont planifié
  realisateurs?: string;           // Ceux qui ont réalisé
  clientNom?: string;              // Nom du client
  nombreJour?: number;             // Nombre de jours entre dateDebut et dateFin
  userId?: number;                 // ID de l'utilisateur créateur
  cloture?: boolean;               // Indique si la prestation est clôturée
  dateCloture?: Date | string;

}
export interface ApiResponse<T> {
  code: number;
  description: string;
  data: T;
}

export interface BaseResponse<T> {
  code: number;
  description: string;
  data: T;
}

export interface PaginatedBaseResponse<T> {
  code: number;
  description: string;
  data: {
    content: T[];
    totalElements: number;
    totalPages: number;
    size: number;
    number: number;
    first: boolean;
    last: boolean;
    empty: boolean;
  };
}

export interface Observation {
  id?: number;
  publicId?: string;
  libelle: string;
  date: string | Date;
  description?: string;
  prestation?: {
    publicId: string;
    libelle?: string;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PrestationPanierItem {
  agence: {
    publicId: string;
    nom: string;
  };
  solution: {
    publicId: string;
    nom: string;
  };
  dateDebut: string | Date;
  dateFin?: string | Date;
   dateDebutEffective? : Date | string;
  dateFinEffective? : Date | string;
}

export interface PrestationMultipleRequest {
  items: Array<{
    agenceId: string;
    solutionId: string;
    dateDebut: string;
    dateFin?: string;
    dateDebutEffective?: string;
    dateFinEffective?: string;
  }>;
  typePrestationId: string;
  libelle: string;        // ← Utilisé dans chaque prestation
  versionSolution?: string;
  planificateurs?: string;
  realisateurs?: string;
  priorite: 'URGENT' | 'NON_URGENT';
  clientNom?: string;
  userId?: number | null;
}

export interface PrestationSolutionAgenceDTO {
  prestations: Array<{
    solutionPublicId: string;
    agencePublicId: string;
    dateDebut: string;
    dateFin?: string;
    libelle: string;
    nom: string;
  }>;
  typePrestation: {
    publicId: string;
    libelle?: string;
  };
  statut?: string;
}

export interface RapportAPI {
  publicId?: string;
  fileName?: string;
  prestation?: {
    publicId: string;
    libelle?: string;
  };
  typeRapport?: {
    publicId: string;
    libelle?: string;
  };
  fichier?: string;
  createdAt?: string;
  updatedAt?: string;
  fileUrl?: string;
}

export interface RapportRequest {
  prestationPublicId: string;
  typeRapportPublicId: string;
  file: File;
  titre?: string;
  date?: string;
  description?: string;
}

export interface RapportDisplay {
  publicId?: string;
  titre?: string;
  date?: string;
  description?: string;
  fichier?: string;
  typeRapport?: {
    publicId: string;
    libelle?: string;
  };
  prestation?: {
    publicId: string;
    libelle?: string;
  };
  createdAt?: string;
  updatedAt?: string;
  fileUrl?: string;
  fileName?: string;
}

export interface Rapport {
  publicId?: string;
  titre?: string;
  date?: string;
  description?: string;
  fichier?: string;
  prestation?: {
    publicId: string;
    libelle?: string;
  };
  typeRapport?: {
    publicId: string;
    libelle?: string;
  };
  createdAt?: string;
  updatedAt?: string;
  fileUrl?: string;
}

// Dans votre modèle, créez une interface dédiée
export interface SavePrestationSolutionAgenceUpdateRequest {
  prestations: Array<{
    solutionPublicId: string;
    agencePublicId: string;
    dateDebut: string;
    dateFin: string | null;
    dateDebutEffective?: string | null;
    dateFinEffective?: string | null;
  }>;
  libelle: string;
  nom: string;
  typePrestation: {
    publicId: string;
  };
  statut: string;  // ← Seulement celui-ci
  versionSolution: string;
  priorite: string;
  planificateurs: string;
  force: boolean;
}


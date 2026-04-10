export interface Ville {
  nom: any;
  id?: number;
  publicId: string;
  libelle: string;
  pays?: Pays;
  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
  createdAt?: Date;
  updatedAt?: Date;
}

export interface VilleRequest {
  libelle: string;
  paysPublicId: string;
  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
}

// Format pour l'API backend
export interface VilleBackendRequest {
  libelle: string;
  pays: {
    publicId: string;
  };
  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
}

// Fonction pour convertir
export function toBackendRequest(villeRequest: VilleRequest): VilleBackendRequest {
  return {
    libelle: villeRequest.libelle,
    pays: {
      publicId: villeRequest.paysPublicId
    },
    status: villeRequest.status
  };
}


export function getVilleNom(ville: Ville): string {
  return ville.libelle || '';
}


export interface Pays {
  id?: number;
  publicId: string;
  libelle: string;
  status?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export enum VilleStatus {
  SUPPRIMER = 'SUPPRIMER',
  DISPONIBLE = 'DISPONIBLE',
  MODIFIER = 'MODIFIER'
}

export interface ApiResponse<T> {
  code: number;
  description: string;
  timestamp?: string;
  data: T;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
  pageable?: any;
}

export interface PaginatedApiResponse<T> {
  code: number;
  description: string;
  data: PageResponse<T>;
}

export interface PageRequest {
  page: number;
  size: number;
  sort?: string;
  direction?: 'asc' | 'desc';
  searchTerm?: string;
}
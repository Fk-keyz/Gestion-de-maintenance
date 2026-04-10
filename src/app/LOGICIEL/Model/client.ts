import { Agence } from "./agence";

export interface Page<T> {
  content: T[];
  pageable: {
    pageNumber: number;
    pageSize: number;
    sort: {
      empty: boolean;
      sorted: boolean;
      unsorted: boolean;
    };
    offset: number;
    paged: boolean;
    unpaged: boolean;
  };
  last: boolean;
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
  sort: {
    empty: boolean;
    sorted: boolean;
    unsorted: boolean;
  };
  first: boolean;
  numberOfElements: number;
  empty: boolean;
}

export interface PaginationParams {
  page: number;
  size: number;
  sort?: string;
  direction?: 'asc' | 'desc';
}

export interface Solution {
  id?: number;
  publicId: string;
  nom: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  client?: {
    publicId: string;
    nom: string;
  };
  clientPublicId?: string;
}

export interface ClientSolution {
  id?: number;
  publicId: string;
  dateClientSolution?: string;
  status?: string;
  solution: {
    id: number;
    publicId: string;
    nom: string;
  };
  client: {
    id: number;
    publicId: string;
    nom: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface Client {
  id?: number;
  publicId: string;
  nom: string;
  telephone: string;
  email: string;
  nbreAgence: number;
  centralise: boolean;
  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
  actif: boolean;
  userIntervenants: string;
  filiale?: {
    id: number;
    publicId: string;
    nom: string;
  };
  agences?: Agence[];
  clientSolutions?: ClientSolution[];
  createdAt?: string;
  updatedAt?: string;
  repondants?: Repondant[];
  intervenants?: UserIntervenant[];
}

export interface UserIntervenant {
  id?: number;
  publicId: string;
  fullName: string;
  username?: string;
  email: string;
  role: string;
  enable?: boolean;
  filiale?: string | {
    id?: number;
    publicId?: string;
    nom?: string;
  };
}

export interface ClientRequest {
  solutionUUIDs: never[];
  nom: string;
  telephone: string;
  email: string;
  nbreAgence: number;
  centralise: boolean;
  filialePublicId: string;
  userIntervenants?: string[];
  actif?: boolean;
}

export interface ClientDetails {
  client: Client;
  agences: Agence[];
  clientSolutions: ClientSolution[];
  solutions?: Solution[];
  repondants: Repondant[];
  intervenants?: UserIntervenant[];
}

export interface Repondant {
  id?: number;
  publicId: string;
  nom: string;
  prenom: string;
  telephone: string;
  posteOccupe: string;
  email: string;
  actif: boolean;
  client?: {
    publicId: string;
    nom: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface RepondantRequest {
  nom: string;
  prenom: string;
  telephone: string;
  posteOccupe: string;
  email: string;
  actif: boolean;
  clientPublicId: string;
}

export interface ClientSolutionRequest {
  dateClientSolution?: string;
  solution: {
    publicId: string;
  };
  client: {
    publicId: string;
  };
}
export interface Acteur {
  id?: number;
  publicId: string;
  libelle: string;
  email : string;
  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ActeurRequest {
  libelle: string;
  email : string;
  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
}

export enum ActeurStatus {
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
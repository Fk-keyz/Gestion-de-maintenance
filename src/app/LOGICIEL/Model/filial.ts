
// filial.model.ts
export interface Filiale {
  id?: number;
  publicId: string;
  nom: string;
  pays: string; 
  createdAt?: string;
  updatedAt?: string;
  status?: string;
  adresse?: string;
}

export interface FilialeRequest {
  nom: string;
  pays: string; 
  adresse: string;
  
}

export interface ApiResponse<T> {
  code: number;
  description: string;
  timestamp?: string; 
  data: T;
}

// Interfaces pour la pagination
export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number; // page number (0-based)
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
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
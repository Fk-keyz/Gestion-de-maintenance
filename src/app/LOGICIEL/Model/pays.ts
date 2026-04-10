// pays.model.ts
export interface Pays {
  createdAt?: Date | string;
  updatedAt?: Date | string;
  status?: string;
  id?: number;
  publicId?: string;
  libelle: string;
}

export interface PaysRequest {
  libelle: string;
}

export interface ApiResponse<T> {
  code: number;
  description: string;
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
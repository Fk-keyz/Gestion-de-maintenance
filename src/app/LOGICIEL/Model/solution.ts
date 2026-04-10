// solution.model.ts
export interface Solution {
  libelle: string;
  id?: number;
  publicId: string;
  nom: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SolutionRequest {
  nom: string;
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
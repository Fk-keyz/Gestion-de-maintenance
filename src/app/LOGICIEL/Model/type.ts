export interface CategoriePrestation {
  id?: number;
  publicId: string;
  libelle: string;
  status?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TypePrestation {
  id?: number;
  publicId: string;
  libelle: string;
  categoriePrestation?: CategoriePrestation;
  status?: string;
  createdAt?: Date;
  updatedAt?: Date;
}



export interface TypePrestationRequest {
  libelle: string;
  categoriePrestation?: { publicId: string };
  status?: string;
}

export interface PageRequest {
  page: number;
  size: number;
  sort?: string;
  direction?: 'asc' | 'desc';
  searchTerm?: string;
}

export interface ApiResponse<T> {
  code: number;
  description: string;
  data: T;
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
}

export interface PaginatedApiResponse<T> {
  code: number;
  description: string;
  data: Page<T>;
}
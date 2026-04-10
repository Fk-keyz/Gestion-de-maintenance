// Dans agence.ts - Mettez à jour l'interface Agence
export interface Agence {
  id?: number;
  publicId: string;
  nom: string;
  telephone: string;
  nbreAgence?: number;
  email: string;
  siege: boolean;
  ville?: string | null; // Peut être string ou null, pas un objet Ville
  client?: {
    id: number;
    publicId: string;
    nom: string;
    filiale?: {
      id: number;
      publicId: string;
      nom: string;
    };
  };
  dateCreationAgence?:string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;

}

export interface AgenceRequest {
  nbreAgence: number;
  nom: string;
  telephone: string;
  email: string;
  siege: boolean;
  clientPublicId: string;
  villePublicId?: string; // Optionnel
  dateCreationAgence: string; // Nouveau champ

}

export interface Ville {
  id?: number;
  publicId: string;
  libelle: string;
  pays?: {
    id: number;
    publicId: string;
    libelle: string;
  };
  createdAt?: string;
  updatedAt?: string;
}
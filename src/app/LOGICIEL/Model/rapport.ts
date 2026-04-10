import { Agence } from "./agence";
import { Solution } from "./solution";
import { TypePrestation } from "./type";

export interface Prestation {
  id?: number;
  publicId?: string;
  libelle: string;
  nom: string;
  prenom: string;
  dateDebut: string | Date;
  dateFin: string | Date;
  typePrestation?: TypePrestation;
  solution?: Solution;
  agence?: Agence;
  statut?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ApiResponse<T> {
  code: number;
  description: string;
  data: T;
}
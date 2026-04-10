import { Acteur } from "./acteur";
import { Statuts } from "./statuts";

export interface Urgence {
  id?: number;
  publicId: string;
  description: string;
  filiale: string;
  dateButoire: string | Date;
  dateSaisie: string | Date;
   acteurs?: Acteur[];  // ⚠️ Important: c'est un tableau d'Acteur, pas un boolean
  acteur?: Acteur;   
  priorite: 'URGENT' | 'NON_URGENT';
  obervationFiliale: string;
  statuts: Statuts;
  etat: 'OUVERT' | 'CLOTURE';
  recommandationDirection?: string;

  status: 'SUPPRIMER' | 'DISPONIBLE' | 'MODIFIER';
  createdAt?: Date;
  updatedAt?: Date;
}

// Interface pour la création/mise à jour d'urgence
export interface UrgenceRequest {
  description: string;
  filiale: string;
  dateButoire: string;
  dateSaisie: string;
  acteur: { publicId: string };
  priorite: 'URGENT' | 'NON_URGENT';
  obervationFiliale: string;
  statuts: { publicId: string };
  etat: 'OUVERT' | 'CLOTURE';
  recommandationDirection?: string; // Rendre optionnelle
}

export interface UrgenceRequestMultiActeur {
  description: string;
  filiale: string;
  dateButoire: string;
  dateSaisie: string;
  acteurs: { publicId: string }[]; // Changé de acteur (objet unique) à acteurs (tableau)
  priorite: string;
  obervationFiliale: string;
  statuts: { publicId: string };
  etat: string;
  recommandationDirection?: string;
}



// Interface alternative si le backend accepte seulement les IDs
export interface UrgenceRequestSimple {
  description: string;
  filiale: string;
  dateButoire: string;
  dateSaisie: string;
  acteurPublicId: string;
  priorite: 'URGENT' | 'NON_URGENT';
  obervationFiliale: string;
  statutsPublicId: string;
  etat: 'OUVERT' | 'CLOTURE';
  recommandationDirection?: string;
}

export type UrgenceRequestUnion = UrgenceRequest | UrgenceRequestSimple | UrgenceRequestMultiActeur;

export enum UrgencePriorite {
  URGENT = 'URGENT',
  NON_URGENT = 'NON_URGENT'
}

export enum UrgenceEtat {
  OUVERT = 'OUVERT',
  CLOTURE = 'CLOTURE'
}





export interface UrgenceFiltreParams {
  filiale?: string;
  description?: string;
  dateButoireDebut?: string;
  dateButoireFin?: string;
  dateSaisieDebut?: string;
  dateSaisieFin?: string;
  acteurLibelle?: string;
  priorite?: 'URGENT' | 'NON_URGENT';
  obervationFiliale?: string;
  statutsLibelle?: string;
  etat?: 'OUVERT' | 'CLOTURE';
}

export interface Page<T> {
  content: T[];
  pageable: {
    pageNumber: number;
    pageSize: number;
    sort: {
      sorted: boolean;
      empty: boolean;
      unsorted: boolean;
    };
    offset: number;
    paged: boolean;
    unpaged: boolean;
  };
  totalElements: number;
  totalPages: number;
  last: boolean;
  size: number;
  number: number;
  sort: {
    sorted: boolean;
    empty: boolean;
    unsorted: boolean;
  };
  numberOfElements: number;
  first: boolean;
  empty: boolean;
}
// Dans Model/urgence.ts - Assurez-vous que votre interface est complète
export interface UrgenceFiltreParams {
  page?: number;
  size?: number;
  filiale?: string;
  description?: string;
  dateButoireDebut?: string;
  dateButoireFin?: string;
  dateSaisieDebut?: string;
  dateSaisieFin?: string;
  acteurLibelle?: string;
  obervationFiliale?: string;
  statutsLibelle?: string;
 
  recommandationDirection?: string;
  searchTerm?: string;
  acteurId?: string;
  statutsId?: string;
  dateFrom?: string;
  dateTo?: string;
}
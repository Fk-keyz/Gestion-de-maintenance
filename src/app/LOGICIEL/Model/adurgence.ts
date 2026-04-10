import { Acteur } from "./acteur";
import { Statuts } from "./statuts";

export interface adurgence {
  id?: number;
  publicId: string;
  description: string;
  filiale: string;
  dateButoire: string | Date;
  dateSaisie: string | Date;
  acteur: Acteur;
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
export interface adurgenceRequest {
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

// Interface alternative si le backend accepte seulement les IDs
export interface adurgenceRequestSimple {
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

export type adurgenceRequestUnion = adurgenceRequest | adurgenceRequestSimple;

export enum adurgencePriorite {
  URGENT = 'URGENT',
  NON_URGENT = 'NON_URGENT'
}

export enum UrgenceEtat {
  OUVERT = 'OUVERT',
  CLOTURE = 'CLOTURE'
}



// Dans votre fichier ../Model/urgence.ts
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
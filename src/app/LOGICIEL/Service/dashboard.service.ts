// dashboard.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, forkJoin, map, catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment.prod';
import { TokenService } from '../PAGES/Auth/token.service';

export interface DashboardStats {
  // Planifications
  totalPlanifications: number;
  planificationsEnCours: number;
  planificationsRealisees: number;
  planificationsNonRealisees: number;
  planificationsCeMois: number;
  
  // Filiales & Clients
  totalFiliales: number;
  totalClients: number;
  totalAgences: number;
  totalUrgences: number;
  
  // Urgences
  urgencesOuvertes: number;
  urgencesCloturees: number;
  urgencesUrgentes: number;
  
  // Prestations
  prestationsValidees: number;
  prestationsEnAttente: number;
  
  // Taux
  tauxCompletion: number;
  tauxReussite: number;
}

@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private baseUrl = environment.apiUrl;

  constructor(
    private http: HttpClient,
    private tokenService: TokenService
  ) {}

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  getAllStats(): Observable<DashboardStats> {
    // Récupérer toutes les stats en parallèle
    return forkJoin({
      filiales: this.getFilialesCount().pipe(catchError(() => of(0))),
      clients: this.getClientsCount().pipe(catchError(() => of(0))),
      agences: this.getAgencesCount().pipe(catchError(() => of(0))),
      urgences: this.getUrgencesStats().pipe(catchError(() => of({
        total: 0,
        ouvertes: 0,
        cloturees: 0,
        urgentes: 0
      }))),
      prestations: this.getPrestationsStats().pipe(catchError(() => of({
        total: 0,
        enCours: 0,
        realisees: 0,
        nonRealisees: 0,
        validees: 0,
        ceMois: 0
      })))
    }).pipe(
      map(results => {
        // Calculer les taux
        const tauxCompletion = results.prestations.total > 0 
          ? Math.round((results.prestations.realisees / results.prestations.total) * 100) 
          : 0;
        
        const tauxReussite = results.prestations.total > 0 
          ? Math.round((results.prestations.validees / results.prestations.total) * 100) 
          : 0;

        return {
          // Planifications
          totalPlanifications: results.prestations.total,
          planificationsEnCours: results.prestations.enCours,
          planificationsRealisees: results.prestations.realisees,
          planificationsNonRealisees: results.prestations.nonRealisees,
          planificationsCeMois: results.prestations.ceMois,
          
          // Filiales & Clients
          totalFiliales: results.filiales,
          totalClients: results.clients,
          totalAgences: results.agences,
          totalUrgences: results.urgences.total,
          
          // Urgences
          urgencesOuvertes: results.urgences.ouvertes,
          urgencesCloturees: results.urgences.cloturees,
          urgencesUrgentes: results.urgences.urgentes,
          
          // Prestations
          prestationsValidees: results.prestations.validees,
          prestationsEnAttente: results.prestations.total - results.prestations.validees,
          
          // Taux
          tauxCompletion,
          tauxReussite
        };
      })
    );
  }

  private getFilialesCount(): Observable<number> {
    return this.http.get<any>(`${this.baseUrl}/filiale/all`, { 
      headers: this.getHeaders(),
      params: { page: '0', size: '1' }
    }).pipe(
      map(response => response.data?.totalElements || 0)
    );
  }

  private getClientsCount(): Observable<number> {
    return this.http.get<any>(`${this.baseUrl}/client/all`, { 
      headers: this.getHeaders(),
      params: { page: '0', size: '1' }
    }).pipe(
      map(response => response.data?.totalElements || 0)
    );
  }

  private getAgencesCount(): Observable<number> {
    return this.http.get<any>(`${this.baseUrl}/agence/all`, { 
      headers: this.getHeaders(),
      params: { page: '0', size: '1' }
    }).pipe(
      map(response => response.data?.totalElements || 0)
    );
  }

  private getUrgencesStats(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/urgence/all`, { 
      headers: this.getHeaders(),
      params: { page: '0', size: '100' }
    }).pipe(
      map(response => {
        const urgences = response.data?.content || [];
        return {
          total: response.data?.totalElements || 0,
          ouvertes: urgences.filter((u: any) => u.etat === 'OUVERT').length,
          cloturees: urgences.filter((u: any) => u.etat === 'CLOTURE').length,
          urgentes: urgences.filter((u: any) => u.priorite === 'URGENT').length
        };
      })
    );
  }

  private getPrestationsStats(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/prestation/all`, { 
      headers: this.getHeaders(),
      params: { page: '0', size: '100' }
    }).pipe(
      map(response => {
        const prestations = response.data?.content || [];
        const now = new Date();
        
        const enCours = prestations.filter((p: any) => p.statut === 'EN_COURS').length;
        const realisees = prestations.filter((p: any) => p.statut === 'REALISE').length;
        const nonRealisees = prestations.filter((p: any) => p.statut === 'NON_REALISE').length;
        const validees = prestations.filter((p: any) => p.valide === true || p.statut === 'VALIDEE').length;
        
        // Prestations de ce mois
        const ceMois = prestations.filter((p: any) => {
          const dateDebut = new Date(p.dateDebut);
          return dateDebut.getMonth() === now.getMonth() && 
                 dateDebut.getFullYear() === now.getFullYear();
        }).length;

        return {
          total: prestations.length,
          enCours,
          realisees,
          nonRealisees,
          validees,
          ceMois
        };
      })
    );
  }

  getRecentActivities(): Observable<any[]> {
    // Combiner les activités récentes de différentes sources
    return forkJoin({
      prestations: this.http.get<any>(`${this.baseUrl}/prestation/all`, { 
        headers: this.getHeaders(),
        params: { page: '0', size: '5', sort: 'createdAt', direction: 'desc' }
      }),
      urgences: this.http.get<any>(`${this.baseUrl}/urgence/all`, { 
        headers: this.getHeaders(),
        params: { page: '0', size: '5', sort: 'createdAt', direction: 'desc' }
      }),
      clients: this.http.get<any>(`${this.baseUrl}/client/all`, { 
        headers: this.getHeaders(),
        params: { page: '0', size: '5', sort: 'createdAt', direction: 'desc' }
      })
    }).pipe(
      map(results => {
        const activities: any[] = [];
        
        // Ajouter les prestations récentes
        (results.prestations?.data?.content || []).forEach((p: any) => {
          activities.push({
            id: `prest-${p.publicId}`,
            title: `Prestation: ${p.libelle || 'Nouvelle prestation'}`,
            time: this.formatRelativeTime(p.createdAt),
            icon: 'fas fa-tasks',
            color: 'success',
            type: 'prestation',
            createdAt: p.createdAt
          });
        });

        // Ajouter les urgences récentes
        (results.urgences?.data?.content || []).forEach((u: any) => {
          activities.push({
            id: `urg-${u.publicId}`,
            title: `Urgence: ${u.description ? u.description.substring(0, 50) : ''}...`,
            time: this.formatRelativeTime(u.createdAt),
            icon: 'fas fa-exclamation-triangle',
            color: 'danger',
            type: 'urgence',
            createdAt: u.createdAt
          });
        });

        // Ajouter les clients récents
        (results.clients?.data?.content || []).forEach((c: any) => {
          activities.push({
            id: `client-${c.publicId}`,
            title: `Nouveau client: ${c.nom || 'Client'}`,
            time: this.formatRelativeTime(c.createdAt),
            icon: 'fas fa-building',
            color: 'info',
            type: 'client',
            createdAt: c.createdAt
          });
        });

        // Trier par date (plus récent d'abord) et limiter à 10
        return activities
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 10);
      })
    );
  }

  private formatRelativeTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "À l'instant";
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    if (diffHours < 24) return `Il y a ${diffHours} h`;
    if (diffDays === 1) return 'Hier';
    if (diffDays < 7) return `Il y a ${diffDays} jours`;
    return date.toLocaleDateString('fr-FR');
  }

  // dashboard.service.ts - Ajoutez cette méthode

getMonthlyStats(): Observable<number[]> {
  // Cette méthode devrait retourner un tableau de 12 nombres
  // représentant le nombre de planifications par mois
  
  // Exemple avec des données simulées (à remplacer par un appel API réel)
  return this.http.get<any>(`${this.baseUrl}/prestation/all`, {
    headers: this.getHeaders(),
    params: { page: '0', size: '1000' }
  }).pipe(
    map(response => {
      const prestations = response.data?.content || [];
      const monthlyCounts = new Array(12).fill(0);
      
      prestations.forEach((p: any) => {
        if (p.dateDebut) {
          const date = new Date(p.dateDebut);
          const month = date.getMonth();
          monthlyCounts[month]++;
        }
      });
      
      return monthlyCounts;
    }),
    catchError(() => of(new Array(12).fill(0)))
  );
}

}
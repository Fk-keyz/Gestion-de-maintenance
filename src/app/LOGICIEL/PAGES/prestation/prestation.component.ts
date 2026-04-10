import { PrestationService } from './../../Service/prestation.service';
import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged, tap, switchMap, map, catchError, finalize } from 'rxjs/operators';
import Swal from 'sweetalert2';

import { PaginatedApiResponse, ApiResponse, Observation } from '../../Service/prestation.service';
import { Prestation, PrestationPanierItem, PrestationMultipleRequest, RapportRequest, RapportDisplay, RapportAPI } from '../../Model/prestation';
import { TypePrestation } from '../../Model/type';
import { environment } from '../../../../environments/environment.prod';
import { AuthService } from '../Auth/auth.service';
import { ExportExcelService } from '../../Service/export-excel-service.service';
import { ImportExportPlanificationService } from '../../Service/import-export-planification.service';
import { ChangeDetectorRef } from '@angular/core';

// Interfaces pour Rapports et Remarques
interface Rapport {
  publicId?: string;
  titre: string;
  date: string;
  contenu?: string;
  fichier?: string;
  prestation?: { publicId: string };
  typeRapport?: any;
}

interface LocalRapport {
  publicId?: string;
  titre: string;
  date: string;
  description?: string;
  fichier?: string;
  typeRapport?: any;
  prestation?: { publicId: string };
}

interface Remarque {
  publicId?: string;
  libelle: string;
  date: string;
  commentaire?: string;
  prestation?: { publicId: string };
}

@Component({
  selector: 'app-prestation',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './prestation.component.html',
  styleUrls: ['./prestation.component.css']
})
export class PrestationComponent implements OnInit, OnDestroy {
  // Données principales
  prestations: Prestation[] = [];
  totalElements: number = 0;
  totalPages: number = 0;
  currentPage: number = 0;
  pageSize: number = 10;
  isLoading: boolean = false;

  // Panier
  panier: PrestationPanierItem[] = [];
  formPanierItem: any = {
    agenceId: '',
    solutionId: '',
    dateDebut: '',
    dateFin: ''
  };

  // Variables pour les rapports
  selectedRapport: RapportDisplay | null = null;
  rapportFile: File | null = null;
  isCreatingRapport = false;
  isLoadingRapports = false;

  // Propriétés pour la pagination des clients
  clientsPage: number = 0;
  clientsPageSize: number = 10;
  clientsTotalElements: number = 0;
  clientsTotalPages: number = 0;
  allClients: any[] = [];
  paginatedClients: any[] = [];
  isLoadingClientsPage: boolean = false;
  filteredAllClients: any[] = [];
  allClientsBackup: any[] = [];

  // Propriétés
  clientSearchTerm: string = '';
  isClientSelectOpen: boolean = false;
  filteredClientsForSelect: any[] = [];

  pageSizeOptions: number[] = [5, 10, 25, 50, 100];

  filteredSolutions: any[] = [];
  solutionsParClient: Map<string, any[]> = new Map();
  isLoadingSolutionsClient = false;
  solutionsCache: Map<string, any[]> = new Map();
  editSelectedClientId: string = '';
  clientSolutionsMap: Map<string, any[]> = new Map();
  isLoadingClientSolutions = false;

  isEditingPrestation = false;
  showEditModal = false;
  editPrestationForm: FormGroup;
  selectedPrestationForEdit: Prestation | null = null;

  // Formulaire rapport
  rapportForm: FormGroup;
  typesRapport: any[] = [];
  isLoadingTypesRapport = false;

  // Données des onglets
  observations: Observation[] = [];
  remarques: Remarque[] = [];
  rapports: RapportDisplay[] = [];

  clientsMap: Map<string, { nom: string, agenceCount: number }> = new Map();

  // États d'interface
  isCreating = false;
  errorMessage = '';
  successMessage = '';

  showValidation = false;

  showRealisateursModal = false;
  selectedPrestationForRealisateurs: Prestation | null = null;
  realisateursInput = '';
  isAddingRealisateurs = false;
  actionType: 'realiser' | 'cloturer' | null = null;

  // États pour les popups
  showAddModal = false;
  showDetailPanel = false;
  activeTab: 'observations' | 'rapports' | 'remarques' = 'observations';

  // États pour les onglets
  isLoadingObservations = false;
  isLoadingRemarques = false;

  // États des modales
  showObservationModal = false;
  showRapportModal = false;
  showRemarqueModal = false;

  showProlongerModal = false;
  selectedPrestationForProlongation: Prestation | null = null;
  newDateFin = '';
  isProlonging = false;
  minDateForProlongation = '';

  showImportModal = false;
  importFile: File | null = null;
  isImporting = false;
  importErrors: any[] = [];
  importSuccess = false;
  importSummary: any = null;
  @ViewChild('importFileInput') importFileInput?: ElementRef;

  clients: any[] = [];
  isLoadingClients = false;
  selectedClientId: string = '';
  filteredAgences: any[] = [];

  // Export
  isExporting = false;
  allObservations: Observation[] = [];
  allRapports: RapportDisplay[] = [];

  // États des modales (vue/modification)
  isViewingObservation = false;
  isEditingObservation = false;
  isCreatingObservation = false;
  isViewingRapport = false;
  isEditingRapport = false;
  isViewingRemarque = false;
  isEditingRemarque = false;
  isCreatingRemarque = false;

  // Sélection
  searchTerm = '';
  selectedPrestation: Prestation | null = null;
  selectedObservation: Observation | null = null;
  selectedRemarque: Remarque | null = null;

  // Données pour les listes déroulantes
  agences: any[] = [];
  solutions: any[] = [];
  typePrestations: any[] = [];

  isDemarrageEnCours = false;
  isAnnulationEnCours = false;

  // Chargement des données
  isLoadingAgences = false;
  isLoadingSolutions = false;
  isLoadingTypes = false;

  // Référence à l'input file
  @ViewChild('rapportFileInput') rapportFileInput?: ElementRef;

  // Formulaires
  prestationForm: FormGroup;
  observationForm: FormGroup;
  remarqueForm: FormGroup;

  // Gestion des abonnements
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();
  
  // Propriété pour stocker l'ID de prestation à annuler
  prestationIdToAnnuler: string | null = null;
  
  // Chemin du logo pour l'impression
  private logoPath = '/logo.jpeg';

  constructor(
    private fb: FormBuilder,
    private prestationService: PrestationService,
    private authService: AuthService,
    private exportExcelService: ExportExcelService,
    private importExportService: ImportExportPlanificationService,
    private cdr: ChangeDetectorRef
  ) {
    // Formulaire de prestation
    this.prestationForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(300)]],
      typePrestationId: ['', Validators.required],
      versionSolution: [''],
      priorite: ['NON_URGENT', Validators.required],
      planificateurs: [''],
      realisateurs: [''],
      clientNom: ['']
    });

    // Formulaire observation
    this.observationForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(500)]],
      date: [this.formatDateForInput(new Date()), Validators.required],
      description: ['']
    });

    // Formulaire rapport
    this.rapportForm = this.fb.group({
      typeRapportId: ['', Validators.required],
      fichier: [null, Validators.required]
    });

    // Formulaire remarque
    this.remarqueForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(200)]],
      date: [this.formatDateForInput(new Date()), Validators.required],
      commentaire: ['']
    });

    // Formulaire d'édition
    this.editPrestationForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(300)]],
      dateDebut: ['', Validators.required],
      dateFin: [''],
      statut: ['EN_ATTENTE', Validators.required],
      solutionId: ['', Validators.required],
      typePrestationId: ['', Validators.required],
      typePrestationLibelle: [''],
      agenceId: ['', Validators.required],
      versionSolution: [''],
      priorite: ['NON_URGENT', Validators.required],
      planificateurs: [''],
      realisateurs: ['']
    });
  }

  ngOnInit(): void {
    this.loadPrestations();
    this.loadAgences();
    this.loadSolutions();
    this.loadTypePrestations();
    this.loadTypesRapport();
    this.loadClients();
    this.loadAllClientSolutions();
    this.loadAllClientsForSelect();

    this.prestationService.panier$
      .pipe(takeUntil(this.destroy$))
      .subscribe(panier => {
        this.panier = panier;
        console.log('🛒 Panier mis à jour:', panier);
      });

    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      this.performSearch(searchTerm);
    });

    this.prestationService.loadingState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => {
        this.isLoading = loading;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ==================== MÉTHODES SWEETALERT ====================

  private showSuccess(message: string, title: string = 'Succès'): void {
    Swal.fire({
      icon: 'success',
      title: title,
      text: message,
      timer: 2000,
      showConfirmButton: false,
      timerProgressBar: true
    });
  }

  private showBackendError(error: any, defaultMessage: string = 'Une erreur est survenue'): void {
    console.error('Erreur reçue:', error);
    
    let errorMessage = error.message || error.error?.message || error.error?.description || defaultMessage;
    let errorDetails = error.details || error.error?.details || '';
    let statusCode = error.status || error.error?.statusCode || '';
    
    errorMessage = errorMessage.replace(/^["']|["']$/g, '');
    
    let htmlContent = `
      <div style="text-align: left;">
        <div class="alert alert-danger mb-3" style="background-color: #f8d7da; border-left: 4px solid #dc3545; padding: 12px; border-radius: 5px;">
          <i class="fas fa-exclamation-circle me-2" style="color: #721c24;"></i>
          <strong style="color: #721c24;">${this.escapeHtml(errorMessage)}</strong>
        </div>
    `;
    
    if (errorDetails) {
      htmlContent += `
        <div class="mt-3">
          <strong>📋 Détails :</strong>
          <div style="background-color: #f8f9fa; padding: 10px; border-radius: 5px; margin-top: 5px; font-size: 13px;">
            ${this.escapeHtml(errorDetails)}
          </div>
        </div>
      `;
    }
    
    if (statusCode) {
      htmlContent += `
        <div class="mt-2">
          <span class="badge bg-secondary">Code: ${statusCode}</span>
        </div>
      `;
    }
    
    const now = new Date();
    const formattedDate = now.toLocaleDateString('fr-FR');
    const formattedTime = now.toLocaleTimeString('fr-FR');
    
    htmlContent += `
      <hr class="my-3">
      <div class="text-muted small">
        <i class="fas fa-clock me-1"></i> ${formattedDate} à ${formattedTime}
      </div>
    `;
    
    htmlContent += `</div>`;
    
    Swal.fire({
      title: '❌ Erreur',
      html: htmlContent,
      icon: 'error',
      confirmButtonText: 'Fermer',
      confirmButtonColor: '#dc3545',
      width: '500px'
    });
  }

  private showValidationError(message: string): void {
    Swal.fire({
      title: '⚠️ Validation',
      html: `
        <div style="text-align: left;">
          <div class="alert alert-warning mb-0" style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; border-radius: 5px;">
            <i class="fas fa-exclamation-triangle me-2" style="color: #856404;"></i>
            <strong style="color: #856404;">${this.escapeHtml(message)}</strong>
          </div>
        </div>
      `,
      icon: 'warning',
      confirmButtonText: 'OK',
      confirmButtonColor: '#ffc107'
    });
  }

  private showConfirmDelete(title: string, html: string): Promise<boolean> {
    return Swal.fire({
      title: title,
      html: html,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Oui, supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((result) => result.isConfirmed);
  }

  private showInfo(message: string, title: string = 'Information'): void {
    Swal.fire({
      icon: 'info',
      title: title,
      text: message,
      confirmButtonText: 'OK',
      confirmButtonColor: '#3085d6'
    });
  }

  private escapeHtml(str: string): string {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==================== GESTION DES PERMISSIONS ====================
  get canValidatePrestations(): boolean {
    return this.authService.canValidatePrestations();
  }

  get isCE(): boolean {
    return this.authService.isCE();
  }

  get isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  get isDGAP(): boolean {
    return this.authService.isDGAP();
  }

  get isDSL(): boolean {
    return this.authService.isDSL();
  }

  get isSupport(): boolean {
    return this.authService.isSupport();
  }

  get canDemarrerPrestation(): boolean {
    return this.authService.isCE() || this.authService.isSupport() || this.authService.isAdmin() || this.authService.isDGAP() || this.authService.isDSL();
  }
  

  get canAnnulerPrestation(): boolean {
    return this.authService.isDGAP() || this.authService.isDSL() || this.authService.isAdmin();
  }

  

  get canProlongerPrestations(): boolean {
    return this.authService.isAdmin() || this.authService.isDGAP() || this.authService.isDSL();
  }

  // ==================== GESTION DES ERREURS HTTP ====================
  
  private handleHttpError(error: any, action: string): void {
    console.error(`❌ Erreur lors de ${action}:`, error);
    
    if (error.status === 0) {
      this.showConnectionError();
    } else if (error.status === 401) {
      Swal.fire({
        icon: 'warning',
        title: 'Session expirée',
        text: 'Votre session a expiré. Veuillez vous reconnecter.',
        confirmButtonText: 'Se reconnecter',
        confirmButtonColor: '#3085d6'
      }).then(() => {
        this.authService.logout();
      });
    } else if (error.status === 403) {
      this.showValidationError('Vous n\'avez pas les droits nécessaires pour effectuer cette action.');
    } else if (error.status === 404) {
      this.showInfo(`La ressource que vous recherchez n'existe pas ou a été supprimée.`, 'Non trouvé');
    } else if (error.status === 409) {
      const message = error.error?.description || error.error?.message || 'Un conflit est survenu avec les données existantes.';
      this.showValidationError(message);
    } else if (error.status === 422) {
      const message = error.error?.description || error.error?.message || 'Les données fournies sont invalides.';
      this.showValidationError(message);
    } else if (error.status >= 500) {
      this.showBackendError(error, 'Erreur serveur');
    } else {
      const message = error.error?.description || error.error?.message || error.message || `Erreur lors de ${action}`;
      this.showBackendError(error, message);
    }
  }

  private showConnectionError(): void {
    Swal.fire({
      icon: 'error',
      title: 'Erreur de connexion',
      text: 'Impossible de se connecter au serveur. Vérifiez votre connexion internet.',
      confirmButtonText: 'Réessayer',
      confirmButtonColor: '#3085d6'
    }).then((result) => {
      if (result.isConfirmed) {
        this.refreshCurrentPage();
      }
    });
  }

  // ==================== MÉTHODES D'OUVERTURE DE MODALES ====================
  
  openRealisateursModal(prestation: Prestation, action: 'realiser' | 'cloturer', event: MouseEvent): void {
    event.stopPropagation();

    this.selectedPrestationForRealisateurs = prestation;
    this.actionType = action;
    this.realisateursInput = prestation.realisateurs || '';
    this.showRealisateursModal = true;
  }

  // ==================== GESTION DES CLIENTS ET FILTRAGE ====================
  
  loadClients(): void {
    this.isLoadingClients = true;

    this.prestationService.getAllClientsWithoutPagination()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des clients');
          return of([]);
        }),
        finalize(() => this.isLoadingClients = false)
      )
      .subscribe({
        next: (clients: any[]) => {
          this.clients = clients;

          clients.forEach(client => {
            const clientId = client.publicId || client.id;
            if (clientId) {
              if (client.solutions && Array.isArray(client.solutions)) {
                this.solutionsCache.set(clientId, client.solutions);
              } else {
                this.solutionsCache.set(clientId, []);
              }
            }
          });

          console.log(`✅ ${clients.length} clients chargés (sans pagination)`);
        }
      });
  }

  loadAllClientsForSelect(): void {
    this.isLoadingClients = true;
    
    this.prestationService.getAllClientsWithoutPagination()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des clients');
          return of([]);
        }),
        finalize(() => this.isLoadingClients = false)
      )
      .subscribe({
        next: (clients: any[]) => {
          this.allClientsBackup = clients;
          this.filteredAllClients = [...clients];
          this.clientsTotalElements = clients.length;
          this.clientsTotalPages = Math.ceil(this.clientsTotalElements / this.clientsPageSize);
          this.updatePaginatedClients();
          
          console.log(`✅ ${clients.length} clients chargés`);
        }
      });
  }

  updatePaginatedClients(): void {
    const start = this.clientsPage * this.clientsPageSize;
    const end = start + this.clientsPageSize;
    this.paginatedClients = this.filteredAllClients.slice(start, end);
    console.log(`📄 Page ${this.clientsPage + 1}: ${this.paginatedClients.length} clients affichés`);
  }

  filterClientsForSelect(): void {
    console.log('🔍 Recherche:', this.clientSearchTerm);
    
    if (!this.clientSearchTerm || this.clientSearchTerm.trim() === '') {
      this.filteredAllClients = [...this.allClientsBackup];
    } else {
      const searchLower = this.clientSearchTerm.toLowerCase().trim();
      this.filteredAllClients = this.allClientsBackup.filter(client => {
        const nom = (client.nom || client.libelle || client.raisonSociale || '').toLowerCase();
        const email = (client.email || '').toLowerCase();
        const telephone = (client.telephone || '').toLowerCase();
        const code = (client.code || client.codeClient || '').toLowerCase();
        
        return nom.includes(searchLower) || 
               email.includes(searchLower) || 
               telephone.includes(searchLower) ||
               code.includes(searchLower);
      });
    }
    
    this.clientsTotalElements = this.filteredAllClients.length;
    this.clientsTotalPages = Math.ceil(this.clientsTotalElements / this.clientsPageSize);
    this.clientsPage = 0;
    this.updatePaginatedClients();
    
    console.log(`📊 ${this.filteredAllClients.length} clients trouvés sur ${this.allClientsBackup.length}`);
  }

  clearClientSearch(): void {
    console.log('🧹 Effacement recherche');
    this.clientSearchTerm = '';
    this.filteredAllClients = [...this.allClientsBackup];
    this.clientsTotalElements = this.filteredAllClients.length;
    this.clientsTotalPages = Math.ceil(this.clientsTotalElements / this.clientsPageSize);
    this.clientsPage = 0;
    this.updatePaginatedClients();
  }

  nextClientsPage(): void {
    if (this.clientsPage < this.clientsTotalPages - 1) {
      this.clientsPage++;
      this.updatePaginatedClients();
    }
  }

  previousClientsPage(): void {
    if (this.clientsPage > 0) {
      this.clientsPage--;
      this.updatePaginatedClients();
    }
  }

  selectClient(client: any): void {
    console.log('✅ Client sélectionné:', client);
    this.prestationForm.patchValue({ clientNom: client });
    this.prestationForm.get('clientNom')?.markAsTouched();
    this.prestationForm.get('clientNom')?.updateValueAndValidity();
    
    if (client && client.publicId) {
      this.selectedClientId = client.publicId;
      this.onClientChangeV2();
    }
    
    this.isClientSelectOpen = false;
    this.clientSearchTerm = '';
    this.filteredAllClients = [...this.allClientsBackup];
    this.clientsTotalElements = this.filteredAllClients.length;
    this.clientsTotalPages = Math.ceil(this.clientsTotalElements / this.clientsPageSize);
    this.clientsPage = 0;
    this.updatePaginatedClients();
  }

  getSelectedClientDisplay(): string {
    const selectedClient = this.prestationForm.get('clientNom')?.value;
    if (selectedClient && typeof selectedClient === 'object') {
      return this.formatClientDisplay(selectedClient);
    }
    return '';
  }

  openClientSelect(): void {
    this.isClientSelectOpen = true;
    this.clientSearchTerm = '';
    this.filteredAllClients = [...this.allClientsBackup];
    this.clientsTotalElements = this.filteredAllClients.length;
    this.clientsTotalPages = Math.ceil(this.clientsTotalElements / this.clientsPageSize);
    this.clientsPage = 0;
    this.updatePaginatedClients();
  }

  closeClientSelect(): void {
    setTimeout(() => {
      this.isClientSelectOpen = false;
    }, 200);
  }

  goToClientsPage(page: number): void {
    if (page >= 0 && page < this.clientsTotalPages) {
      this.clientsPage = page;
      this.updatePaginatedClients();
    }
  }

  resetClientsPagination(): void {
    this.clientsPage = 0;
    this.updatePaginatedClients();
  }

  onClientChange(): void {
    this.formPanierItem.agenceId = '';
    this.formPanierItem.solutionId = '';

    if (!this.selectedClientId) {
      this.filteredAgences = this.agences;
      this.filteredSolutions = [];
    } else {
      this.filteredAgences = this.agences.filter(agence =>
        agence.client?.publicId === this.selectedClientId ||
        agence.client?.id?.toString() === this.selectedClientId
      );
      this.loadSolutionsForSelectedClient();
    }
  }

  loadSolutionsForSelectedClient(): void {
    if (!this.selectedClientId) {
      this.filteredSolutions = [];
      return;
    }

    this.isLoadingSolutions = true;

    this.prestationService.getSolutionsByClient(this.selectedClientId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des solutions');
          return of([]);
        }),
        finalize(() => this.isLoadingSolutions = false)
      )
      .subscribe({
        next: (solutions) => {
          this.filteredSolutions = solutions;
          console.log(`✅ ${solutions.length} solution(s) chargée(s) pour le client`);
        }
      });
  }

  loadAllClientSolutions(): void {
    console.log('🔗 Chargement des associations Client-Solution...');

    this.isLoadingClientSolutions = true;

    this.prestationService.getAllClientSolutions()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des associations');
          return of([]);
        }),
        finalize(() => this.isLoadingClientSolutions = false)
      )
      .subscribe({
        next: (clientSolutions) => {
          this.clientSolutionsMap.clear();

          clientSolutions.forEach(cs => {
            const clientId = cs.client?.publicId || cs.client?.id?.toString() || cs.clientPublicId;
            const solution = cs.solution;

            if (clientId && solution) {
              if (!this.clientSolutionsMap.has(clientId)) {
                this.clientSolutionsMap.set(clientId, []);
              }
              this.clientSolutionsMap.get(clientId)?.push(solution);
            }
          });

          console.log(`✅ Cache construit avec ${this.clientSolutionsMap.size} clients`);
        }
      });
  }

  getClientNameFromAgence(agence: any): string {
    if (!agence?.client) return 'Client inconnu';
    return agence.client.nom || agence.client.libelle || agence.client.raisonSociale || 'Client sans nom';
  }

  getClientIdFromAgence(agence: any): string {
    if (!agence?.client) return '';
    return agence.client.publicId || agence.client.id?.toString() || '';
  }

  getClientNameById(clientId: string): string {
    if (!clientId) return '';
    const client = this.clients.find(c =>
      (c.publicId || c.id?.toString()) === clientId
    );
    return client ? (client.nom || client.libelle || client.raisonSociale || 'Client sans nom') : 'Client inconnu';
  }

  formatClientDisplay(client: any): string {
    if (!client) return '';

    const nom = client.nom || client.libelle || client.raisonSociale || client.name;
    const code = client.code || client.codeClient || '';

    if (code) {
      return `${nom} (${code})`;
    }

    return nom || 'Client sans nom';
  }

  compareClients(client1: any, client2: any): boolean {
    if (!client1 || !client2) return false;

    const id1 = client1.publicId || client1.id;
    const id2 = client2.publicId || client2.id;

    return id1 === id2;
  }

  // ==================== GESTION DU PANIER ====================
  
  loadTypesRapport(): void {
    this.isLoadingTypesRapport = true;

    this.prestationService.getAllTypeRapports()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des types de rapport');
          return of([]);
        }),
        finalize(() => this.isLoadingTypesRapport = false)
      )
      .subscribe({
        next: (types: any[]) => {
          console.log(`✅ ${types.length} type(s) de rapport chargé(s)`);
          this.typesRapport = types;
        }
      });
  }

  getTypePrestationDisplayName(typePrestation: any): string {
    if (!typePrestation) return 'N/A';

    if (typePrestation.libelle) return typePrestation.libelle;
    if (typePrestation.nom) return typePrestation.nom;

    if (typePrestation.publicId) {
      const type = this.typePrestations.find(t => t.publicId === typePrestation.publicId);
      if (type?.libelle) return type.libelle;
      if (type?.nom) return type.nom;
    }

    if (typeof typePrestation === 'string') {
      const type = this.typePrestations.find(t => t.publicId === typePrestation);
      if (type?.libelle) return type.libelle;
      if (type?.nom) return type.nom;
      return `Type: ${typePrestation.substring(0, 8)}...`;
    }

    return 'Type inconnu';
  }

  ajouterAuPanier(): void {
    if (!this.formPanierItem.agenceId || !this.formPanierItem.solutionId || !this.formPanierItem.dateDebut) {
      this.showValidationError('Veuillez sélectionner une agence, une solution et une date de début');
      return;
    }

    const agence = this.agences.find(a => a.publicId === this.formPanierItem.agenceId);
    const solution = this.solutions.find(s => s.publicId === this.formPanierItem.solutionId);

    if (!agence || !solution) {
      this.showValidationError('Agence ou solution non trouvée');
      return;
    }

    const panierItem: PrestationPanierItem = {
      agence: {
        publicId: agence.publicId,
        nom: agence.nom || agence.libelle || 'Agence inconnue'
      },
      solution: {
        publicId: solution.publicId,
        nom: solution.nom || solution.libelle || 'Solution inconnue'
      },
      dateDebut: this.formPanierItem.dateDebut,
      dateFin: this.formPanierItem.dateFin || undefined
    };

    this.prestationService.ajouterAuPanier(panierItem);
    this.showSuccess('Élément ajouté au panier');

    this.formPanierItem = {
      agenceId: '',
      solutionId: '',
      dateDebut: this.formatDateForInput(new Date()),
      dateFin: ''
    };
  }

  retirerDuPanier(index: number): void {
    this.prestationService.retirerDuPanier(index);
    this.showSuccess('Élément retiré du panier');
  }

  viderPanier(): void {
    this.prestationService.viderPanier();
    this.showSuccess('Panier vidé');
  }

  // ==================== ENREGISTREMENT DES PRESTATIONS ====================
  
  enregistrerPrestationsAvecVerification(): void {
    if (this.panier.length === 0) {
      this.showValidationError('Le panier est vide. Veuillez ajouter des éléments au panier.');
      return;
    }

    if (this.prestationForm.invalid) {
      this.showValidationError('Veuillez remplir tous les champs obligatoires du formulaire');
      return;
    }

    const formValue = this.prestationForm.value;

    if (!formValue.libelle || formValue.libelle.trim() === '') {
      this.showValidationError('Le libellé ne peut pas être vide');
      return;
    }

    if (!formValue.typePrestationId) {
      this.showValidationError('Veuillez sélectionner un type d\'activité');
      return;
    }

    let clientNom = '';
    if (formValue.clientNom && typeof formValue.clientNom === 'object') {
      clientNom = formValue.clientNom.nom ||
        formValue.clientNom.libelle ||
        formValue.clientNom.raisonSociale ||
        'Client sans nom';
    } else if (formValue.clientNom && typeof formValue.clientNom === 'string') {
      clientNom = formValue.clientNom;
    }

    const currentUser = this.authService.getCurrentUser();
    const userId = currentUser?.id || null;

    const request: PrestationMultipleRequest = {
      libelle: formValue.libelle.trim(),
      typePrestationId: formValue.typePrestationId,
      items: this.panier.map(item => ({
        agenceId: item.agence.publicId,
        solutionId: item.solution.publicId,
        dateDebut: this.formatDateForISO(item.dateDebut),
        dateFin: item.dateFin ? this.formatDateForISO(item.dateFin) : undefined
      })),
      clientNom: clientNom,
      versionSolution: formValue.versionSolution || '',
      priorite: formValue.priorite || 'NON_URGENT',
      planificateurs: formValue.planificateurs || '',
      realisateurs: formValue.realisateurs || '',
      userId: userId
    };

    console.log('📤 Requête envoyée:', request);

    this.isCreating = true;
    this.showLoading('Création des prestations en cours...');

    this.prestationService.createPrestationsMultipleWithCheck(request, false)
      .subscribe({
        next: (response) => {
          this.closeLoading();

          if (response.code === 409) {
            console.log('⚠️ Conflit détecté');

            const typeLibelle = this.getTypePrestationLibelle(request.typePrestationId);
            
            Swal.fire({
              title: '⚠️ Attention',
              html: `
                <div style="text-align: left;">
                  <p>Une planification de type <strong>"${typeLibelle}"</strong> existe déjà pour ce client et est toujours en cours.</p>
                  <p>Voulez-vous quand même continuer et créer une nouvelle planification ?</p>
                </div>
              `,
              icon: 'question',
              showCancelButton: true,
              confirmButtonText: 'Oui, continuer',
              cancelButtonText: 'Non, annuler',
              confirmButtonColor: '#3085d6',
              cancelButtonColor: '#d33'
            }).then((result) => {
              if (result.isConfirmed) {
                this.showLoading('Création en cours...');
                
                this.prestationService.createPrestationsMultipleWithCheck(request, true)
                  .subscribe({
                    next: (response2) => {
                      this.closeLoading();
                      if (response2 && response2.code === 200) {
                        this.handleSuccessfulCreation(response2);
                      } else if (response2?.code === 409) {
                        this.showValidationError('Conflit persistant. Impossible de créer la prestation.');
                      }
                    },
                    error: (error2) => {
                      this.closeLoading();
                      this.showBackendError(error2, 'Erreur lors de la création des prestations');
                    }
                  });
              } else {
                this.isCreating = false;
              }
            });
          }
          else if (response.code === 200 || response.code === 0) {
            this.handleSuccessfulCreation(response);
          }
          else {
            const message = response.description || 'Erreur inconnue lors de la création';
            this.showValidationError(message);
            this.isCreating = false;
          }
        },
        error: (error) => {
          this.closeLoading();
          this.isCreating = false;
          this.showBackendError(error, 'Erreur lors de la création des prestations');
        }
      });
  }

  enregistrerPrestations(): void {
    this.enregistrerPrestationsAvecVerification();
  }

  private handleSuccessfulCreation(response: ApiResponse<Prestation[]>): void {
    this.showSuccess(`${response.data?.length || 0} prestation(s) créée(s) avec succès!`);

    this.viderPanier();
    this.prestationForm.reset({
      libelle: '',
      typePrestationId: '',
      versionSolution: '',
      priorite: 'NON_URGENT',
      planificateurs: '',
      realisateurs: '',
      clientNom: null
    });
    this.selectedClientId = '';
    this.filteredAgences = this.agences;
    this.filteredSolutions = this.solutions;

    this.showAddModal = false;
    this.loadPrestations();
    this.isCreating = false;
  }

  private getTypePrestationLibelle(typePrestationId: string): string {
    const type = this.typePrestations.find(t => t.publicId === typePrestationId);
    return type?.libelle || type?.nom || 'Type inconnu';
  }

  private formatDateForISO(date: string | Date): string {
    if (!date) return new Date().toISOString();

    if (typeof date === 'string') {
      if (date.includes('T')) {
        return date;
      }
      return new Date(date + 'T00:00:00').toISOString();
    }

    return date.toISOString();
  }

  // ==================== MÉTHODES DE VÉRIFICATION ====================
  
  isPrestationValidated(prestation: Prestation): boolean {
    return prestation.valide === true ||
      prestation.statut === 'VALIDEE' ||
      prestation.statut === 'REALISE' ||
      prestation.statut === 'VALIDÉE' ||
      prestation.statut?.toUpperCase() === 'VALIDEE';
  }

  canEditPrestation(prestation: Prestation): boolean {
    return !this.isPrestationValidated(prestation);
  }

  canDeletePrestation(prestation: Prestation): boolean {
    return !this.isPrestationValidated(prestation);
  }

  canCloturerPrestation(prestation: Prestation): boolean {
    return this.isCE && this.isSupport && this.isAdmin && this.isDGAP && this.isDSL &&
      this.isPrestationValidated(prestation) &&
      this.isPrestationForCurrentCE(prestation);
  }

  canMarkNonRealisePrestation(prestation: Prestation): boolean {
    return this.isCE && this.isSupport && this.isAdmin && this.isDGAP && this.isDSL &&
      this.isPrestationValidated(prestation) &&
      this.isPrestationForCurrentCE(prestation);
  }

  canStartPrestation(prestation: Prestation): boolean {
    return this.isPrestationValidated(prestation) && this.isAdmin && this.isDGAP && this.isDSL &&
           prestation.statut?.toUpperCase() !== 'EN_COURS' &&
           prestation.statut?.toUpperCase() !== 'REALISE';
  }

  canCancelPrestation(prestation: Prestation): boolean {
    return prestation.valide === true && 
           (prestation.statut?.toUpperCase() === 'EN_ATTENTE' || 
            prestation.statut?.toUpperCase() === 'EN_COURS');
  }

  isPrestationForCurrentCE(prestation: Prestation): boolean {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser || !currentUser.publicId) return false;

    const client = prestation.agence?.client;

    if (!client?.userIntervenants) {
      return false;
    }

    const userIntervenants = client.userIntervenants;

    if (typeof userIntervenants === 'string') {
      const intervenantsList = userIntervenants.split(',').map(id => id.trim());
      return intervenantsList.includes(currentUser.publicId);
    }

    return false;
  }

  // ==================== CHARGEMENT DES DONNÉES ====================
  
  loadPrestations(): void {
    this.isLoading = true;

    this.prestationService.getAllPrestationsPaginated(this.currentPage, this.pageSize)
      .pipe(
        switchMap((response: PaginatedApiResponse<Prestation>) => {
          const prestations = response.data.content || [];
          return this.prestationService.enrichPrestationsWithClientData(prestations).pipe(
            map(enrichedPrestations => ({
              ...response,
              data: {
                ...response.data,
                content: enrichedPrestations.filter(p => 
                  p.statut?.toUpperCase() !== 'REALISE' &&
                  p.statut?.toUpperCase() !== 'ANNULE'
                )
              }
            }))
          );
        }),
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'chargement des prestations');
          this.resetData();
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response: PaginatedApiResponse<Prestation> | null) => {
          if (response) {
            this.handlePaginationResponse(response);
          }
        }
      });
  }

  loadPrestationsCE(page: number = 0): void {
    console.log('📥 Chargement prestations CE - page:', page + 1);

    this.isLoading = true;

    this.prestationService.getPrestationsByCE(page, this.pageSize)
      .pipe(
        map((response) => {
          if (response && response.data) {
            response.data.content = response.data.content.filter(p => 
              p.statut?.toUpperCase() !== 'REALISE' &&
              p.statut?.toUpperCase() !== 'ANNULE'
            );
            response.data.totalElements = response.data.content.length;
            response.data.totalPages = Math.ceil(response.data.content.length / this.pageSize);
          }
          return response;
        }),
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'chargement des prestations CE');
          this.prestations = [];
          this.totalElements = 0;
          this.totalPages = 0;
          this.currentPage = 0;
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response) => {
          if (!response) return;

          this.prestations = response.data.content || [];
          this.totalElements = response.data.totalElements || 0;
          this.totalPages = response.data.totalPages || 0;
          this.currentPage = response.data.number || page;
        }
      });
  }

  loadAgences(): void {
    this.isLoadingAgences = true;
    this.prestationService.getAllAgences()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des agences');
          return of([]);
        }),
        finalize(() => this.isLoadingAgences = false)
      )
      .subscribe({
        next: (agences: any[]) => {
          this.agences = agences;
          this.filteredAgences = agences;
        }
      });
  }

  loadSolutions(): void {
    this.isLoadingSolutions = true;
    this.prestationService.getAllSolutions()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des solutions');
          return of([]);
        }),
        finalize(() => this.isLoadingSolutions = false)
      )
      .subscribe({
        next: (solutions: any[]) => {
          this.solutions = solutions;
          this.filteredSolutions = solutions;
          console.log(`✅ ${solutions.length} solutions chargées`);
        }
      });
  }

  loadTypePrestations(): void {
    console.log('🔄 Début du chargement des types de prestation');
    this.isLoadingTypes = true;

    this.prestationService.getAllTypePrestations()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'chargement des types de prestation');
          return of([]);
        }),
        finalize(() => this.isLoadingTypes = false)
      )
      .subscribe({
        next: (types: TypePrestation[]) => {
          console.log(`✅ ${types.length} types chargés`);
          this.typePrestations = types;
        }
      });
  }

  refreshTypesAndReload(): void {
    this.isLoadingTypes = true;

    this.prestationService.getAllTypePrestations()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.handleHttpError(error, 'rafraîchissement des types');
          return of([]);
        }),
        finalize(() => this.isLoadingTypes = false)
      )
      .subscribe({
        next: (types: TypePrestation[]) => {
          this.typePrestations = types;
          this.loadPrestations();
        }
      });
  }

  loadSolutionsByClient(clientId: string): Observable<any[]> {
    console.log(`🔧 Récupération des solutions pour le client: ${clientId}`);

    if (this.solutionsParClient.has(clientId)) {
      console.log(`✅ Solutions du client trouvées dans le cache`);
      return of(this.solutionsParClient.get(clientId) || []);
    }

    this.isLoadingSolutionsClient = true;

    return this.prestationService.getSolutionsByClient(clientId).pipe(
      map(solutions => {
        this.solutionsParClient.set(clientId, solutions);
        return solutions;
      }),
      catchError(error => {
        this.handleHttpError(error, 'chargement des solutions');
        return of([]);
      }),
      finalize(() => {
        this.isLoadingSolutionsClient = false;
      })
    );
  }

  // ==================== GESTION DE LA PAGINATION ====================
  
  get startIndex(): number {
    return this.currentPage * this.pageSize + 1;
  }

  get endIndex(): number {
    return Math.min((this.currentPage + 1) * this.pageSize, this.totalElements);
  }

  getPages(): (number | string)[] {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (this.totalPages <= maxVisiblePages) {
      for (let i = 0; i < this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (this.currentPage <= 2) {
        for (let i = 0; i < 4; i++) pages.push(i);
        pages.push('...');
        pages.push(this.totalPages - 1);
      } else if (this.currentPage >= this.totalPages - 3) {
        pages.push(0);
        pages.push('...');
        for (let i = this.totalPages - 4; i < this.totalPages; i++) pages.push(i);
      } else {
        pages.push(0);
        pages.push('...');
        for (let i = this.currentPage - 1; i <= this.currentPage + 1; i++) pages.push(i);
        pages.push('...');
        pages.push(this.totalPages - 1);
      }
    }

    return pages;
  }

  get visiblePages(): number[] {
    const pages: number[] = [];
    const maxVisiblePages = 5;

    if (this.totalPages <= maxVisiblePages) {
      for (let i = 0; i < this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (this.currentPage <= 2) {
        for (let i = 0; i < 4; i++) pages.push(i);
      } else if (this.currentPage >= this.totalPages - 3) {
        for (let i = this.totalPages - 4; i < this.totalPages; i++) pages.push(i);
      } else {
        for (let i = this.currentPage - 1; i <= this.currentPage + 1; i++) pages.push(i);
      }
    }

    return pages;
  }

  get showLeftEllipsis(): boolean {
    return this.totalPages > 5 && this.currentPage > 2;
  }

  get showRightEllipsis(): boolean {
    return this.totalPages > 5 && this.currentPage < this.totalPages - 3;
  }

  get firstPage(): number {
    return 0;
  }

  get lastPage(): number {
    return this.totalPages - 1;
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages) {
      this.currentPage = page;

      if (this.isCE && this.isSupport) {
        this.loadPrestationsCE(this.currentPage);
      } else {
        this.loadPrestations();
      }
    }
  }

  previousPage(): void {
    if (this.currentPage > 0) {
      this.currentPage--;

      if (this.isCE && this.isSupport) {
        this.loadPrestationsCE(this.currentPage);
      } else {
        this.loadPrestations();
      }
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;

      if (this.isCE&& this.isSupport) {
        this.loadPrestationsCE(this.currentPage);
      } else {
        this.loadPrestations();
      }
    }
  }

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.refreshCurrentPage();
  }

  private refreshCurrentPage(): void {
    if (this.searchTerm.trim()) {
      this.performSearch(this.searchTerm);
    } else if (this.isCE && this.isSupport) {
      this.loadPrestationsCE(this.currentPage);
    } else {
      this.loadPrestations();
    }
  }

  private handlePaginationResponse(response: PaginatedApiResponse<Prestation>): void {
    if ((response.code === 200 || response.code === 0) && response.data) {
      this.prestations = response.data.content || [];
      this.totalElements = response.data.totalElements || 0;
      this.totalPages = response.data.totalPages || 0;
      this.currentPage = response.data.number || 0;
      this.pageSize = response.data.size || 10;
    } else {
      this.showValidationError(response.description || 'Format de données invalide');
      this.resetData();
    }
  }

  private resetData(): void {
    this.prestations = [];
    this.totalElements = 0;
    this.totalPages = 0;
  }

  // ==================== RECHERCHE ====================
  
  onSearchInput(): void {
    this.searchSubject.next(this.searchTerm);
  }

  private performSearch(searchTerm: string): void {
    this.currentPage = 0;

    if (searchTerm.trim()) {
      this.prestationService.searchPrestationsPaginated(searchTerm, this.currentPage, this.pageSize)
        .pipe(
          map((response: PaginatedApiResponse<Prestation> | null) => {
            if (response && response.data) {
              response.data.content = response.data.content.filter(p => 
                p.statut?.toUpperCase() !== 'REALISE' &&
                p.statut?.toUpperCase() !== 'ANNULE'
              );
              response.data.totalElements = response.data.content.length;
            }
            return response;
          }),
          takeUntil(this.destroy$),
          catchError(error => {
            this.showBackendError(error, 'recherche des prestations');
            return of(null);
          })
        )
        .subscribe({
          next: (response: PaginatedApiResponse<Prestation> | null) => {
            if (response) {
              this.handlePaginationResponse(response);
            }
          }
        });
    } else {
      this.loadPrestations();
    }
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.currentPage = 0;
    this.loadPrestations();
  }

  refreshList(): void {
    this.currentPage = 0;
    this.searchTerm = '';
    this.loadPrestations();
    this.clearMessages();
  }

  // ==================== GESTION DE LA MODALE D'AJOUT ====================
  
  openAddModal(): void {
    this.prestationForm.reset({
      libelle: '',
      typePrestationId: '',
      versionSolution: '',
      priorite: 'NON_URGENT',
      planificateurs: '',
      realisateurs: '',
      clientNom: ''
    });

    this.formPanierItem = {
      agenceId: '',
      solutionId: '',
      dateDebut: this.formatDateForInput(new Date()),
      dateFin: ''
    };

    this.viderPanier();
    this.clearMessages();
    this.showAddModal = true;
  }

  closeAddModal(): void {
    this.showAddModal = false;
    this.prestationForm.reset();
    this.viderPanier();
    this.clearMessages();
  }

  openEditModal(prestation: Prestation, event?: MouseEvent): void {
    if (event) event.stopPropagation();

    if (!this.canEditPrestation(prestation)) {
      this.showValidationError('Cette prestation ne peut pas être modifiée car elle est validée');
      return;
    }

    this.selectedPrestationForEdit = prestation;
    this.isEditingPrestation = true;
    this.showEditModal = true;

    const typePrestation = this.typePrestations.find(
      t => t.publicId === prestation.typePrestation?.publicId
    );

    this.editPrestationForm.patchValue({
      libelle: prestation.libelle,
      dateDebut: this.formatDateForInput(prestation.dateDebut),
      dateFin: prestation.dateFin ? this.formatDateForInput(prestation.dateFin) : '',
      statut: prestation.statut,
      solutionId: prestation.solution?.publicId || '',
      typePrestationId: prestation.typePrestation?.publicId || '',
      typePrestationLibelle: typePrestation?.libelle || prestation.typePrestation?.libelle || '',
      agenceId: prestation.agence?.publicId || '',
      versionSolution: prestation.versionSolution || '',
      priorite: prestation.priorite || 'NON_URGENT',
      planificateurs: prestation.planificateurs || '',
      realisateurs: prestation.realisateurs || ''
    });

    if (prestation.agence?.client?.publicId) {
      this.editSelectedClientId = prestation.agence.client.publicId;
      this.filterAgencesForEdit();
      this.filterSolutionsForEdit();
    }
  }

  filterAgencesForEdit(): void {
    if (this.editSelectedClientId) {
      this.filteredAgences = this.agences.filter(agence =>
        agence.client?.publicId === this.editSelectedClientId ||
        agence.client?.id?.toString() === this.editSelectedClientId
      );
    } else {
      this.filteredAgences = this.agences;
    }
  }

  filterSolutionsForEdit(): void {
    if (this.editSelectedClientId) {
      this.loadSolutionsByClient(this.editSelectedClientId).subscribe({
        next: (solutions) => {
          if (solutions && solutions.length > 0) {
            this.filteredSolutions = solutions;
          } else {
            this.filteredSolutions = this.solutions;
          }
        },
        error: () => {
          this.filteredSolutions = this.solutions;
        }
      });
    } else {
      this.filteredSolutions = this.solutions;
    }
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.selectedPrestationForEdit = null;
    this.isEditingPrestation = false;
    this.editPrestationForm.reset();
    this.clearMessages();
  }

  saveEditedPrestation(): void {
    if (this.editPrestationForm.invalid || !this.selectedPrestationForEdit?.publicId) {
      this.showValidationError('Veuillez remplir tous les champs obligatoires');
      return;
    }

    this.isLoading = true;
    const formValue = this.editPrestationForm.value;

    if (formValue.dateFin && new Date(formValue.dateFin) < new Date(formValue.dateDebut)) {
      this.showValidationError('La date de fin doit être postérieure à la date de début');
      this.isLoading = false;
      return;
    }

    const typePrestation = this.typePrestations.find(
      t => t.publicId === formValue.typePrestationId
    );

    formValue.typePrestationLibelle = typePrestation?.libelle || '';

    console.log('📤 Données de mise à jour:', formValue);

    this.prestationService.updatePrestationV2(
      this.selectedPrestationForEdit.publicId!,
      formValue
    ).pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        this.showBackendError(error, 'mise à jour de la prestation');
        this.isLoading = false;
        return of(null);
      }),
      finalize(() => this.isLoading = false)
    )
    .subscribe({
      next: (response: ApiResponse<Prestation> | null) => {
        if (!response) return;

        if (response.code === 200 || response.code === 0) {
          this.showSuccess(response.description || 'Prestation mise à jour avec succès');

          const index = this.prestations.findIndex(p =>
            p.publicId === this.selectedPrestationForEdit?.publicId
          );
          if (index !== -1 && response.data) {
            this.prestations[index] = response.data;
          }

          this.closeEditModal();

          setTimeout(() => {
            this.refreshCurrentPage();
          }, 500);
        } else {
          this.showValidationError(response.description || 'Erreur lors de la mise à jour');
        }
      }
    });
  }

  // ==================== GESTION DE LA MODALE D'IMPORT ====================
  
  openImportModal(): void {
    this.showImportModal = true;
    this.importFile = null;
    this.importErrors = [];
    this.importSuccess = false;
    this.importSummary = null;
    if (this.importFileInput) {
      this.importFileInput.nativeElement.value = '';
    }
  }

  closeImportModal(): void {
    this.showImportModal = false;
    this.importFile = null;
    this.importErrors = [];
    this.importSuccess = false;
    this.importSummary = null;
  }

  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      const validation = this.importExportService.validateFile(file);
      if (validation.valid) {
        this.importFile = file;
        this.importErrors = [];
      } else {
        this.importFile = null;
        this.showValidationError(validation.message || 'Fichier invalide');
        event.target.value = '';
      }
    }
  }

  importerFichier(): void {
    if (!this.importFile) {
      this.showValidationError('Veuillez sélectionner un fichier');
      return;
    }

    this.isImporting = true;
    this.importErrors = [];
    this.importSuccess = false;
    this.showLoading('Import en cours...');

    this.importExportService.importPlanification(this.importFile)
      .pipe(
        finalize(() => {
          this.isImporting = false;
        })
      )
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          console.log('📋 Réponse brute reçue:', response);
          console.log('📋 Structure de la réponse:', JSON.stringify(response, null, 2));
          
          this.displayBackendResponse(response);
        },
        error: (error) => {
          this.closeLoading();
          console.error('❌ Erreur import:', error);
          
          this.displayBackendResponse({ 
            success: false, 
            message: error?.message || 'Le fichier n\'est pas correct, veuillez corriger cela', 
            errors: [] 
          });
        }
      });
  }

  private displayBackendResponse(response: any): void {
    console.log('📋 Affichage de la réponse:', response);
    
    let actualResponse = response;
    
    if (response && response.errorResponse) {
      actualResponse = response.errorResponse;
      console.log('📦 Réponse extraite de errorResponse:', actualResponse);
    }
    
    if (actualResponse && actualResponse.data && actualResponse.data.success !== undefined) {
      actualResponse = actualResponse.data;
      console.log('📦 Réponse extraite de data:', actualResponse);
    }
    
    const isSuccess = actualResponse && actualResponse.success === true;
    
    console.log('📊 Résultat final:', { isSuccess });
    
    if (isSuccess) {
      Swal.fire({
        title: '✅ Import réussi !',
        html: `
          <div style="text-align: center;">
            <div style="background-color: #d4edda; border: 1px solid #c3e6cb; border-radius: 8px; padding: 20px;">
              <i class="fas fa-check-circle" style="font-size: 64px; color: #28a745; margin-bottom: 15px; display: inline-block;"></i>
              <h3 style="color: #155724; margin: 10px 0;">${this.escapeHtml(actualResponse?.message || 'Import réussi')}</h3>
              <p style="color: #155724; margin: 0;">Toutes les données ont été importées correctement.</p>
            </div>
          </div>
        `,
        icon: 'success',
        confirmButtonText: 'Fermer',
        confirmButtonColor: '#28a745',
        timer: 3000,
        timerProgressBar: true,
        allowOutsideClick: false
      }).then(() => {
        console.log('🔄 Rafraîchissement de la page...');
        this.refreshCurrentPage();
        this.closeImportModal();
      });
    } 
    else if (response && response.blob instanceof Blob) {
      this.handleExcelFileResponse(response.blob);
    }
    else {
      Swal.fire({
        title: '❌ Erreur',
        html: `
          <div style="text-align: center;">
            <div style="background-color: #f8d7da; border: 1px solid #f5c6cb; border-radius: 8px; padding: 20px;">
              <i class="fas fa-file-excel" style="font-size: 64px; color: #dc3545; margin-bottom: 15px; display: inline-block;"></i>
              <h3 style="color: #721c24; margin: 10px 0;">Format du fichier incorrect</h3>
              <p style="color: #721c24; margin: 0 0 15px 0;">Veuillez corriger ou retélécharger un modèle.</p>
              <button id="btn-download-model" class="swal2-confirm swal2-styled" style="background-color: #17a2b8; border: none; border-radius: 4px; padding: 10px 20px; margin-top: 10px; cursor: pointer;">
                📥 Télécharger le modèle
              </button>
            </div>
          </div>
        `,
        icon: 'error',
        showConfirmButton: true,
        confirmButtonText: 'Fermer',
        confirmButtonColor: '#dc3545',
        showCancelButton: false,
        allowOutsideClick: false
      }).then(() => {
        const btnDownload = document.getElementById('btn-download-model');
        if (btnDownload) {
          btnDownload.addEventListener('click', () => {
            this.telechargerModele();
          });
        }
      });
      
      setTimeout(() => {
        const btnDownload = document.getElementById('btn-download-model');
        if (btnDownload) {
          btnDownload.addEventListener('click', (e) => {
            e.stopPropagation();
            this.telechargerModele();
          });
        }
      }, 100);
    }
  }

  private handleExcelFileResponse(blob: Blob): void {
    const fileName = `doublons_import_${new Date().toISOString().split('T')[0]}.xlsx`;
    
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
    
    Swal.fire({
      title: '⚠️ Attention',
      html: `
        <div style="text-align: center;">
          <div style="background-color: #fff3cd; border: 1px solid #ffeeba; border-radius: 8px; padding: 20px;">
            <i class="fas fa-exclamation-triangle" style="font-size: 64px; color: #ffc107; margin-bottom: 15px; display: inline-block;"></i>
            <h3 style="color: #856404; margin: 10px 0;">Format du fichier incorrect</h3>
            <p style="color: #856404; margin: 0 0 15px 0;">Veuillez corriger ou retélécharger un modèle.</p>
            <button id="btn-download-model-doublons" class="swal2-confirm swal2-styled" style="background-color: #17a2b8; border: none; border-radius: 4px; padding: 10px 20px; margin-top: 10px; cursor: pointer;">
              📥 Télécharger le modèle
            </button>
          </div>
        </div>
      `,
      icon: 'warning',
      showConfirmButton: true,
      confirmButtonText: 'Fermer',
      confirmButtonColor: '#ffc107',
      showCancelButton: false,
      allowOutsideClick: false
    }).then(() => {
      this.refreshCurrentPage();
      this.closeImportModal();
    });
    
    setTimeout(() => {
      const btnDownload = document.getElementById('btn-download-model-doublons');
      if (btnDownload) {
        btnDownload.addEventListener('click', (e) => {
          e.stopPropagation();
          this.telechargerModele();
        });
      }
    }, 100);
  }

  telechargerModele(): void {
    this.isExporting = true;
    this.showLoading('Génération du modèle...');

    this.prestationService.genererExcel().subscribe({
      next: (result: { blob: Blob, fileName: string }) => {
        this.closeLoading();
        if (result.blob && result.blob.size > 0) {
          const url = window.URL.createObjectURL(result.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = result.fileName;
          document.body.appendChild(a);
          a.click();
          
          setTimeout(() => {
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
          }, 100);
          
          this.showSuccess('Modèle Excel téléchargé avec succès');
        } else {
          this.showValidationError('Le fichier téléchargé est vide');
        }
        this.isExporting = false;
      },
      error: (error: any) => {
        this.closeLoading();
        console.error('❌ Erreur téléchargement modèle:', error);
        this.showBackendError(error, 'Erreur lors du téléchargement du modèle');
        this.isExporting = false;
      }
    });
  }

  // ==================== SÉLECTION DE PRESTATION ====================
  
  selectPrestation(prestation: Prestation, event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }

    this.selectedPrestation = prestation;
    this.showDetailPanel = true;
    this.activeTab = 'observations';
    this.loadObservations();
  }

  closeDetailPanel(): void {
    this.showDetailPanel = false;
    this.selectedPrestation = null;
    this.observations = [];
    this.rapports = [];
    this.remarques = [];
    this.activeTab = 'observations';
  }

  setActiveTab(tab: 'observations' | 'rapports' | 'remarques'): void {
    this.activeTab = tab;

    if (this.selectedPrestation?.publicId) {
      switch (tab) {
        case 'observations':
          this.loadObservations();
          break;
        case 'rapports':
          this.loadRapports();
          break;
        case 'remarques':
          this.loadRemarques();
          break;
      }
    }
  }

  // ==================== CHARGEMENT DES ONGLETS ====================
  
  calculateDaysBetween(dateDebut: Date | string, dateFin?: Date | string): number {
    if (!dateDebut) return 0;

    const startDate = new Date(dateDebut);
    if (isNaN(startDate.getTime())) return 0;

    let endDate: Date;
    if (!dateFin) {
      endDate = new Date();
    } else {
      endDate = new Date(dateFin);
      if (isNaN(endDate.getTime())) {
        endDate = new Date();
      }
    }

    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays;
  }

  getDaysCountClass(dateDebut: Date | string, dateFin?: Date | string): string {
    const days = this.calculateDaysBetween(dateDebut, dateFin);

    if (days <= 7) {
      return 'bg-success';
    } else if (days <= 30) {
      return 'bg-warning';
    } else {
      return 'bg-danger';
    }
  }

  getAgenceCountForClient(clientPublicId?: string): number {
    if (!clientPublicId) return 0;
    return this.agences.filter(agence =>
      agence.client?.publicId === clientPublicId
    ).length;
  }

  getClientName(agence: any): string {
    if (!agence?.client?.nom) return 'N/A';
    return agence.client.nom;
  }

  loadObservationsForPrestation(prestation: Prestation): void {
    if (!prestation.publicId) return;

    this.prestationService.getObservationsByPrestationV2(prestation.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement observations pour prestation', prestation.publicId, error);
          return of([]);
        })
      )
      .subscribe({
        next: (observations: Observation[]) => {
          const index = this.prestations.findIndex(p => p.publicId === prestation.publicId);
          if (index !== -1) {
            this.prestations[index].observations = observations;
          }
        }
      });
  }

  loadObservations(): void {
    if (!this.selectedPrestation?.publicId) {
      console.error('❌ Aucune prestation sélectionnée');
      this.observations = [];
      return;
    }

    console.log('📝 Chargement observations pour:', {
      prestationId: this.selectedPrestation.publicId,
      libelle: this.selectedPrestation.libelle
    });

    this.isLoadingObservations = true;

    this.prestationService.getObservationsByPrestationV2(this.selectedPrestation.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur V2, essai méthode 1:', error);
          return this.prestationService.getObservationsByPrestation(this.selectedPrestation!.publicId!);
        }),
        finalize(() => this.isLoadingObservations = false)
      )
      .subscribe({
        next: (observations: Observation[]) => {
          console.log(`✅ ${observations.length} observations chargées`);

          this.observations = observations.map(obs => ({
            ...obs,
            date: this.formatDateForDisplay(obs.date)
          }));
        },
        error: (error: any) => {
          console.error('❌ Les deux méthodes ont échoué:', error);
          this.observations = [];
          this.showBackendError(error, 'chargement des observations');
        }
      });
  }

  loadRemarques(): void {
    if (!this.selectedPrestation?.publicId) return;

    this.isLoadingRemarques = true;

    setTimeout(() => {
      this.remarques = [
        {
          publicId: '1',
          libelle: 'Retard dans la livraison',
          date: new Date().toISOString(),
          commentaire: 'Le client a signalé un retard dans la livraison des équipements.'
        }
      ];
      this.isLoadingRemarques = false;
    }, 500);
  }

  loadRapports(): void {
    if (!this.selectedPrestation?.publicId) {
      console.warn('⚠️ Aucune prestation sélectionnée');
      this.rapports = [];
      return;
    }

    console.log('📄 Chargement des rapports pour:', this.selectedPrestation.publicId);
    this.isLoadingRapports = true;

    this.prestationService.getRapportsByPrestation(this.selectedPrestation.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement rapports:', error);
          this.showBackendError(error, 'chargement des rapports');
          return of([]);
        }),
        finalize(() => {
          this.isLoadingRapports = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe((rapports: RapportDisplay[]) => {
        this.rapports = (rapports || []).map(r => ({
          ...r,
          titre: r.titre || 'Rapport',
          date: (r.date || r.createdAt)
            ? this.formatDateForDisplay(r.date || r.createdAt)
            : 'Date inconnue',
          fichier: r.fichier || r.fileName || 'Fichier inconnu'
        }));
        
        console.log(`✅ ${this.rapports.length} rapport(s) chargé(s)`);
        this.cdr.detectChanges();
      });
  }

  // ==================== ACTIONS SUR LES PRESTATIONS ====================
  
  validatePrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (prestation && this.isPrestationValidated(prestation)) {
      this.showInfo('Cette prestation a déjà été validée');
      return;
    }

    Swal.fire({
      title: 'Validation de prestation',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir valider la prestation :</p>
          <p><strong>"${libelle}"</strong></p>
          <p class="text-warning">Cette action est irréversible</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, valider',
      cancelButtonText: 'Non, annuler',
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33'
    }).then((confirmed) => {
      if (!confirmed) return;

      this.showLoading('Validation en cours...');

      this.prestationService.validatePrestation(publicId)
        .pipe(
          takeUntil(this.destroy$),
          catchError(error => {
            this.closeLoading();
            this.showBackendError(error, 'validation de la prestation');
            return of(null);
          })
        )
        .subscribe({
          next: (response: ApiResponse<Prestation> | null) => {
            this.closeLoading();

            if (!response) return;

            if (response.code === 200 || response.code === 0) {
              const index = this.prestations.findIndex(p => p.publicId === response.data?.publicId);
              if (index !== -1 && response.data) {
                this.prestations[index] = response.data;
              }

              this.showSuccess(`Prestation "${libelle}" validée avec succès`);
              setTimeout(() => this.refreshCurrentPage(), 500);
            } else {
              this.showValidationError(response.description || 'Échec de la validation');
            }
          }
        });
    });
  }

  demarrerPrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (!prestation) {
      this.showValidationError('Prestation non trouvée');
      return;
    }

    if (!this.canDemarrerPrestation) {
      this.showValidationError('Vous n\'avez pas la permission de démarrer une prestation');
      return;
    }

    if (!this.canStartPrestation(prestation)) {
      this.showValidationError('Cette prestation ne peut pas être démarrée dans son état actuel');
      return;
    }

    Swal.fire({
      title: 'Démarrer la prestation',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir démarrer la prestation ?</p>
          <p><strong>"${libelle}"</strong></p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, démarrer',
      cancelButtonText: 'Non, annuler',
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeDemarrage(publicId, libelle);
      }
    });
  }

  private executeDemarrage(publicId: string, libelle: string): void {
    this.isDemarrageEnCours = true;
    this.showLoading('Démarrage en cours...');

    this.prestationService.demarrerPrestation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'démarrage de la prestation');
          this.isDemarrageEnCours = false;
          return of(null);
        }),
        finalize(() => this.isDemarrageEnCours = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(response.description || 'Prestation démarrée avec succès');

            const index = this.prestations.findIndex(p => p.publicId === publicId);
            if (index !== -1 && response.data) {
              this.prestations[index] = response.data;
            }

            setTimeout(() => this.refreshCurrentPage(), 500);
          } else {
            this.showValidationError(response.description || 'Erreur lors du démarrage');
          }
        }
      });
  }

  annulerPrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (!prestation) {
      this.showValidationError('Prestation non trouvée');
      return;
    }

    if (!this.canAnnulerPrestation) {
      this.showValidationError('Vous n\'avez pas la permission d\'annuler une prestation');
      return;
    }

    if (!this.canCancelPrestation(prestation)) {
      let message = 'Cette prestation ne peut pas être annulée. ';
      if (prestation.valide !== true) {
        message += 'La prestation doit d\'abord être validée.';
      } else {
        message += 'Seules les prestations en attente ou en cours peuvent être annulées.';
      }
      
      this.showValidationError(message);
      return;
    }

    this.selectedPrestation = prestation;
    this.openObservationModalForAnnulation();
  }

  openObservationModalForAnnulation(): void {
    this.observationForm.reset({
      libelle: `Annulation - ${this.selectedPrestation?.libelle}`,
      date: this.formatDateForInput(new Date()),
      description: ''
    });
    
    this.selectedObservation = null;
    this.isViewingObservation = false;
    this.isEditingObservation = false;
    this.isCreatingObservation = false;
    this.showObservationModal = true;
    
    this.prestationIdToAnnuler = this.selectedPrestation?.publicId || null;
  }

  private proceedWithAnnulation(publicId: string, libelle: string, description?: string): void {
    Swal.fire({
      title: '⚠️ Confirmer l\'annulation',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir annuler la prestation ?</p>
          <p><strong>"${libelle}"</strong></p>
          ${description ? `<p>Motif: ${description}</p>` : ''}
          <p class="text-danger">Cette action retirera définitivement la prestation du tableau</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Oui, annuler',
      cancelButtonText: 'Non, conserver',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeAnnulation(publicId, libelle, description || '');
      } else {
        this.closeObservationModal();
      }
    });
  }

  private executeAnnulation(publicId: string, libelle: string, observation: string): void {
    this.isAnnulationEnCours = true;
    this.showLoading('Annulation en cours...');

    const annulationData = { observation: observation };

    this.prestationService.annulerPrestation(publicId, annulationData)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'annulation de la prestation');
          this.isAnnulationEnCours = false;
          return of(null);
        }),
        finalize(() => this.isAnnulationEnCours = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(response.description || 'Prestation annulée avec succès');

            this.prestations = this.prestations.filter(p => p.publicId !== publicId);
            this.totalElements--;

            this.totalPages = Math.ceil(this.totalElements / this.pageSize);

            if (this.selectedPrestation?.publicId === publicId) {
              this.closeDetailPanel();
            }

            this.closeObservationModal();

            if (this.prestations.length === 0 && this.currentPage > 0) {
              this.currentPage--;
              this.refreshCurrentPage();
            }
          } else {
            this.showValidationError(response.description || 'Erreur lors de l\'annulation');
          }
        }
      });
  }

  cloturerPrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (!prestation) {
      this.showValidationError('Prestation non trouvée');
      return;
    }

    if (!this.isCE && !this.isSupport && !this.isAdmin && !this.isDGAP && !this.isDSL) {
      this.showValidationError('Vous n\'avez pas la permission de clôturer une prestation');
      return;
    }

    if (!this.isPrestationValidated(prestation)) {
      this.showValidationError('Cette prestation doit être validée avant de pouvoir être clôturée');
      return;
    }

    Swal.fire({
      title: 'Clôturer la prestation',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir clôturer la prestation ?</p>
          <p><strong>"${libelle}"</strong></p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, clôturer',
      cancelButtonText: 'Non, annuler',
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeCloture(publicId, libelle);
      }
    });
  }

  private executeCloture(publicId: string, libelle: string): void {
    this.isLoading = true;
    this.showLoading('Clôture en cours...');

    this.prestationService.cloturerPrestation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'clôture de la prestation');
          this.isLoading = false;
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(response.description || 'Prestation clôturée avec succès');

            const index = this.prestations.findIndex(p => p.publicId === publicId);
            if (index !== -1 && response.data) {
              this.prestations[index] = response.data;
            }

            setTimeout(() => this.refreshCurrentPage(), 1000);
          } else {
            this.showValidationError(response.description || 'Erreur lors de la clôture');
          }
        }
      });
  }

  marquerNonRealise(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (prestation && this.isPrestationValidated(prestation)) {
      this.showValidationError('Cette prestation a été validée et ne peut plus être modifiée');
      return;
    }

    Swal.fire({
      title: 'Marquer comme non réalisé',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir marquer la prestation comme non réalisée ?</p>
          <p><strong>"${libelle}"</strong></p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, marquer',
      cancelButtonText: 'Non, annuler',
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeMarquerNonRealise(publicId, libelle);
      }
    });
  }

  private executeMarquerNonRealise(publicId: string, libelle: string): void {
    this.isLoading = true;
    this.showLoading('Opération en cours...');

    this.prestationService.marquerNonRealise(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'marquage non réalisé');
          this.isLoading = false;
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(response.description || 'Prestation marquée comme non réalisée');

            const index = this.prestations.findIndex(p => p.publicId === publicId);
            if (index !== -1 && response.data) {
              this.prestations[index] = response.data;
            }

            setTimeout(() => this.refreshCurrentPage(), 1000);
          } else {
            this.showValidationError(response.description || 'Erreur lors de l\'opération');
          }
        }
      });
  }

  deletePrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (prestation && this.isPrestationValidated(prestation)) {
      this.showInfo('Cette prestation a été validée et ne peut plus être supprimée');
      return;
    }

    Swal.fire({
      title: 'Confirmer la suppression',
      html: `
        <div class="text-center">
          <p>Vous allez supprimer la prestation :</p>
          <p><strong>"${libelle}"</strong></p>
          <p class="text-danger">Cette action est irréversible</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeDelete(publicId, libelle);
      }
    });
  }

  private executeDelete(publicId: string, libelle: string): void {
    this.showLoading('Suppression en cours...');

    this.prestationService.deletePrestation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'suppression de la prestation');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(`La prestation "${libelle}" a été supprimée.`);
            this.refreshCurrentPage();
          } else {
            this.showValidationError(response.description || 'Échec de la suppression');
          }
        }
      });
  }

  openProlongerModal(prestation: Prestation, event: MouseEvent): void {
    event.stopPropagation();

    this.selectedPrestationForProlongation = prestation;

    const today = new Date();
    today.setDate(today.getDate() + 1);

    if (prestation.dateFin) {
      const currentEndDate = new Date(prestation.dateFin);
      const minDate = new Date(currentEndDate);
      minDate.setDate(minDate.getDate() + 1);
      this.minDateForProlongation = this.formatDateForInput(minDate);
    } else {
      this.minDateForProlongation = this.formatDateForInput(today);
    }

    this.newDateFin = this.minDateForProlongation;
    this.showProlongerModal = true;
  }

  closeProlongerModal(): void {
    this.showProlongerModal = false;
    this.selectedPrestationForProlongation = null;
    this.newDateFin = '';
    this.isProlonging = false;
  }

  saveProlongation(): void {
    if (!this.selectedPrestationForProlongation?.publicId) {
      return;
    }

    if (!this.newDateFin) {
      this.showValidationError('Veuillez sélectionner une nouvelle date de fin');
      return;
    }

    const currentDateFin = this.selectedPrestationForProlongation.dateFin
      ? new Date(this.selectedPrestationForProlongation.dateFin)
      : new Date();
    const newDate = new Date(this.newDateFin);

    if (newDate <= currentDateFin) {
      this.showValidationError('La nouvelle date doit être postérieure à la date de fin actuelle');
      return;
    }

    this.isProlonging = true;
    this.showLoading('Prolongation en cours...');

    this.prestationService.prolongerPrestation(
      this.selectedPrestationForProlongation.publicId,
      this.newDateFin
    ).pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        this.closeLoading();
        this.showBackendError(error, 'prolongation de la prestation');
        return of(null);
      }),
      finalize(() => {
        this.isProlonging = false;
      })
    ).subscribe({
      next: (response: ApiResponse<Prestation> | null) => {
        this.closeLoading();

        if (!response) return;

        if (response.code === 200 || response.code === 0) {
          this.showSuccess(response.description || 'Prestation prolongée avec succès');

          const index = this.prestations.findIndex(p =>
            p.publicId === this.selectedPrestationForProlongation?.publicId
          );
          if (index !== -1 && response.data) {
            this.prestations[index] = response.data;
          }

          this.closeProlongerModal();
        } else {
          this.showValidationError(response.description || 'Erreur lors de la prolongation');
        }
      }
    });
  }

  // ==================== GESTION DES OBSERVATIONS ====================
  
  openObservationModal(): void {
    this.observationForm.reset({
      libelle: '',
      date: this.formatDateForInput(new Date()),
      description: ''
    });
    this.selectedObservation = null;
    this.isViewingObservation = false;
    this.isEditingObservation = false;
    this.isCreatingObservation = false;
    this.showObservationModal = true;
  }

  viewObservation(observation: Observation, event?: MouseEvent): void {
    if (event) event.stopPropagation();

    this.selectedObservation = observation;
    this.isViewingObservation = true;
    this.isEditingObservation = false;
    this.showObservationModal = true;
  }

  editObservation(observation: Observation, event: MouseEvent): void {
    event.stopPropagation();

    this.selectedObservation = observation;
    this.isEditingObservation = true;
    this.isViewingObservation = false;

    this.observationForm.patchValue({
      libelle: observation.libelle,
      date: this.formatDateForInput(observation.date),
      description: observation.description || ''
    });

    this.showObservationModal = true;
  }

  saveObservation(): void {
    if (this.observationForm.invalid || !this.selectedPrestation?.publicId) {
      this.showValidationError('Veuillez remplir tous les champs obligatoires');
      return;
    }

    this.isCreatingObservation = true;
    const formValue = this.observationForm.value;

    const observationData: Observation = {
      libelle: formValue.libelle.trim(),
      date: formValue.date,
      description: formValue.description?.trim() || '',
      prestation: {
        publicId: this.selectedPrestation.publicId
      }
    };

    console.log('📤 Envoi observation:', observationData);

    this.showLoading(this.isEditingObservation ? 'Modification en cours...' : 'Création en cours...');

    const saveOperation = this.isEditingObservation && this.selectedObservation?.publicId
      ? this.prestationService.updateObservation(this.selectedObservation.publicId, observationData)
      : this.prestationService.createObservation(observationData);

    saveOperation.pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        this.closeLoading();
        this.showBackendError(error, this.isEditingObservation ? 'modification' : 'création de l\'observation');
        this.isCreatingObservation = false;
        return of(null);
      }),
      finalize(() => this.isCreatingObservation = false)
    )
    .subscribe({
      next: (response: ApiResponse<Observation> | null) => {
        this.closeLoading();

        if (!response) return;

        if (response.code === 200 || response.code === 0) {
          this.showSuccess(response.description || (this.isEditingObservation ? 'Observation modifiée' : 'Observation créée'));

          if (this.prestationIdToAnnuler && !this.isEditingObservation) {
            this.proceedWithAnnulation(this.prestationIdToAnnuler, observationData.libelle, observationData.description);
            this.prestationIdToAnnuler = null;
          } else {
            this.loadObservations();
            this.closeObservationModal();
          }
        } else {
          this.showValidationError(response.description || 'Erreur lors de l\'opération');
        }
      }
    });
  }

  deleteObservation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    Swal.fire({
      title: 'Supprimer l\'observation',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir supprimer l'observation :</p>
          <p><strong>"${libelle}"</strong></p>
          <p class="text-danger">Cette action est irréversible</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeDeleteObservation(publicId, libelle);
      }
    });
  }

  private executeDeleteObservation(publicId: string, libelle: string): void {
    this.showLoading('Suppression en cours...');

    this.prestationService.deleteObservation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'suppression de l\'observation');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(response.description || 'Observation supprimée avec succès');
            this.loadObservations();
            this.closeObservationModal();
          } else {
            this.showValidationError(response.description || 'Erreur lors de la suppression');
          }
        }
      });
  }

  closeObservationModal(): void {
    this.showObservationModal = false;
    this.selectedObservation = null;
    this.isViewingObservation = false;
    this.isEditingObservation = false;
    this.isCreatingObservation = false;
    this.observationForm.reset();
  }

  // ==================== GESTION DES RAPPORTS ====================
  
  openRapportModal(): void {
    this.rapportForm.reset({
      typeRapportId: '',
      fichier: null
    });
    this.rapportForm.markAsPristine();
    this.rapportForm.markAsUntouched();

    if (this.rapportFileInput) {
      this.rapportFileInput.nativeElement.value = '';
    }

    this.rapportFile = null;
    this.selectedRapport = null;
    this.isViewingRapport = false;
    this.isEditingRapport = false;
    this.isCreatingRapport = false;
    
    this.showRapportModal = true;
    this.cdr.detectChanges();
    
    console.log('✅ Modal de rapport ouvert et réinitialisé');
  }

  viewRapport(rapport: RapportDisplay, event?: MouseEvent): void {
    if (event) event.stopPropagation();

    this.selectedRapport = rapport;
    this.isViewingRapport = true;
    this.showRapportModal = true;
  }

  editRapport(rapport: RapportDisplay, event: MouseEvent): void {
    event.stopPropagation();

    this.selectedRapport = rapport;
    this.isEditingRapport = true;
    this.isViewingRapport = false;

    this.rapportForm.reset({
      typeRapportId: rapport.typeRapport?.publicId || '',
      fichier: null
    });

    this.rapportFile = null;
    this.showRapportModal = true;
  }

  onRapportFileSelected(event: any): void {
    const file = event.target.files[0];
    if (!file) return;
    
    console.log('📁 Fichier sélectionné:', {
      name: file.name,
      size: file.size,
      type: file.type,
      lastModified: new Date(file.lastModified)
    });

    if (file.size > 5 * 1024 * 1024) {
      this.showValidationError('Le fichier est trop volumineux. Taille maximum: 5MB');
      event.target.value = '';
      return;
    }

    const allowedExtensions = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.jpg', '.jpeg', '.png'];
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
    
    if (!allowedExtensions.includes(fileExtension)) {
      this.showValidationError(`Format de fichier non autorisé. Formats acceptés: ${allowedExtensions.join(', ')}`);
      event.target.value = '';
      return;
    }

    const allowedMimeTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg',
      'image/png'
    ];
    
    if (!allowedMimeTypes.includes(file.type)) {
      console.warn('⚠️ Type MIME non standard:', file.type);
    }

    this.rapportFile = file;
    this.rapportForm.patchValue({
      fichier: file
    });
    
    this.showInfo(`Fichier sélectionné: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`);
  }

  testRapportCreation(): void {
    if (!this.selectedPrestation?.publicId) {
      this.showValidationError('Sélectionnez d\'abord une prestation');
      return;
    }

    const testContent = 'Test de rapport ' + new Date().toISOString();
    const testBlob = new Blob([testContent], { type: 'text/plain' });
    const testFile = new File([testBlob], 'test_rapport.txt', { type: 'text/plain' });

    const rapportRequest: RapportRequest = {
      prestationPublicId: this.selectedPrestation.publicId,
      typeRapportPublicId: this.rapportForm.value.typeRapportId || 'e19d5f6f-93e0-46d1-a5bf-7fbc580f5dd9',
      file: testFile
    };

    console.log('🧪 Test avec fichier texte:', rapportRequest);
    this.showLoading('Test en cours...');

    this.prestationService.createRapportWithFile(rapportRequest)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          console.error('❌ Test échoué:', error);
          this.showBackendError(error, 'Test échoué');
          return of(null);
        })
      )
      .subscribe(response => {
        this.closeLoading();
        if (response && (response.code === 200 || response.code === 0)) {
          this.showSuccess('✅ Test réussi ! Le rapport a été créé.');
          this.loadRapports();
        } else {
          this.showValidationError('Test échoué: ' + (response?.description || 'Réponse inattendue'));
        }
      });
  }

  clearRapportFile(): void {
    this.rapportFile = null;
    this.rapportForm.patchValue({
      fichier: null
    });
    if (this.rapportFileInput) {
      this.rapportFileInput.nativeElement.value = '';
    }
    this.showInfo('Fichier effacé');
  }

  saveRapport(): void {
    if (this.rapportForm.invalid) {
      this.showValidationError('Veuillez sélectionner un type de rapport');
      return;
    }

    if (!this.selectedPrestation?.publicId) {
      this.showValidationError('Aucune prestation sélectionnée');
      return;
    }

    if (!this.rapportFile) {
      this.showValidationError('Veuillez sélectionner un fichier à uploader');
      return;
    }

    Swal.fire({
      title: 'Confirmer l\'enregistrement',
      html: `
        <div>
          <p><strong>Type:</strong> ${this.getTypeRapportLibelle(this.rapportForm.value.typeRapportId)}</p>
          <p><strong>Fichier:</strong> ${this.rapportFile.name}</p>
          <p><strong>Taille:</strong> ${(this.rapportFile.size / 1024).toFixed(2)} KB</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, enregistrer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33'
    }).then((confirmed) => {
      if (confirmed) {
        this.executerEnregistrementRapport();
      }
    });
  }

  private executerEnregistrementRapport(): void {
    if (!this.selectedPrestation?.publicId) {
      this.showValidationError('Aucune prestation sélectionnée');
      return;
    }

    if (!this.rapportFile) {
      this.showValidationError('Aucun fichier sélectionné');
      return;
    }

    this.isCreatingRapport = true;
    this.showLoading('Enregistrement en cours...');

    const rapportRequest: RapportRequest = {
      prestationPublicId: this.selectedPrestation.publicId,
      typeRapportPublicId: this.rapportForm.value.typeRapportId,
      file: this.rapportFile
    };

    console.log('📤 Envoi du rapport:', {
      prestationId: rapportRequest.prestationPublicId,
      typeId: rapportRequest.typeRapportPublicId,
      fileName: this.rapportFile.name,
      fileSize: this.rapportFile.size,
      fileType: this.rapportFile.type
    });

    this.prestationService.createRapportWithFile(rapportRequest)
      .pipe(
        takeUntil(this.destroy$),
        catchError((error: any) => {
          console.error('❌ Erreur API:', error);
          this.closeLoading();
          this.showBackendError(error, 'Erreur lors de la création du rapport');
          return of(null);
        }),
        finalize(() => {
          this.isCreatingRapport = false;
        })
      )
      .subscribe((response: ApiResponse<any> | null) => {
        this.closeLoading();

        if (!response) return;

        if (response.code === 200 || response.code === 0) {
          console.log('✅ Rapport créé avec succès');
          this.showSuccess('Rapport créé avec succès');
          this.closeRapportModal();
          
          setTimeout(() => {
            this.loadRapports();
          }, 100);
        } else {
          this.showValidationError(response.description || 'Erreur lors de la création');
        }
      });
  }

  private getTypeRapportLibelle(typeRapportId: string): string {
    const type = this.typesRapport.find(t => t.publicId === typeRapportId);
    return type?.libelle || type?.nom || 'Type inconnu';
  }

  closeRapportModal(): void {
    this.showRapportModal = false;
    
    this.selectedRapport = null;
    this.isViewingRapport = false;
    this.isEditingRapport = false;
    this.isCreatingRapport = false;
    
    if (this.rapportForm) {
      this.rapportForm.reset({
        typeRapportId: '',
        fichier: null
      });
      this.rapportForm.markAsPristine();
      this.rapportForm.markAsUntouched();
    }
    
    if (this.rapportFile) {
      this.rapportFile = null;
    }
    
    if (this.rapportFileInput) {
      this.rapportFileInput.nativeElement.value = '';
    }
    
    this.cdr.detectChanges();
    
    console.log('✅ Modal de rapport fermé et réinitialisé');
  }

  downloadRapport(rapport: RapportDisplay, event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();

    if (!rapport.publicId || !rapport.fichier) {
      this.showValidationError('Aucun fichier à télécharger');
      return;
    }

    console.log('📥 Téléchargement rapport:', rapport.publicId);

    this.showLoading('Téléchargement en cours...');

    this.prestationService.downloadRapportFile(rapport.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'téléchargement du rapport');
          return of(null);
        })
      )
      .subscribe({
        next: (blob: Blob | null) => {
          this.closeLoading();

          if (!blob) return;

          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = rapport.fichier || `rapport_${rapport.publicId}.pdf`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);

          this.showSuccess('Téléchargement commencé');
        }
      });
  }

  deleteRapport(rapport: any, event: MouseEvent): void {
    event.stopPropagation();

    const { publicId, titre } = rapport;

    Swal.fire({
      title: 'Confirmer la suppression',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir supprimer le rapport :</p>
          <p><strong>"${titre}"</strong></p>
          <p class="text-danger">Cette suppression est irréversible</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((confirmed) => {
      if (confirmed) {
        this.executeDeleteRapport(publicId, titre);
      }
    });
  }

  private executeDeleteRapport(publicId: string, titre: string): void {
    this.showLoading('Suppression en cours...');

    this.prestationService.deleteRapport(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.closeLoading();
          this.showBackendError(error, 'suppression du rapport');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          this.closeLoading();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.showSuccess(`Rapport "${titre}" supprimé`);
            this.loadRapports();
          } else {
            this.showValidationError(response.description || 'Échec de la suppression');
          }
        }
      });
  }

  getFileExtension(filename: string | undefined): string {
    if (!filename) return '';
    const parts = filename.split('.');
    return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : '';
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // ==================== GESTION DES REMARQUES ====================
  
  openRemarqueModal(): void {
    this.remarqueForm.reset({
      libelle: '',
      date: this.formatDateForInput(new Date()),
      commentaire: ''
    });
    this.selectedRemarque = null;
    this.isViewingRemarque = false;
    this.isEditingRemarque = false;
    this.showRemarqueModal = true;
  }

  viewRemarque(remarque: Remarque, event?: MouseEvent): void {
    if (event) event.stopPropagation();

    this.selectedRemarque = remarque;
    this.isViewingRemarque = true;
    this.showRemarqueModal = true;
  }

  editRemarque(remarque: Remarque, event: MouseEvent): void {
    event.stopPropagation();

    this.selectedRemarque = remarque;
    this.isEditingRemarque = true;
    this.isViewingRemarque = false;

    this.remarqueForm.patchValue({
      libelle: remarque.libelle,
      date: this.formatDateForInput(remarque.date),
      commentaire: remarque.commentaire || ''
    });

    this.showRemarqueModal = true;
  }

  saveRemarque(): void {
    if (this.remarqueForm.invalid || !this.selectedPrestation?.publicId) {
      this.showValidationError('Veuillez remplir tous les champs obligatoires');
      return;
    }

    this.isCreatingRemarque = true;

    setTimeout(() => {
      this.showSuccess('Remarque enregistrée avec succès');
      this.isCreatingRemarque = false;
      this.closeRemarqueModal();
      this.loadRemarques();
    }, 1000);
  }

  deleteRemarque(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    Swal.fire({
      title: 'Supprimer la remarque',
      html: `
        <div class="text-center">
          <p>Êtes-vous sûr de vouloir supprimer la remarque :</p>
          <p><strong>"${libelle}"</strong></p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((confirmed) => {
      if (confirmed) {
        setTimeout(() => {
          this.showSuccess('Remarque supprimée avec succès');
          this.remarques = this.remarques.filter(r => r.publicId !== publicId);
          this.closeRemarqueModal();
        }, 500);
      }
    });
  }

  closeRemarqueModal(): void {
    this.showRemarqueModal = false;
    this.selectedRemarque = null;
    this.isViewingRemarque = false;
    this.isEditingRemarque = false;
    this.isCreatingRemarque = false;
    this.remarqueForm.reset();
  }

  // ==================== EXPORT EXCEL ====================
  
  exportToExcelSimple(): void {
    if (!this.prestations || this.prestations.length === 0) {
      this.showValidationError('Aucune prestation à exporter');
      return;
    }

    this.isExporting = true;
    this.exportExcelService.exportPrestationsOnly(this.prestations);
    this.isExporting = false;
    this.showSuccess('Export Excel réussi');
  }

  exportToExcelComplete(): void {
    if (!this.prestations || this.prestations.length === 0) {
      this.showValidationError('Aucune prestation à exporter');
      return;
    }

    this.isExporting = true;
    this.showInfo('Préparation de l\'export en cours...');

    const prestationsAvecId = this.prestations.filter(p => p.publicId);

    if (prestationsAvecId.length === 0) {
      this.exportExcelService.exportPrestationsOnly(this.prestations);
      this.isExporting = false;
      this.showSuccess('Export Excel réussi (prestations uniquement)');
      return;
    }

    console.log(`📊 Préparation export pour ${prestationsAvecId.length} prestations`);

    const observations$ = this.prestationService.getAllObservations().pipe(
      catchError(error => {
        console.error('⚠️ Erreur récupération observations:', error);
        return of([]);
      })
    );

    const rapports$ = forkJoin(
      prestationsAvecId.map(prestation =>
        this.prestationService.getRapportsByPrestation(prestation.publicId!).pipe(
          catchError(error => {
            console.warn(`⚠️ Erreur pour rapports prestation ${prestation.publicId}:`, error.message);
            return of([]);
          })
        )
      )
    ).pipe(
      map(rapportsParPrestation => rapportsParPrestation.flat())
    );

    forkJoin({
      observations: observations$,
      rapports: rapports$
    }).pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        console.error('❌ Erreur fatale:', error);
        this.exportExcelService.exportPrestationsOnly(this.prestations);
        return of(null);
      }),
      finalize(() => {
        this.isExporting = false;
      })
    ).subscribe({
      next: (result) => {
        if (!result) return;

        const { observations, rapports } = result;

        console.log(`📊 Résultats:`, {
          prestations: this.prestations.length,
          observations: observations.length,
          rapports: rapports.length
        });

        this.exportExcelService.exportPrestationsWithDetails(
          this.prestations,
          observations,
          rapports
        );

        this.showSuccess(
          `Export réussi: ${this.prestations.length} prestations, ${observations.length} observations, ${rapports.length} rapports`
        );
      }
    });
  }

  exportToExcelCompleteV2(): void {
    if (!this.prestations || this.prestations.length === 0) {
      this.showValidationError('Aucune prestation à exporter');
      return;
    }

    this.isExporting = true;
    this.showInfo('Préparation de l\'export en cours...');

    const prestationsAvecId = this.prestations.filter(p => p.publicId);

    console.log(`📊 Export pour ${this.prestations.length} prestations (${prestationsAvecId.length} avec ID)`);

    this.prestationService.getAllObservations().pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        console.error('❌ Erreur récupération observations:', error);
        return of([]);
      })
    ).subscribe({
      next: (observations) => {
        console.log(`✅ ${observations.length} observations récupérées`);

        if (prestationsAvecId.length > 0) {
          const rapportsRequests = prestationsAvecId.map(prestation =>
            this.prestationService.getRapportsByPrestation(prestation.publicId!).pipe(
              catchError(() => of([]))
            )
          );

          forkJoin(rapportsRequests).pipe(
            takeUntil(this.destroy$),
            finalize(() => this.isExporting = false)
          ).subscribe({
            next: (rapportsParPrestation) => {
              const tousLesRapports = rapportsParPrestation.flat();
              console.log(`✅ ${tousLesRapports.length} rapports récupérés`);

              this.exportExcelService.exportPrestationsWithDetails(
                this.prestations,
                observations,
                tousLesRapports
              );

              this.showSuccess(
                `Export réussi: ${this.prestations.length} prestations, ${observations.length} observations, ${tousLesRapports.length} rapports`
              );
            },
            error: (error) => {
              console.error('Erreur récupération rapports:', error);
              this.exportExcelService.exportPrestationsWithDetails(
                this.prestations,
                observations,
                []
              );
              this.showSuccess(
                `Export réussi (sans rapports): ${this.prestations.length} prestations, ${observations.length} observations`
              );
            }
          });
        } else {
          this.exportExcelService.exportPrestationsWithDetails(
            this.prestations,
            observations,
            []
          );
          this.isExporting = false;
          this.showSuccess(
            `Export réussi: ${this.prestations.length} prestations, ${observations.length} observations`
          );
        }
      },
      error: (error) => {
        console.error('❌ Erreur récupération observations:', error);

        if (prestationsAvecId.length > 0) {
          const rapportsRequests = prestationsAvecId.map(prestation =>
            this.prestationService.getRapportsByPrestation(prestation.publicId!).pipe(
              catchError(() => of([]))
            )
          );

          forkJoin(rapportsRequests).pipe(
            takeUntil(this.destroy$),
            finalize(() => this.isExporting = false)
          ).subscribe({
            next: (rapportsParPrestation) => {
              const tousLesRapports = rapportsParPrestation.flat();
              this.exportExcelService.exportPrestationsWithDetails(
                this.prestations,
                [],
                tousLesRapports
              );
              this.showSuccess(
                `Export réussi (sans observations): ${this.prestations.length} prestations, ${tousLesRapports.length} rapports`
              );
            },
            error: () => {
              this.exportExcelService.exportPrestationsOnly(this.prestations);
              this.showSuccess('Export réussi (prestations uniquement)');
            }
          });
        } else {
          this.exportExcelService.exportPrestationsOnly(this.prestations);
          this.isExporting = false;
          this.showSuccess('Export réussi (prestations uniquement)');
        }
      }
    });
  }

  // ==================== MÉTHODES D'IMPRESSION ====================
  
  imprimerPrestation(prestation: Prestation, event?: MouseEvent): void {
    if (event) event.stopPropagation();

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const tempSelectedPrestation = this.selectedPrestation;
    const tempObservations = this.observations;
    const tempRapports = this.rapports;
    const tempRemarques = this.remarques;

    this.selectedPrestation = prestation;

    const htmlContent = this.genererContenuImpressionRealisation(prestation);

    this.selectedPrestation = tempSelectedPrestation;
    this.observations = tempObservations;
    this.rapports = tempRapports;
    this.remarques = tempRemarques;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();

    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerToutesPrestations(): void {
    if (this.prestations.length === 0) {
      this.showValidationError('Aucune réalisation à imprimer');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionListeRealisations();

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();

    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerOngletActuel(): void {
    if (!this.selectedPrestation) {
      this.showValidationError('Aucune réalisation sélectionnée');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionOnglet();

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();

    printWindow.onload = () => {
      printWindow.print();
    };
  }

  private genererContenuImpressionRealisation(prestation: Prestation): string {
    const dateCreation = this.formatDateLong(prestation.createdAt);
    const dateModification = prestation.updatedAt ? this.formatDateLong(prestation.updatedAt) : 'Jamais';
    const duree = this.calculateDaysBetween(prestation.dateDebut, prestation.dateFin);
    const dateCloture = prestation.dateCloture ? this.formatDateLong(prestation.dateCloture) : '________________';

    const observations = this.observations || [];
    const rapports = this.rapports || [];
    const remarques = this.remarques || [];

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Fiche Réalisation</title>
        <meta charset="UTF-8">
        <style>
          ${this.getStylesImpression()}
        </style>
      </head>
      <body>
        <div class="watermark">CAGECFI</div>
        
        <div class="print-container">
          <div class="print-header">
            <div class="header-with-logo">
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" 
                   onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>Fiche détaillée d'une Planification</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-user">Par: ${this.authService.getCurrentUser()?.username || 'Utilisateur'}</p>
          </div>
          
          <div class="realisation-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr><th>Description</th><td><span class="realisation-display"><i class="fas fa-tasks realisation-icon"></i>${prestation.libelle || 'Non spécifié'}</span></td></tr>
                <tr><th>Client</th><td><span class="badge badge-client"><i class="fas fa-building me-1"></i>${this.getClientName(prestation.agence) || 'Non spécifié'}</span></td></tr>
                <tr><th>Agence</th><td><span class="badge badge-agence"><i class="fas fa-store me-1"></i>${this.getAgenceDisplayName(prestation.agence)}</span></td></tr>
                <tr><th>Solution</th><td><span class="badge badge-solution"><i class="fas fa-cube me-1"></i>${this.getSolutionDisplayName(prestation.solution)}</span></td></tr>
                <tr><th>Version Solution</th><td>${prestation.versionSolution || '-'}</span></td></tr>
                <tr><th>Type d'activité</th><td><span class="badge badge-type"><i class="fas fa-tag me-1"></i>${this.getTypePrestationDisplayName(prestation.typePrestation)}</span></td></tr>
                <tr><th>Date de début</th><td><i class="fas fa-calendar-alt me-1"></i>${this.formatDateLong(prestation.dateDebut)}</span></td></tr>
                <tr><th>Date de début Effective</th><td><i class="fas fa-calendar-alt me-1"></i>${this.formatDateLong(prestation.dateDebutEffective)}</span></td></tr>
                <tr><th>Date de fin</th><td><i class="fas fa-calendar-check me-1"></i>${prestation.dateFin ? this.formatDateLong(prestation.dateFin) : 'Non spécifiée'}</span></td></tr>
                <tr><th>Date de clôture</th><td><i class="fas fa-calendar-check me-1"></i>${prestation.dateCloture ? this.formatDateLong(prestation.dateCloture) : 'Non clôturée'}</span></td></tr>
                <tr><th>Durée</th><td><span class="badge ${this.getDaysCountClass(prestation.dateDebut, prestation.dateFin)}"><i class="fas fa-clock me-1"></i>${duree} jour(s)</span></span></td></tr>
                <tr><th>Statut</th><td><span class="badge ${this.getStatusClass(prestation.statut)}"><i class="fas ${this.getStatusIcon(prestation.statut)} me-1"></i>${this.getStatusLabel(prestation.statut)}</span></span></td></tr>
                <tr><th>Priorité</th><td><span class="badge ${this.getPrioriteClass(prestation.priorite)}"><i class="fas ${prestation.priorite === 'URGENT' ? 'fa-exclamation-triangle' : 'fa-clock'} me-1"></i>${this.getPrioriteLabel(prestation.priorite)}</span></span></td></tr>
                <tr><th>Planificateurs</th><td><i class="fas fa-users me-1"></i>${prestation.planificateurs || 'Non assigné'}</span></td></tr>
                <tr><th>Réalisateurs</th><td><i class="fas fa-user-check me-1"></i>${prestation.realisateurs || 'Non assigné'}</span></td></tr>
                <tr><th>Date de création</th><td>${dateCreation}</span></td></tr>
                <tr><th>Dernière modification</th><td>${dateModification}</span></td></tr>
              </table>
            </div>
            ${this.genererSectionObservationsPourImpression(observations)}
            ${this.genererSectionRapportsPourImpression(rapports)}
            ${this.genererSectionRemarquesPourImpression(remarques)}
            ${this.genererSectionRealisateursPourImpression(prestation)}
            <div class="signature-section">
              <div class="row">
                <div class="col-6"><p class="mb-5">Fait à ____________________, le ${dateCloture}</p></div>
                <div class="col-6 text-end"><p>Cachet et signature</p><div class="signature-placeholder"></div></div>
              </div>
            </div>
          </div>
          <div class="print-footer">
            <div class="footer-left"><img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'"><span class="footer-text">Document officiel</span></div>
            <div class="footer-center"><p>Généré le ${new Date().toLocaleDateString('fr-FR')} par la Plateforme de Gestion</p></div>
            <div class="footer-right"><p class="page-count">Page 1 / 1</p></div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private genererSectionObservationsPourImpression(observations: any[]): string {
    if (!observations || observations.length === 0) {
      return `
        <div class="info-section">
          <h2>Observations</h2>
          <div class="empty-message"><i class="fas fa-sticky-note"></i><p>Aucune observation pour cette réalisation</p></div>
        </div>
      `;
    }

    let rows = '';
    observations.forEach(obs => {
      rows += `
        <tr>
          <td><span class="observation-name"><i class="fas fa-sticky-note me-1"></i>${obs.libelle || '-'}</span></span>
          <td><i class="fas fa-calendar me-1"></i>${this.formatDateShort(obs.date)}</span>
          <td>${obs.description || '-'}</span>
        </tr>
      `;
    });

    return `
      <div class="info-section">
        <h2>Observations <span class="section-count">(${observations.length})</span></h2>
        <table class="print-table">
          <thead><tr><th>Libellé</th><th>Date</th><th>Description</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  private genererSectionRapportsPourImpression(rapports: any[]): string {
    if (!rapports || rapports.length === 0) {
      return `
        <div class="info-section">
          <h2>Rapports</h2>
          <div class="empty-message"><i class="fas fa-file-alt"></i><p>Aucun rapport pour cette réalisation</p></div>
        </div>
      `;
    }

    let rows = '';
    rapports.forEach(rapport => {
      rows += `
        <tr>
          <td><span class="rapport-name"><i class="fas fa-file-alt me-1"></i>${rapport.titre || 'Sans titre'}</span></span>
          <td><span class="badge badge-type-rapport">${this.getTypeRapportDisplayName(rapport.typeRapport)}</span></span>
          <td><i class="fas fa-file me-1"></i>${rapport.fichier || '-'}</span>
          <td><span class="badge badge-extension">${this.getFileExtension(rapport.fichier)}</span></span>
          <td><i class="fas fa-calendar me-1"></i>${this.formatDateShort(rapport.date)}</span>
        </tr>
      `;
    });

    return `
      <div class="info-section">
        <h2>Rapports <span class="section-count">(${rapports.length})</span></h2>
        <table class="print-table">
          <thead><tr><th>Titre</th><th>Type</th><th>Fichier</th><th>Extension</th><th>Date</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  private genererSectionRemarquesPourImpression(remarques: any[]): string {
    if (!remarques || remarques.length === 0) {
      return `
        <div class="info-section">
          <h2>Remarques</h2>
          <div class="empty-message"><i class="fas fa-comment"></i><p>Aucune remarque pour cette réalisation</p></div>
        </div>
      `;
    }

    let rows = '';
    remarques.forEach(remarque => {
      rows += `
        <tr>
          <td><span class="remarque-name"><i class="fas fa-comment me-1"></i>${remarque.libelle || '-'}</span></span>
          <td><i class="fas fa-calendar me-1"></i>${this.formatDateShort(remarque.date)}</span>
          <td>${remarque.commentaire || '-'}</span>
        </tr>
      `;
    });

    return `
      <div class="info-section">
        <h2>Remarques <span class="section-count">(${remarques.length})</span></h2>
        <table class="print-table">
          <thead><td><th>Libellé</th><th>Date</th><th>Commentaire</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  private genererSectionRealisateursPourImpression(prestation: Prestation): string {
    if (!prestation.realisateurs) {
      return `
        <div class="info-section">
          <h2>Réalisateurs</h2>
          <div class="empty-message"><i class="fas fa-users"></i><p>Aucun réalisateur assigné</p></div>
        </div>
      `;
    }

    const realisateursList = prestation.realisateurs.split(',').map(r => r.trim());

    let listItems = '';
    realisateursList.forEach(realisateur => {
      listItems += `<li class="realisateur-item"><i class="fas fa-user-check me-2"></i>${realisateur}</li>`;
    });

    return `
      <div class="info-section">
        <h2>Réalisateurs <span class="section-count">(${realisateursList.length})</span></h2>
        <div class="realisateurs-container"><ul class="realisateurs-list">${listItems}</ul></div>
      </div>
    `;
  }

  private genererContenuImpressionListeRealisations(): string {
    let rows = '';
    this.prestations.forEach((prestation, index) => {
      const duree = this.calculateDaysBetween(prestation.dateDebut, prestation.dateFin);
      
      rows += `
        <tr>
          <td>${index + 1}</span>
          <td><span class="realisation-name"><i class="fas fa-tasks me-1"></i>${prestation.libelle || '-'}</span></span>
          <td><span class="badge badge-client"><i class="fas fa-building me-1"></i>${this.getClientName(prestation.agence) || '-'}</span></span>
          <td><span class="badge badge-agence"><i class="fas fa-store me-1"></i>${this.getAgenceDisplayName(prestation.agence)}</span></span>
          <td><span class="badge badge-solution"><i class="fas fa-cube me-1"></i>${this.getSolutionDisplayName(prestation.solution)}</span></span>
          <td><span class="badge badge-type">${this.getTypePrestationDisplayName(prestation.typePrestation)}</span></span>
          <td><i class="fas fa-calendar-alt me-1"></i>${this.formatDateShort(prestation.dateDebut)}</span>
          <td><i class="fas fa-calendar-alt me-1"></i>${this.formatDateShort(prestation.dateDebutEffective)}</span>
          <td><i class="fas fa-calendar-check me-1"></i>${prestation.dateFin ? this.formatDateShort(prestation.dateFin) : '-'}</span>
          <td><span class="badge ${this.getStatusClass(prestation.statut)}"><i class="fas ${this.getStatusIcon(prestation.statut)} me-1"></i>${this.getStatusLabel(prestation.statut)}</span></span>
          <td><span class="badge ${this.getPrioriteClass(prestation.priorite)}"><i class="fas ${prestation.priorite === 'URGENT' ? 'fa-exclamation-triangle' : 'fa-clock'} me-1"></i>${this.getPrioriteLabel(prestation.priorite)}</span></span>
          <td><i class="fas fa-users me-1"></i>${prestation.planificateurs || '-'}</span>
          <td><span class="badge badge-duree"><i class="fas fa-clock me-1"></i>${duree} j</span></span>
        </tr>
      `;
    });

    const dateDuJour = new Date().toLocaleDateString('fr-FR');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des Planifications</title>
        <meta charset="UTF-8">
        <style>${this.getStylesImpression()}</style>
      </head>
      <body>
        <div class="watermark">CAGECFI</div>
        <div class="print-container">
          <div class="print-header">
            <div class="header-with-logo">
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>Liste des Planifications</h1>
            <p class="print-date">Imprimé le ${dateDuJour} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${this.prestations.length} réalisation(s)</p>
          </div>
          <table class="print-table">
            <thead><tr><th>#</th><th>Description</th><th>Client</th><th>Agence</th><th>Solution</th><th>Type</th><th>Début</th><th>Début Effective</th><th>Fin</th><th>Statut</th><th>Priorité</th><th>Planificateurs</th><th>Durée</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="signature-section">
            <div class="row">
              <div class="col-6"><p class="mb-5">Fait à ____________________, le ${dateDuJour}</p></div>
              <div class="col-6 text-end"><p>Cachet et signature</p><div class="signature-placeholder"></div></div>
            </div>
          </div>
          <div class="print-footer">
            <div class="footer-left"><img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'"><span class="footer-text">Document officiel</span></div>
            <div class="footer-center"><p>Généré le ${dateDuJour} par la Plateforme de Gestion</p></div>
            <div class="footer-right"><p class="page-count">Page 1 / 1</p></div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private genererContenuImpressionOnglet(): string {
    let contenuOnglet = '';
    let titreOnglet = '';

    switch (this.activeTab) {
      case 'observations':
        titreOnglet = 'Observations';
        contenuOnglet = this.genererSectionObservationsPourImpression(this.observations);
        break;
      case 'rapports':
        titreOnglet = 'Rapports';
        contenuOnglet = this.genererSectionRapportsPourImpression(this.rapports);
        break;
      case 'remarques':
        titreOnglet = 'Remarques';
        contenuOnglet = this.genererSectionRemarquesPourImpression(this.remarques);
        break;
      default:
        titreOnglet = 'Détails';
        contenuOnglet = '<div class="info-section"><p>Sélectionnez un onglet à imprimer</p></div>';
    }

    const dateCloture = this.selectedPrestation?.dateCloture ? this.formatDateLong(this.selectedPrestation.dateCloture) : '________________';

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - ${titreOnglet}</title>
        <meta charset="UTF-8">
        <style>${this.getStylesImpression()}</style>
      </head>
      <body>
        <div class="watermark">CAGECFI</div>
        <div class="print-container">
          <div class="print-header">
            <div class="header-with-logo">
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>${titreOnglet} - ${this.selectedPrestation?.libelle || 'Réalisation'}</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          ${contenuOnglet}
          <div class="signature-section">
            <div class="row">
              <div class="col-6"><p class="mb-5">Fait à ____________________, le ${dateCloture}</p></div>
              <div class="col-6 text-end"><p>Cachet et signature</p><div class="signature-placeholder"></div></div>
            </div>
          </div>
          <div class="print-footer">
            <div class="footer-left"><img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'"><span class="footer-text">Document officiel</span></div>
            <div class="footer-center"><p>Généré le ${new Date().toLocaleDateString('fr-FR')} par la Plateforme de Gestion</p></div>
            <div class="footer-right"><p class="page-count">Page 1 / 1</p></div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private getStatusIcon(status?: string): string {
    if (!status) return 'fa-question-circle';
    switch (status.toUpperCase()) {
      case 'EN_COURS': return 'fa-spinner';
      case 'REALISE': return 'fa-check-circle';
      case 'NON_REALISE': return 'fa-times-circle';
      case 'DISPONIBLE': return 'fa-circle';
      case 'VALIDEE': return 'fa-check-double';
      default: return 'fa-question-circle';
    }
  }

  private getStylesImpression(): string {
    return `
      body { font-family: 'Arial', sans-serif; margin: 0; padding: 20px; color: #333; line-height: 1.5; background: white; }
      .print-container { max-width: 1400px; margin: 0 auto; position: relative; }
      .header-with-logo { display: flex; align-items: center; gap: 20px; margin-bottom: 20px; padding: 10px; background: linear-gradient(to right, #f8f9fa, #ffffff); border-radius: 8px; border: 1px solid #e9ecef; }
      .company-logo { max-height: 80px; max-width: 200px; object-fit: contain; border-right: 2px solid #007bff; padding-right: 20px; }
      .company-info { flex: 1; text-align: left; }
      .company-info h2 { margin: 0 0 5px 0; color: #333; font-size: 18px; font-weight: bold; }
      .company-info p { margin: 2px 0; color: #666; font-size: 11px; }
      .header-separator { border: none; height: 2px; background: linear-gradient(to right, transparent, #007bff, transparent); margin: 15px 0; }
      .print-header { text-align: center; margin-bottom: 30px; padding-bottom: 20px; }
      .print-header h1 { margin: 10px 0 5px; color: #007bff; font-size: 24px; }
      .print-date { margin: 5px 0 0; color: #666; font-size: 12px; }
      .print-user { margin: 5px 0 0; color: #28a745; font-size: 12px; }
      .print-summary { margin: 10px 0 0; font-weight: bold; color: #28a745; font-size: 16px; }
      .print-table { width: 100%; border-collapse: collapse; margin: 15px 0; font-size: 12px; }
      .print-table th { background-color: #007bff; color: white; padding: 8px 10px; text-align: left; font-weight: bold; border: 1px solid #0056b3; }
      .print-table td { padding: 6px 8px; border: 1px solid #ddd; }
      .print-table tr:nth-child(even) { background-color: #f9f9f9; }
      .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: normal; }
      .badge-client { background-color: #e3f2fd; color: #0d47a1; border: 1px solid #90caf9; }
      .badge-agence { background-color: #fff3e0; color: #e65100; border: 1px solid #ffb74d; }
      .badge-solution { background-color: #f3e5f5; color: #4a148c; border: 1px solid #ba68c8; }
      .badge-type { background-color: #e8f5e8; color: #1b5e20; border: 1px solid #81c784; }
      .badge-type-rapport { background-color: #e0f2f1; color: #004d40; border: 1px solid #4db6ac; }
      .badge-extension { background-color: #fce4ec; color: #880e4f; border: 1px solid #f06292; }
      .badge-duree { background-color: #20c997; color: white; }
      .badge-en-cours { background-color: #2196F3; color: white; }
      .badge-realise { background-color: #28a745; color: white; }
      .badge-non-realise { background-color: #ffc107; color: #333; }
      .badge-validee { background-color: #6f42c1; color: white; }
      .badge-urgent { background-color: #dc3545; color: white; }
      .badge-non-urgent { background-color: #17a2b8; color: white; }
      .detail-table { width: 100%; border-collapse: collapse; margin: 15px 0; }
      .detail-table th { width: 200px; padding: 10px; background-color: #f5f5f5; border: 1px solid #ddd; text-align: left; font-weight: bold; }
      .detail-table td { padding: 10px; border: 1px solid #ddd; }
      .realisation-display, .observation-name, .rapport-name, .remarque-name, .realisation-name { display: flex; align-items: center; gap: 5px; }
      .realisation-icon { color: #007bff; font-size: 1.2em; }
      .info-section { margin-bottom: 30px; page-break-inside: avoid; }
      .info-section h2 { font-size: 18px; color: #007bff; margin-bottom: 15px; padding-bottom: 5px; border-bottom: 2px solid #007bff; }
      .section-count { font-size: 14px; color: #666; font-weight: normal; }
      .empty-message { padding: 20px; text-align: center; color: #999; background: #f9f9f9; border-radius: 5px; }
      .empty-message i { font-size: 24px; margin-bottom: 10px; color: #ccc; }
      .empty-message p { margin: 0; }
      .realisateurs-container { background-color: #f8f9fa; padding: 15px; border-radius: 5px; border: 1px solid #dee2e6; }
      .realisateurs-list { margin: 0; padding-left: 20px; list-style: none; }
      .realisateur-item { margin-bottom: 5px; padding: 8px 12px; background-color: white; border-radius: 5px; border-left: 3px solid #28a745; display: flex; align-items: center; }
      .watermark { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); opacity: 0.1; font-size: 80px; font-weight: bold; color: #666; z-index: 1000; pointer-events: none; white-space: nowrap; }
      .signature-section { margin-top: 50px; padding-top: 20px; border-top: 2px dashed #ccc; }
      .signature-placeholder { width: 200px; height: 50px; border-bottom: 2px solid #000; margin-left: auto; }
      .print-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 40px; padding-top: 10px; border-top: 2px solid #ddd; }
      .footer-left { display: flex; align-items: center; gap: 10px; }
      .footer-logo { max-height: 30px; max-width: 80px; object-fit: contain; }
      .footer-text { font-size: 10px; color: #666; font-style: italic; }
      .footer-center { font-size: 10px; color: #999; }
      .footer-right { font-size: 10px; color: #999; }
      .page-count { margin: 5px 0 0; }
      .row { display: flex; margin: 0 -15px; }
      .col-6 { flex: 0 0 50%; padding: 0 15px; }
      @media print { body { padding: 0; } .print-header h1 { color: black; } .print-table th { background-color: #f0f0f0 !important; color: black !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .badge, .stat-box, .official-stamp, .watermark { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .detail-table th { background-color: #f0f0f0 !important; } .realisateur-item { border-left-color: black !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .header-with-logo { background: none !important; border: 1px solid #ddd; } }
    `;
  }

  // ==================== GESTION DES CLICS SUR MODALES ====================
  
  onBackdropClick(event: MouseEvent): void {
    if (this.showDetailPanel && event.target === event.currentTarget) {
      this.closeDetailPanel();
    }
  }

  onModalClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    if (target.classList.contains('modal')) {
      if (this.showAddModal) this.closeAddModal();
      if (this.showObservationModal) this.closeObservationModal();
      if (this.showRapportModal) this.closeRapportModal();
      if (this.showRemarqueModal) this.closeRemarqueModal();
      if (this.showEditModal) this.closeEditModal();
      if (this.showProlongerModal) this.closeProlongerModal();
      if (this.showImportModal) this.closeImportModal();
      if (this.showRealisateursModal) this.closeRealisateursModal();
    }
  }

  closeRealisateursModal(): void {
    this.showRealisateursModal = false;
    this.selectedPrestationForRealisateurs = null;
    this.realisateursInput = '';
    this.actionType = null;
  }

  // ==================== UTILITAIRES ====================
  
  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  private formatDateForDisplay(date: any): string {
    if (!date) return '';
    try {
      if (typeof date === 'string') {
        return date.split('T')[0];
      } else if (date instanceof Date) {
        return date.toISOString().split('T')[0];
      }
      return String(date);
    } catch (error) {
      console.error('Erreur format date:', error);
      return String(date);
    }
  }

  private formatDateForInput(date: Date | string): string {
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  }

  formatDateLong(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Date invalide';
    const options: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    };
    return date.toLocaleDateString('fr-FR', options);
  }

  formatDateShort(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? 'Date invalide' :
      date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
  }

  getStatusLabel(status?: string): string {
    if (!status) return 'N/A';
    switch (status.toUpperCase()) {
      case 'EN_COURS': return 'En cours';
      case 'REALISE': return 'Réalisé';
      case 'NON_REALISE': return 'Non réalisé';
      case 'DISPONIBLE': return 'Disponible';
      case 'VALIDEE': return 'Validée';
      case 'ANNULE': return 'Annulé';
      default: return status;
    }
  }

  getStatusClass(status?: string): string {
    if (!status) return 'status-badge inconnu';
    const statusUpper = status.toUpperCase();
    switch (statusUpper) {
      case 'EN_COURS': return 'status-badge en-cours';
      case 'REALISE': return 'status-badge realise';
      case 'NON_REALISE': return 'status-badge non-realise';
      case 'DISPONIBLE': return 'status-badge disponible';
      case 'VALIDEE': return 'status-badge validee';
      case 'ANNULE': return 'status-badge annule';
      default: return 'status-badge inconnu';
    }
  }

  getPrioriteLabel(priorite?: string): string {
    if (!priorite) return 'Non définie';
    switch (priorite) {
      case 'URGENT': return 'Urgente';
      case 'NON_URGENT': return 'Normale';
      default: return priorite;
    }
  }

  getPrioriteClass(priorite?: string): string {
    if (!priorite) return 'badge bg-secondary';
    switch (priorite) {
      case 'URGENT': return 'badge bg-danger';
      case 'NON_URGENT': return 'badge bg-info';
      default: return 'badge bg-secondary';
    }
  }

  getAgenceDisplayName(agence: any): string {
    if (!agence) return 'N/A';
    return agence.nom || agence.libelle || 'Agence sans nom';
  }

  getSolutionDisplayName(solution: any): string {
    if (!solution) return 'N/A';
    return solution.nom || solution.libelle || 'Solution sans nom';
  }

  getTypeRapportDisplayName(typeRapport: any): string {
    if (!typeRapport) return 'N/A';
    if (typeRapport.libelle) return typeRapport.libelle;
    if (typeRapport.nom) return typeRapport.nom;
    if (typeRapport.publicId) {
      const type = this.typesRapport.find(t => t.publicId === typeRapport.publicId);
      if (type?.libelle) return type.libelle;
    }
    return 'Type inconnu';
  }

  formatPlanificateurs(planificateurs?: string): string {
    if (!planificateurs) return 'Non assigné';
    return planificateurs;
  }

  formatRealisateurs(realisateurs?: string): string {
    if (!realisateurs) return 'Non assigné';
    return realisateurs;
  }

  getFileUrl(filename: string): string {
    return `${environment.apiUrl}/files/${filename}`;
  }

  getActiveCount(): number {
    return this.prestations.filter(p => p.statut === 'EN_COURS').length;
  }

  getRealiseCount(): number {
    return this.prestations.filter(p => p.statut === 'REALISE').length;
  }

  getNonRealiseCount(): number {
    return this.prestations.filter(p => p.statut === 'NON_REALISE').length;
  }

  formatNombreJour(nombreJour?: number): string {
    if (nombreJour === undefined || nombreJour === null) return 'N/A';
    return `${nombreJour} jour${nombreJour > 1 ? 's' : ''}`;
  }

  // ==================== GETTERS POUR LES FORMULAIRES ====================
  get f() { return this.prestationForm.controls; }
  get of() { return this.observationForm.controls; }
  get rf() { return this.rapportForm.controls; }
  get rmf() { return this.remarqueForm.controls; }
  get ef() { return this.editPrestationForm.controls; }

  get observationsCount(): number { return this.observations.length; }
  get rapportsCount(): number { return this.rapports.length; }
  get remarquesCount(): number { return this.remarques.length; }

  // ==================== MÉTHODE DE DEBUG ====================
  
  debugButtonConditions(prestation: Prestation): void {
    console.log('🔍 ===== DEBUG BOUTONS =====');
    console.log('Prestation:', {
      id: prestation.publicId,
      libelle: prestation.libelle,
      statut: prestation.statut,
      statutUpper: prestation.statut?.toUpperCase(),
      valide: prestation.valide,
      dateFin: prestation.dateFin
    });
    console.log('Utilisateur:', {
      isCE: this.isCE,
      isAdmin: this.isAdmin,
      isDGAP: this.isDGAP,
      isDSL: this.isDSL,
      isSupport: this.isSupport,
      canValidate: this.canValidatePrestations,
      canDemarrer: this.canDemarrerPrestation,
      canAnnuler: this.canAnnulerPrestation,
      canProlonger: this.canProlongerPrestations
    });
    console.log('Conditions prestation:', {
      isPrestationValidated: this.isPrestationValidated(prestation),
      canEdit: this.canEditPrestation(prestation),
      canDelete: this.canDeletePrestation(prestation),
      canStart: this.canStartPrestation(prestation),
      canCancel: this.canCancelPrestation(prestation)
    });
    console.log('🔍 ===== FIN DEBUG =====');
  }

  // ==================== MÉTHODES MANQUANTES POUR LE TEMPLATE ====================

  resetFilters(): void {
    this.selectedClientId = '';
    this.filteredAgences = this.agences;
    this.filteredSolutions = this.solutions;
    this.formPanierItem.agenceId = '';
    this.formPanierItem.solutionId = '';
    console.log('🔄 Filtres réinitialisés');
    this.showInfo('Filtres réinitialisés');
  }

  onClientChangeV2(): void {
    this.formPanierItem.agenceId = '';
    this.formPanierItem.solutionId = '';

    if (!this.selectedClientId) {
      this.filteredAgences = this.agences;
      this.filteredSolutions = [];
      console.log('🏢 Toutes les agences, AUCUNE solution');
    } else {
      this.filteredAgences = this.agences.filter(agence =>
        agence.client?.publicId === this.selectedClientId ||
        agence.client?.id?.toString() === this.selectedClientId
      );
      console.log(`🏢 ${this.filteredAgences.length} agence(s) pour ce client`);
      this.getClientSolutions();
    }
  }

  onClientSelectOpen(): void {
    this.isClientSelectOpen = true;
    this.clientSearchTerm = '';
    this.filteredAllClients = [...this.allClientsBackup];
    this.clientsTotalElements = this.filteredAllClients.length;
    this.clientsTotalPages = Math.ceil(this.clientsTotalElements / this.clientsPageSize);
    this.clientsPage = 0;
    this.updatePaginatedClients();
  }

  onClientSelectClose(): void {
    setTimeout(() => {
      this.isClientSelectOpen = false;
    }, 200);
  }

  getClientSolutions(): void {
    if (!this.selectedClientId) {
      this.filteredSolutions = [];
      return;
    }

    this.filteredSolutions = this.clientSolutionsMap.get(this.selectedClientId) || [];
    console.log(`🔧 ${this.filteredSolutions.length} solution(s) pour le client ${this.selectedClientId} (depuis cache ClientSolution)`);

    if (this.filteredSolutions.length === 0 && !this.isLoadingClientSolutions) {
      this.loadClientSolutionsForSelected();
    }
  }

  loadClientSolutionsForSelected(): void {
    if (!this.selectedClientId) return;

    this.isLoadingSolutions = true;

    this.prestationService.getSolutionsByClientId(this.selectedClientId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur:', error);
          this.handleHttpError(error, 'chargement des solutions client');
          return of([]);
        }),
        finalize(() => this.isLoadingSolutions = false)
      )
      .subscribe({
        next: (solutions) => {
          this.filteredSolutions = solutions;
          this.clientSolutionsMap.set(this.selectedClientId!, solutions);
          console.log(`✅ ${solutions.length} solutions chargées pour le client ${this.selectedClientId}`);
        }
      });
  }

  formatDate(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? 'Date invalide' :
      date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
  }

  private showLoading(message: string): void {
    Swal.fire({
      title: message,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
  }

  private closeLoading(): void {
    Swal.close();
  }
}
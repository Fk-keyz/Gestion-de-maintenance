import { FilterCriteria, RapportService } from './../../rapport.service';
import { Component, OnInit, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, switchMap, takeUntil } from 'rxjs/operators';
import { ApiResponse, Observation, Prestation, PrestationMultipleRequest, PrestationPanierItem, RapportAPI, RapportDisplay, RapportRequest } from '../../Model/prestation';
import { PaginatedApiResponse } from '../../rapport.service';
import { AuthService } from '../Auth/auth.service';
import { ExportExcelService } from '../../Service/export-excel-service.service';
import { ErrorHandlerService } from '../../Service/error-handler.service';
import { TypePrestation } from '../../Model/type';
import Swal from 'sweetalert2';
import { environment } from '../../../../environments/environment.prod';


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
  selector: 'app-rapport',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './rapport.component.html',
  styleUrls: ['./rapport.component.css']
})
export class RapportComponent implements OnInit, OnDestroy {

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


  // Propriétés pour les filtres avancés
  showAdvancedFilters: boolean = false;
  // Variables pour les rapports
  selectedRapport: RapportDisplay | null = null;
  rapportFile: File | null = null;
  isCreatingRapport = false;
  isLoadingRapports = false;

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


  // Propriétés pour le filtrage par client
  filteredPrestationsByClient: Prestation[] = [];
  selectedClientForFilter: string = '';

  // États d'interface
  isCreating = false;
  errorMessage = '';
  successMessage = '';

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

  // Chargement des données
  isLoadingAgences = false;
  isLoadingSolutions = false;
  isLoadingTypes = false;


  // Filtres avancés (à ajouter aux propriétés existantes)
  advancedFilters: FilterCriteria = {
    libelle: '',
    nom: '',
    prenom: '',
    statut: '',
    dateDebutMin: '',
    dateDebutMax: '',
    dateFinMin: '',
    dateFinMax: '',
    typePrestationNom: '',
    solutionNom: '',
    agenceNom: '',
    clientId: '',
    filialeNom: '',
    page: 0,
    size: 10
  };

  // Données pour les filtres
  filiales: any[] = [];
  agencesFiltrees: any[] = [];
  isLoadingFiliales: boolean = false;
  isLoadingAgencesFiltrees: boolean = false;

  // Statistiques pour les filtres
  filteredTotalElements: number = 0;
  hasActiveFilters: boolean = false;

  // Référence à l'input file
  @ViewChild('rapportFileInput') rapportFileInput?: ElementRef;

  // Formulaires
  prestationForm: FormGroup;
  observationForm: FormGroup;
  remarqueForm: FormGroup;

  // Gestion des abonnements
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  constructor(
    private fb: FormBuilder,
    private rapportService: RapportService,
    private authService: AuthService,
    private exportExcelService: ExportExcelService,
    private errorHandler: ErrorHandlerService
  ) {
    // Formulaire final de prestation
    // Dans le constructeur de PrestationComponent
    this.prestationForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(300)]],
      typePrestationId: ['', Validators.required],
      versionSolution: [''],
      priorite: ['NON_URGENT', Validators.required],  // Valeur par défaut = NON_URGENT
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

    // Formulaire édition prestation
    this.editPrestationForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(300)]],
      dateDebut: ['', Validators.required],
      dateFin: [''],
      statut: ['EN_COURS', Validators.required],
      solutionId: ['', Validators.required],
      typePrestationId: ['', Validators.required],
      agenceId: ['', Validators.required],
      versionSolution: [''],
      priorite: ['NON_URGENT', Validators.required],  // Changé ici aussi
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
    this.loadFiliales(); // NOUVEAU


    // S'abonner au panier
    this.rapportService.panier$
      .pipe(takeUntil(this.destroy$))
      .subscribe(panier => {
        this.panier = panier;
        console.log('🛒 Panier mis à jour:', panier);
      });

    // Configuration du debounce pour la recherche
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      this.performSearch(searchTerm);
    });

    // Surveillance de l'état de chargement
    this.rapportService.loadingState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => {
        this.isLoading = loading;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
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


  // NOUVELLE MÉTHODE: Charger les filiales
  loadFiliales(): void {
    this.isLoadingFiliales = true;

    this.rapportService.getFiliales()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement filiales:', error);
          return of([]);
        }),
        finalize(() => this.isLoadingFiliales = false)
      )
      .subscribe({
        next: (filiales) => {
          this.filiales = filiales;
          console.log(`✅ ${filiales.length} filiales chargées`);
        }
      });
  }

  // ==================== GESTION DES CLIENTS ET FILTRAGE ====================
  /**
  * Chargement des clients avec gestion d'erreur améliorée
  */
  loadClients(): void {
    this.isLoadingClients = true;

    this.rapportService.getAllClients()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement clients:', error);
          this.errorHandler.showBackendError(error, 'Erreur chargement clients');
          return of([]);
        }),
        finalize(() => this.isLoadingClients = false)
      )
      .subscribe({
        next: (clients: any[]) => {
          this.clients = clients;
          console.log(`✅ ${clients.length} clients chargés`);

          // Construire le cache des solutions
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
        }
      });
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

    this.rapportService.getSolutionsByClient(this.selectedClientId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur chargement solutions');
          return of([]);
        }),
        finalize(() => this.isLoadingSolutions = false)
      )
      .subscribe({
        next: (solutions) => {
          this.filteredSolutions = solutions;
          console.log(`✅ ${solutions.length} solution(s) chargée(s) pour le client ${this.selectedClientId}`);
        }
      });
  }

  loadAllClientSolutions(): void {
    console.log('🔗 Chargement des associations Client-Solution...');

    this.isLoadingClientSolutions = true;

    this.rapportService.getAllClientSolutions()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur chargement associations');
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

  // ==================== GESTION DU PANIER ====================
  loadTypesRapport(): void {
    this.isLoadingTypesRapport = true;

    this.rapportService.getAllTypeRapports()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur chargement types rapport');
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
      this.errorHandler.showValidationError([{
        field: 'Panier',
        message: 'Veuillez sélectionner une agence, une solution et une date de début'
      }]);
      return;
    }

    const agence = this.agences.find(a => a.publicId === this.formPanierItem.agenceId);
    const solution = this.solutions.find(s => s.publicId === this.formPanierItem.solutionId);

    if (!agence || !solution) {
      this.errorHandler.showValidationError([{
        field: 'Panier',
        message: 'Agence ou solution non trouvée'
      }]);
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

    this.rapportService.ajouterAuPanier(panierItem);
    this.errorHandler.showSuccess('Élément ajouté au panier', 'Succès');

    this.formPanierItem = {
      agenceId: '',
      solutionId: '',
      dateDebut: this.formatDateForInput(new Date()),
      dateFin: ''
    };
  }

  retirerDuPanier(index: number): void {
    this.rapportService.retirerDuPanier(index);
    this.errorHandler.showSuccess('Élément retiré du panier', 'Succès');
  }

  viderPanier(): void {
    this.rapportService.viderPanier();
    this.errorHandler.showSuccess('Panier vidé', 'Succès');
  }

  // ==================== ENREGISTREMENT DES PRESTATIONS ====================
  enregistrerPrestations(): void {
    if (this.panier.length === 0) {
      this.errorHandler.showValidationError([{
        field: 'Panier',
        message: 'Le panier est vide. Veuillez ajouter des éléments au panier.'
      }]);
      return;
    }

    if (this.prestationForm.invalid) {
      const errors = this.getFormValidationErrors(this.prestationForm);
      this.errorHandler.showValidationError(errors);
      return;
    }

    const formValue = this.prestationForm.value;

    console.log('📋 Données du formulaire:', formValue);
    console.log('📋 Panier:', this.panier);

    if (!formValue.libelle || formValue.libelle.trim() === '') {
      this.errorHandler.showValidationError([{
        field: 'Libellé',
        message: 'Le libellé ne peut pas être vide'
      }]);
      return;
    }

    if (!formValue.typePrestationId) {
      this.errorHandler.showValidationError([{
        field: 'Type d\'activité',
        message: 'Veuillez sélectionner un type d\'activité'
      }]);
      return;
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
      // ✅ Nouveaux champs
      clientNom: formValue.clientNom || '',
      versionSolution: formValue.versionSolution || '',
      priorite: formValue.priorite || 'NON_URGENT',
      planificateurs: formValue.planificateurs || '',
      realisateurs: formValue.realisateurs || '',
      userId: this.authService.getCurrentUser()?.id || null

    };

    console.log('📤 Requête finale:', JSON.stringify(request, null, 2));

    this.isCreating = true;
    this.clearMessages();

    this.rapportService.createPrestationsMultiple(request)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur création des prestations');
          this.isCreating = false;
          return of(null);
        }),
        finalize(() => this.isCreating = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation[]> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(
              `${response.data?.length || 0} prestation(s) créée(s) avec succès!`,
              'Succès'
            );

            this.viderPanier();
            this.prestationForm.reset({
              libelle: '',
              typePrestationId: '',
              versionSolution: '',
              priorite: 'NORMALE',
              planificateurs: '',
              realisateurs: '',
              clientNom: ''
            });

            this.showAddModal = false;
            this.loadPrestations();
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de la création des prestations',

            }, 'Erreur métier');
          }
        }
      });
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
    return this.isCE &&
      this.isPrestationValidated(prestation) &&
      this.isPrestationForCurrentCE(prestation);
  }

  canMarkNonRealisePrestation(prestation: Prestation): boolean {
    return this.isCE &&
      this.isPrestationValidated(prestation) &&
      this.isPrestationForCurrentCE(prestation);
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
    this.errorMessage = '';
    this.isLoading = true;

    this.rapportService.getAllPrestationsPaginated(this.currentPage, this.pageSize)
      .pipe(
        switchMap((response: PaginatedApiResponse<Prestation>) => {
          const prestations = response.data.content || [];
          return this.rapportService.enrichPrestationsWithClientData(prestations).pipe(
            map(enrichedPrestations => ({
              ...response,
              data: {
                ...response.data,
                content: enrichedPrestations
              }
            }))
          );
        }),
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur lors du chargement des prestations');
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
    console.log('📥 Chargement prestations CE - page:', page + 1, 'taille:', this.pageSize);

    this.isLoading = true;

    this.rapportService.getPrestationsByCE(page, this.pageSize)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur chargement prestations CE');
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

          console.log('📋 Réponse prestations CE:', {
            code: response.code,
            description: response.description,
            totalElements: response.data.totalElements,
            contentLength: response.data.content.length
          });

          this.prestations = response.data.content || [];
          this.totalElements = response.data.totalElements || 0;
          this.totalPages = response.data.totalPages || 0;
          this.currentPage = response.data.number || page;
        }
      });
  }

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

  private handlePaginationResponse(response: PaginatedApiResponse<Prestation>): void {
    if ((response.code === 200 || response.code === 0) && response.data) {
      this.prestations = response.data.content || [];
      this.totalElements = response.data.totalElements || 0;
      this.totalPages = response.data.totalPages || 0;
      this.currentPage = response.data.number || 0;
      this.pageSize = response.data.size || 10;
    } else {
      this.errorHandler.showBackendError({
        message: response.description || 'Format de données invalide'
      }, 'Erreur');
      this.resetData();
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

    this.rapportService.getObservationsByPrestationV2(prestation.publicId)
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

    this.rapportService.getObservationsByPrestationV2(this.selectedPrestation.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur V2, essai méthode 1:', error);
          return this.rapportService.getObservationsByPrestation(this.selectedPrestation!.publicId!);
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
          this.errorHandler.showBackendError(error, 'Erreur chargement observations');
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

  // ==================== CHARGEMENT DES RAPPORTS ====================
  loadRapports(): void {
    if (!this.selectedPrestation?.publicId) {
      console.warn('⚠️ Aucune prestation sélectionnée pour charger les rapports');
      this.rapports = [];
      return;
    }

    console.log('📋 Chargement rapports pour prestation:', this.selectedPrestation.publicId);

    this.isLoadingRapports = true;

    this.rapportService.getRapportsByPrestation(this.selectedPrestation.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement rapports:', error);
          this.errorHandler.showBackendError(error, 'Erreur chargement rapports');
          return of([]);
        }),
        finalize(() => this.isLoadingRapports = false)
      )
      .subscribe({
        next: (rapports: RapportDisplay[]) => {
          console.log(`✅ ${rapports.length} rapport(s) chargé(s)`, rapports);

          if (rapports.length === 0) {
            console.log('📭 Aucun rapport disponible pour cette prestation');
            this.rapports = [];
          } else {
            this.rapports = rapports.map(rapport => {
              return {
                ...rapport,
                titre: rapport.titre || 'Rapport',
                date: this.formatDateForDisplay(rapport.date || rapport.createdAt || ''),
                fichier: rapport.fichier || rapport.fileName || 'Fichier inconnu'
              };
            });
          }
        }
      });
  }

  /**
   * Obtenir le nom du client par son ID
   */
  getClientNameById(clientId: string): string {
    if (!clientId) return '';
    const client = this.clients.find(c =>
      (c.publicId || c.id?.toString()) === clientId
    );
    return client?.nom || client?.libelle || client?.raisonSociale || 'Client inconnu';
  }

  // ==================== CHARGEMENT DONNÉES SUPPORT ====================
  loadAgences(): void {
    this.isLoadingAgences = true;
    this.rapportService.getAllAgences()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur lors du chargement des agences:', error);
          this.errorHandler.showBackendError(error, 'Erreur chargement agences');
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
    this.rapportService.getAllSolutions()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur lors du chargement des solutions:', error);
          this.errorHandler.showBackendError(error, 'Erreur chargement solutions');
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

    this.rapportService.getAllTypePrestations()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur dans le chargement:', error);
          this.errorHandler.showBackendError(error, 'Erreur chargement types prestation');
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

  // ==================== GESTION PRESTATION ====================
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

  // ==================== RECHERCHE ====================
  onSearchInput(): void {
    this.searchSubject.next(this.searchTerm);
  }

  private performSearch(searchTerm: string): void {
    this.errorMessage = '';
    this.currentPage = 0;

    if (searchTerm.trim()) {
      this.rapportService.searchPrestationsPaginated(searchTerm, this.currentPage, this.pageSize)
        .pipe(
          takeUntil(this.destroy$),
          catchError(error => {
            this.errorHandler.showBackendError(error, 'Erreur lors de la recherche');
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



  // ==================== GESTION DE LA MODALE D'AJOUT ====================
  openAddModal(): void {
    this.prestationForm.reset({
      libelle: '',
      typePrestationId: '',
      versionSolution: '',
      priorite: 'NORMALE',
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
      this.errorHandler.showValidationError([{
        field: 'Prestation',
        message: 'Cette prestation ne peut pas être modifiée car elle est validée'
      }]);
      return;
    }

    this.selectedPrestationForEdit = prestation;
    this.isEditingPrestation = true;
    this.showEditModal = true;

    this.editPrestationForm.patchValue({
      libelle: prestation.libelle,
      dateDebut: this.formatDateForInput(prestation.dateDebut),
      dateFin: prestation.dateFin ? this.formatDateForInput(prestation.dateFin) : '',
      statut: prestation.statut,
      solutionId: prestation.solution?.publicId || '',
      typePrestationId: prestation.typePrestation?.publicId || '',
      agenceId: prestation.agence?.publicId || '',
      versionSolution: prestation.versionSolution || '',
      priorite: prestation.priorite || 'NORMALE',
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

  private filterSolutionsByClient(clientId: string, solutions: any[]): any[] {
    if (!clientId || !solutions || solutions.length === 0) {
      return [];
    }

    const agenceIds = this.filteredAgences.map(a => a.publicId);

    return solutions.filter(solution => {
      if (solution.client?.publicId === clientId ||
        solution.client?.id?.toString() === clientId) {
        return true;
      }

      if (solution.clients && Array.isArray(solution.clients)) {
        const hasClient = solution.clients.some((c: any) =>
          c.publicId === clientId || c.id?.toString() === clientId
        );
        if (hasClient) return true;
      }

      if (solution.agences && Array.isArray(solution.agences)) {
        const hasAgence = solution.agences.some((a: any) =>
          agenceIds.includes(a.publicId || a.id?.toString())
        );
        if (hasAgence) return true;
      }

      const client = this.clients.find(c =>
        (c.publicId || c.id?.toString()) === clientId
      );
      if (client && solution.libelle) {
        const clientName = (client.nom || client.libelle || '').toLowerCase();
        const solutionName = solution.libelle.toLowerCase();
        if (clientName && solutionName.includes(clientName)) {
          return true;
        }
      }

      return false;
    });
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
      const errors = this.getFormValidationErrors(this.editPrestationForm);
      this.errorHandler.showValidationError(errors);
      return;
    }

    this.isLoading = true;
    const formValue = this.editPrestationForm.value;

    if (formValue.dateFin && new Date(formValue.dateFin) < new Date(formValue.dateDebut)) {
      this.errorHandler.showValidationError([{
        field: 'Dates',
        message: 'La date de fin doit être postérieure à la date de début'
      }]);
      this.isLoading = false;
      return;
    }

    console.log('📤 Données de mise à jour:', formValue);

    this.rapportService.updatePrestationV2(
      this.selectedPrestationForEdit.publicId!,
      formValue
    ).pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        this.errorHandler.showBackendError(error, 'Erreur mise à jour prestation');
        this.isLoading = false;
        return of(null);
      }),
      finalize(() => this.isLoading = false)
    )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(response.description || 'Prestation mise à jour avec succès', 'Succès');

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
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de la mise à jour',

            }, 'Erreur métier');
          }
        }
      });
  }

  // ==================== MÉTHODES DE GESTION ====================
  validatePrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (prestation && this.isPrestationValidated(prestation)) {
      this.showAlreadyValidatedDialog(prestation, libelle);
      return;
    }

    const prestationDetails = this.getPrestationDetailsForValidation(prestation);

    this.errorHandler.showConfirmation({
      title: 'Validation de prestation',
      html: `
              <div class="validation-confirmation">
                <div class="card border-success mb-3">
                  <div class="card-header bg-success text-white">
                    <i class="fas fa-file-contract me-2"></i>
                    VALIDATION DE PRESTATION
                  </div>
                  <div class="card-body">
                    <h5 class="card-title">"${libelle}"</h5>
                    ${prestationDetails}
                  </div>
                </div>
                
                <div class="validation-check mb-3">
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" id="confirmIrreversible">
                    <label class="form-check-label small" for="confirmIrreversible">
                      Je comprends que cette action est irréversible
                    </label>
                  </div>
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" id="confirmDataComplete">
                    <label class="form-check-label small" for="confirmDataComplete">
                      Je confirme que toutes les données sont correctes et complètes
                    </label>
                  </div>
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" id="confirmCompliance">
                    <label class="form-check-label small" for="confirmCompliance">
                      Je certifie la conformité avec les réglementations en vigueur
                    </label>
                  </div>
                </div>
              </div>
            `,
      icon: 'question',
      confirmButtonText: 'Valider définitivement'
    }).then((result) => {
      if (!result.isConfirmed) return;

      const irreversible = document.getElementById('confirmIrreversible') as HTMLInputElement;
      const dataComplete = document.getElementById('confirmDataComplete') as HTMLInputElement;
      const compliance = document.getElementById('confirmCompliance') as HTMLInputElement;

      if (!irreversible?.checked || !dataComplete?.checked || !compliance?.checked) {
        this.errorHandler.showValidationError([{
          field: 'Confirmation',
          message: 'Vous devez accepter toutes les conditions pour valider'
        }]);
        return;
      }

      this.rapportService.validatePrestation(publicId)
        .pipe(
          takeUntil(this.destroy$),
          catchError(error => {
            this.errorHandler.showBackendError(error, 'Erreur validation');
            return of(null);
          })
        )
        .subscribe({
          next: (response: ApiResponse<Prestation> | null) => {
            if (!response) return;

            if (response.code === 200 || response.code === 0) {
              this.handleSuccessfulValidation(response, libelle);
            } else {
              this.errorHandler.showBackendError({
                message: response.description || 'Échec de la validation'
              }, 'Erreur validation');
            }
          }
        });
    });
  }

  private getPrestationDetailsForValidation(prestation: any): string {
    if (!prestation) return '';

    return `
            <div class="prestation-details small">
              ${prestation.reference ? `<div><strong>Référence:</strong> ${prestation.reference}</div>` : ''}
              ${prestation.montant ? `<div><strong>Montant:</strong> ${prestation.montant} €</div>` : ''}
              ${prestation.dateDebut ? `<div><strong>Date début:</strong> ${new Date(prestation.dateDebut).toLocaleDateString('fr-FR')}</div>` : ''}
              ${prestation.dateFin ? `<div><strong>Date fin:</strong> ${new Date(prestation.dateFin).toLocaleDateString('fr-FR')}</div>` : ''}
              ${prestation.statut ? `<div><strong>Statut actuel:</strong> <span class="badge bg-secondary">${prestation.statut}</span></div>` : ''}
            </div>
          `;
  }

  private showAlreadyValidatedDialog(prestation: any, libelle: string): void {
    const validationDate = prestation.dateValidation
      ? new Date(prestation.dateValidation).toLocaleDateString('fr-FR')
      : 'Date inconnue';

    Swal.fire({
      title: 'Prestation déjà validée',
      html: `
              <div class="text-center">
                <div class="validated-badge mb-3">
                  <i class="fas fa-certificate fa-3x text-success"></i>
                </div>
                <h5 class="text-success">"${libelle}"</h5>
                <p>Cette prestation a déjà été validée</p>
              </div>
            `,
      icon: 'info',
      confirmButtonText: 'Compris',
      confirmButtonColor: '#28a745'
    });
  }

  private handleSuccessfulValidation(response: ApiResponse<Prestation>, libelle: string): void {
    const index = this.prestations.findIndex(p => p.publicId === response.data?.publicId);
    if (index !== -1 && response.data) {
      this.prestations[index] = response.data;
    }

    Swal.fire({
      title: 'Validation réussie !',
      html: `
              <div class="text-center">
                <div class="success-animation mb-3">
                  <i class="fas fa-check-circle text-success fa-4x"></i>
                </div>
                <h5 class="text-success">Prestation validée</h5>
                <div class="alert alert-success mt-3">
                  <i class="fas fa-stamp me-2"></i>
                  <strong>"${libelle}"</strong> est maintenant <strong>validée</strong>
                </div>
                <p class="small text-muted mt-2">
                  <i class="fas fa-sync-alt me-1"></i>
                  Actualisation de la page...
                </p>
              </div>
            `,
      icon: 'success',
      showConfirmButton: false,
      timer: 2500,
      timerProgressBar: true,
      willClose: () => {
        setTimeout(() => this.refreshCurrentPage(), 100);
      }
    });
  }

  cloturerPrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (!prestation) {
      this.errorHandler.showValidationError([{
        field: 'Prestation',
        message: 'Prestation non trouvée'
      }]);
      return;
    }

    if (!this.isCE) {
      this.errorHandler.showValidationError([{
        field: 'Permission',
        message: 'Seuls les Chargés d\'Exploitation peuvent clôturer les prestations'
      }]);
      return;
    }

    if (!this.isPrestationValidated(prestation)) {
      this.errorHandler.showValidationError([{
        field: 'Statut',
        message: 'Cette prestation doit être validée avant de pouvoir être clôturée'
      }]);
      return;
    }

    if (this.isPrestationForCurrentCE(prestation)) {
      this.errorHandler.showValidationError([{
        field: 'Permission',
        message: 'Vous n\'avez pas l\'autorisation de clôturer cette prestation'
      }]);
      return;
    }

    this.errorHandler.showConfirmation({
      title: 'Clôturer la prestation',
      html: `
              <div class="text-center">
                <i class="fas fa-check-circle text-success fa-3x mb-3"></i>
                <h5>Confirmer la clôture</h5>
                <p>Êtes-vous sûr de vouloir clôturer la prestation ?</p>
                <div class="alert alert-info">
                  <strong>"${libelle}"</strong>
                </div>
              </div>
            `,
      icon: 'question',
      confirmButtonText: 'Oui, clôturer'
    }).then((result) => {
      if (result.isConfirmed) {
        this.executeCloture(publicId, libelle);
      }
    });
  }

  private executeCloture(publicId: string, libelle: string): void {
    this.isLoading = true;

    this.rapportService.cloturerPrestation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur clôture');
          this.isLoading = false;
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(response.description || 'Prestation clôturée avec succès', 'Succès');

            const index = this.prestations.findIndex(p => p.publicId === publicId);
            if (index !== -1 && response.data) {
              this.prestations[index] = response.data;
            }

            setTimeout(() => {
              this.refreshCurrentPage();
            }, 1000);
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de la clôture'
            }, 'Erreur clôture');
          }
        }
      });
  }

  marquerNonRealise(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (prestation && this.isPrestationValidated(prestation)) {
      this.errorHandler.showValidationError([{
        field: 'Prestation',
        message: 'Cette prestation a été validée et ne peut plus être modifiée'
      }]);
      return;
    }

    this.errorHandler.showConfirmation({
      title: 'Marquer comme non réalisé',
      html: `
              <div class="text-center">
                <i class="fas fa-times-circle text-warning fa-3x mb-3"></i>
                <p>Êtes-vous sûr de vouloir marquer la prestation comme non réalisée ?</p>
                <div class="alert alert-warning">
                  <strong>"${libelle}"</strong>
                </div>
              </div>
            `,
      icon: 'warning',
      confirmButtonText: 'Oui, marquer non réalisé'
    }).then((result) => {
      if (result.isConfirmed) {
        this.executeMarquerNonRealise(publicId, libelle);
      }
    });
  }

  private executeMarquerNonRealise(publicId: string, libelle: string): void {
    this.isLoading = true;

    this.rapportService.marquerNonRealise(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur');
          this.isLoading = false;
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response: ApiResponse<Prestation> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(response.description || 'Prestation marquée comme non réalisée', 'Succès');

            const index = this.prestations.findIndex(p => p.publicId === publicId);
            if (index !== -1 && response.data) {
              this.prestations[index] = response.data;
            }

            setTimeout(() => {
              this.refreshCurrentPage();
            }, 1000);
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de l\'opération'
            }, 'Erreur');
          }
        }
      });
  }

  deletePrestation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    const prestation = this.prestations.find(p => p.publicId === publicId);

    if (prestation && this.isPrestationValidated(prestation)) {
      this.showValidationError();
      return;
    }

    this.errorHandler.showConfirmation({
      title: 'Confirmer la suppression',
      html: `
              <div class="card border-danger mb-3">
                <div class="card-body">
                  <p class="card-text">
                    Vous allez supprimer la prestation :<br>
                    <strong class="text-dark">"${libelle}"</strong>
                  </p>
                </div>
              </div>
              <p class="text-center mb-0">Confirmez-vous cette suppression ?</p>
            `,
      icon: 'warning',
      confirmButtonText: 'Supprimer définitivement',
    }).then((result) => {
      if (result.isConfirmed) {
        this.executeDelete(publicId, libelle);
      }
    });
  }

  private executeDelete(publicId: string, libelle: string): void {
    this.rapportService.deletePrestation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur suppression');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(`La prestation "${libelle}" a été supprimée.`, 'Succès');
            this.refreshCurrentPage();
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Échec de la suppression'
            }, 'Erreur suppression');
          }
        }
      });
  }

  private showValidationError(): void {
    Swal.fire({
      title: 'Prestation verrouillée',
      html: `
              <div class="text-center">
                <i class="fas fa-lock fa-3x text-warning mb-3"></i>
                <h5 class="text-warning">Prestation validée</h5>
                <p class="mb-3">Cette prestation a été validée et ne peut plus être modifiée.</p>
                <div class="alert alert-info">
                  <i class="fas fa-info-circle me-2"></i>
                  Contactez un administrateur si vous devez apporter des modifications.
                </div>
              </div>
            `,
      icon: 'info',
      confirmButtonText: 'Compris',
      confirmButtonColor: '#3085d6'
    });
  }

  // ==================== UTILITAIRES ====================
  private refreshCurrentPage(): void {
    if (this.searchTerm.trim()) {
      this.performSearch(this.searchTerm);
    } else if (this.isCE) {
      this.loadPrestationsCE(this.currentPage);
    } else {
      this.loadPrestations();
    }
  }

  private resetData(): void {
    this.prestations = [];
    this.totalElements = 0;
    this.totalPages = 0;
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();
      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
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

  private getFormValidationErrors(form: FormGroup): any[] {
    const errors: any[] = [];
    Object.keys(form.controls).forEach(key => {
      const control = form.get(key);
      if (control?.errors) {
        errors.push({
          field: key,
          message: this.getErrorMessage(key, control.errors)
        });
      }
    });
    return errors;
  }

  private getErrorMessage(field: string, errors: any): string {
    if (errors.required) return 'Ce champ est requis';
    if (errors.maxlength) return `Maximum ${errors.maxlength.requiredLength} caractères`;
    if (errors.email) return 'Email invalide';
    if (errors.pattern) return 'Format invalide';
    if (errors.minlength) return `Minimum ${errors.minlength.requiredLength} caractères`;
    if (errors.min) return `Valeur minimum: ${errors.min.min}`;
    if (errors.max) return `Valeur maximum: ${errors.max.max}`;
    return 'Erreur de validation';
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

  // ==================== MÉTHODES D'AFFICHAGE ====================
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

  getStatusClass(status?: string): string {
    if (!status) return 'status-badge inconnu';
    const statusUpper = status.toUpperCase();
    switch (statusUpper) {
      case 'EN_COURS':
        return 'status-badge en-cours';
      case 'REALISE':
        return 'status-badge realise';
      case 'NON_REALISE':
        return 'status-badge non-realise';
      case 'DISPONIBLE':
        return 'status-badge disponible';
      case 'VALIDEE':
        return 'status-badge validee';
      default:
        return 'status-badge inconnu';
    }
  }

  getStatusLabel(status?: string): string {
    if (!status) return 'N/A';
    switch (status.toUpperCase()) {
      case 'EN_ATTENTE': return 'EN_ATTENTE';
      case 'EN_COURS': return 'EN_COURS';
      case 'NON_REALISE': return 'NON_REALISE';
      case 'REALISE': return 'REALISE';
      case 'VALIDEE': return 'VALIDEE';
      case 'ANNULE': return 'ANNULE';
      default: return status;
    }

  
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

  formatNombreJour(nombreJour?: number): string {
    if (nombreJour === undefined || nombreJour === null) return 'N/A';
    return `${nombreJour} jour${nombreJour > 1 ? 's' : ''}`;
  }

  // ==================== MÉTHODES RAPPORT ====================
  openRapportModal(): void {
    this.rapportForm.reset({
      typeRapportId: '',
      fichier: null
    });

    if (this.rapportFileInput) {
      this.rapportFileInput.nativeElement.value = '';
    }

    this.rapportFile = null;
    this.selectedRapport = null;
    this.isViewingRapport = false;
    this.isEditingRapport = false;
    this.showRapportModal = true;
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
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        this.errorHandler.showValidationError([{
          field: 'Fichier',
          message: 'Le fichier est trop volumineux (max 10MB)'
        }]);
        event.target.value = '';
        return;
      }

      const allowedExtensions = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.jpg', '.jpeg', '.png'];
      const fileExtension = '.' + file.name.split('.').pop().toLowerCase();

      if (!allowedExtensions.includes(fileExtension)) {
        this.errorHandler.showValidationError([{
          field: 'Fichier',
          message: 'Format de fichier non autorisé. Formats acceptés: PDF, Word, Excel, images'
        }]);
        event.target.value = '';
        return;
      }

      this.rapportFile = file;
      this.rapportForm.patchValue({
        fichier: file
      });
      this.errorHandler.showSuccess(`Fichier sélectionné: ${file.name}`, 'Info');
    }
  }

  clearRapportFile(): void {
    this.rapportFile = null;
    this.rapportForm.patchValue({
      fichier: null
    });
    if (this.rapportFileInput) {
      this.rapportFileInput.nativeElement.value = '';
    }
    this.errorHandler.showSuccess('Fichier effacé', 'Info');
  }

  saveRapport(): void {
    if (this.rapportForm.invalid) {
      const errors = this.getFormValidationErrors(this.rapportForm);
      this.errorHandler.showValidationError(errors);
      return;
    }

    if (!this.selectedPrestation?.publicId) {
      this.errorHandler.showValidationError([{
        field: 'Prestation',
        message: 'Aucune prestation sélectionnée'
      }]);
      return;
    }

    if (!this.rapportFile) {
      this.errorHandler.showValidationError([{
        field: 'Fichier',
        message: 'Veuillez sélectionner un fichier à uploader'
      }]);
      return;
    }

    this.errorHandler.showConfirmation({
      title: 'Confirmer l\'enregistrement',
      html: `
              <div style="text-align: left;">
                <p><strong>Type:</strong> ${this.getTypeRapportLibelle(this.rapportForm.value.typeRapportId)}</p>
                <p><strong>Fichier:</strong> ${this.rapportFile.name}</p>
                <p><strong>Taille:</strong> ${(this.rapportFile.size / 1024).toFixed(2)} KB</p>
              </div>
            `,
      icon: 'question',
      confirmButtonText: 'Oui, enregistrer'
    }).then((result) => {
      if (result.isConfirmed) {
        this.executerEnregistrementRapport();
      }
    });
  }

  private getTypeRapportLibelle(typeRapportId: string): string {
    const type = this.typesRapport.find(t => t.publicId === typeRapportId);
    return type?.libelle || type?.nom || 'Type inconnu';
  }

  private executerEnregistrementRapport(): void {
    this.isCreatingRapport = true;

    Swal.fire({
      title: 'Enregistrement en cours',
      html: 'Veuillez patienter...',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    const rapportRequest: RapportRequest = {
      prestationPublicId: this.selectedPrestation!.publicId!,
      typeRapportPublicId: this.rapportForm.value.typeRapportId,
      file: this.rapportFile!
    };

    this.rapportService.createRapportWithFile(rapportRequest)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          Swal.close();
          this.errorHandler.showBackendError(error, 'Erreur enregistrement rapport');
          this.isCreatingRapport = false;
          return of(null);
        }),
        finalize(() => this.isCreatingRapport = false)
      )
      .subscribe({
        next: (response: ApiResponse<RapportAPI> | null) => {
          Swal.close();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess('Rapport créé avec succès', 'Succès');
            this.loadRapports();
            this.closeRapportModal();
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de la création'
            }, 'Erreur');
          }
        }
      });
  }

  getFileExtension(filename: string | undefined): string {
    if (!filename) return '';
    const parts = filename.split('.');
    return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : '';
  }

  downloadRapport(rapport: RapportDisplay, event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();

    if (!rapport.publicId || !rapport.fichier) {
      this.errorHandler.showValidationError([{
        field: 'Rapport',
        message: 'Aucun fichier à télécharger'
      }]);
      return;
    }

    console.log('📥 Téléchargement rapport:', rapport.publicId);

    this.rapportService.downloadRapportFile(rapport.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur téléchargement');
          return of(null);
        })
      )
      .subscribe({
        next: (blob: Blob | null) => {
          if (!blob) return;

          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = rapport.fichier || `rapport_${rapport.publicId}.pdf`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);

          this.errorHandler.showSuccess('Téléchargement commencé', 'Succès');
        }
      });
  }

  deleteRapport(rapport: any, event: MouseEvent): void {
    event.stopPropagation();

    const { publicId, titre, dateCreation, type } = rapport;
    const formattedDate = dateCreation ? new Date(dateCreation).toLocaleDateString('fr-FR') : 'Date inconnue';
    const typeBadge = type ? `<span class="badge bg-info ms-2">${type}</span>` : '';

    this.errorHandler.showConfirmation({
      title: 'Confirmer la suppression',
      html: `
              <div class="card border-danger mb-3">
                <div class="card-body">
                  <h5 class="card-title">
                    <i class="fas fa-file-alt me-2"></i>
                    ${titre}
                    ${typeBadge}
                  </h5>
                  <p class="card-text">
                    <i class="fas fa-calendar me-1"></i>
                    Créé le ${formattedDate}
                  </p>
                  <div class="alert alert-danger small mb-0">
                    <i class="fas fa-exclamation-triangle me-1"></i>
                    Cette suppression est irréversible
                  </div>
                </div>
              </div>
              <p class="text-center mb-0">Confirmez-vous la suppression de ce rapport ?</p>
            `,
      icon: 'warning',
      confirmButtonText: 'Supprimer définitivement',
    }).then((result) => {
      if (result.isConfirmed) {
        this.executeDeleteRapport(publicId, titre);
      }
    });
  }

  private executeDeleteRapport(publicId: string, titre: string): void {
    this.rapportService.deleteRapport(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur suppression rapport');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(`Rapport "${titre}" supprimé`, 'Succès');
            this.loadRapports();
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Échec de la suppression'
            }, 'Erreur');
          }
        }
      });
  }

  closeRapportModal(): void {
    this.showRapportModal = false;
    this.selectedRapport = null;
    this.isViewingRapport = false;
    this.isEditingRapport = false;
    this.isCreatingRapport = false;
    this.rapportFile = null;
    this.rapportForm.reset();
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // ==================== MÉTHODES OBSERVATION ====================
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
      const errors = this.getFormValidationErrors(this.observationForm);
      this.errorHandler.showValidationError(errors);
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

    const saveOperation = this.isEditingObservation && this.selectedObservation?.publicId
      ? this.rapportService.updateObservation(this.selectedObservation.publicId, observationData)
      : this.rapportService.createObservation(observationData);

    saveOperation.pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        this.errorHandler.showBackendError(error, 'Erreur enregistrement observation');
        this.isCreatingObservation = false;
        return of(null);
      }),
      finalize(() => this.isCreatingObservation = false)
    )
      .subscribe({
        next: (response: ApiResponse<Observation> | null) => {
          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(
              response.description || (this.isEditingObservation ? 'Observation modifiée' : 'Observation créée'),
              'Succès'
            );

            this.loadObservations();
            this.closeObservationModal();
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de l\'opération'
            }, 'Erreur');
          }
        }
      });
  }

  deleteObservation(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    this.errorHandler.showConfirmation({
      title: 'Supprimer l\'observation',
      html: `
              <div class="text-center">
                <i class="fas fa-eye text-info fa-3x mb-3"></i>
                <p>Êtes-vous sûr de vouloir supprimer l'observation :</p>
                <div class="observation-content mb-3">
                  <blockquote class="blockquote">
                    <p class="mb-0">"${libelle}"</p>
                  </blockquote>
                </div>
                <div class="alert alert-warning">
                  <i class="fas fa-exclamation-circle me-2"></i>
                  Cette observation sera définitivement supprimée
                </div>
              </div>
            `,
      icon: 'warning',
      confirmButtonText: 'Supprimer',
    }).then((result) => {
      if (result.isConfirmed) {
        this.executeDeleteObservation(publicId, libelle);
      }
    });
  }

  private executeDeleteObservation(publicId: string, libelle: string): void {
    Swal.fire({
      title: 'Suppression en cours...',
      html: `Suppression de l'observation`,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    this.rapportService.deleteObservation(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          Swal.close();
          this.errorHandler.showBackendError(error, 'Erreur suppression observation');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          Swal.close();

          if (!response) return;

          if (response.code === 200 || response.code === 0) {
            this.errorHandler.showSuccess(
              response.description || 'Observation supprimée avec succès',
              'Succès'
            );
            this.loadObservations();
            this.closeObservationModal();
          } else {
            this.errorHandler.showBackendError({
              message: response.description || 'Erreur lors de la suppression'
            }, 'Erreur');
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

  // ==================== MÉTHODES REMARQUE ====================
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
      const errors = this.getFormValidationErrors(this.remarqueForm);
      this.errorHandler.showValidationError(errors);
      return;
    }

    this.isCreatingRemarque = true;

    setTimeout(() => {
      this.errorHandler.showSuccess('Remarque enregistrée avec succès', 'Succès');
      this.isCreatingRemarque = false;
      this.closeRemarqueModal();
      this.loadRemarques();
    }, 1000);
  }

  deleteRemarque(publicId: string, libelle: string, event: MouseEvent): void {
    event.stopPropagation();

    this.errorHandler.showConfirmation({
      title: 'Supprimer la remarque',
      html: `
              <div class="text-center">
                <i class="fas fa-comment text-info fa-3x mb-3"></i>
                <p>Êtes-vous sûr de vouloir supprimer la remarque :</p>
                <div class="alert alert-warning">
                  <strong>"${libelle}"</strong>
                </div>
              </div>
            `,
      icon: 'warning',
      confirmButtonText: 'Supprimer',
    }).then((result) => {
      if (result.isConfirmed) {
        setTimeout(() => {
          this.errorHandler.showSuccess('Remarque supprimée avec succès', 'Succès');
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

  // ==================== PAGINATION ====================
  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages) {
      this.currentPage = page;

      if (this.isCE) {
        this.loadPrestationsCE(this.currentPage);
      } else {
        this.loadPrestations();
      }
    }
  }

  previousPage(): void {
    if (this.currentPage > 0) {
      this.currentPage--;

      if (this.isCE) {
        this.loadPrestationsCE(this.currentPage);
      } else {
        this.loadPrestations();
      }
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;

      if (this.isCE) {
        this.loadPrestationsCE(this.currentPage);
      } else {
        this.loadPrestations();
      }
    }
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

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.refreshCurrentPage();
  }

  formatDateLong(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);

    if (isNaN(date.getTime())) {
      return 'Date invalide';
    }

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

  getFileUrl(filename: string): string {
    return `${environment.apiUrl}/files/${filename}`;
  }

  // ==================== GESTION DES CLIENTS ET SOLUTIONS ====================
  loadSolutionsByClient(clientId: string): Observable<any[]> {
    console.log(`🔧 Récupération des solutions pour le client: ${clientId}`);

    if (this.solutionsParClient.has(clientId)) {
      console.log(`✅ Solutions du client ${clientId} trouvées dans le cache`);
      return of(this.solutionsParClient.get(clientId) || []);
    }

    this.isLoadingSolutionsClient = true;

    return this.rapportService.getSolutionsByClient(clientId).pipe(
      map(solutions => {
        this.solutionsParClient.set(clientId, solutions);
        return solutions;
      }),
      catchError(error => {
        console.error(`❌ Erreur récupération solutions pour client ${clientId}:`, error);
        this.errorHandler.showBackendError(error, 'Erreur chargement solutions');
        return of([]);
      }),
      finalize(() => {
        this.isLoadingSolutionsClient = false;
      })
    );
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

  getSolutionsFromSelectedClient(): void {
    if (!this.selectedClientId) {
      this.filteredSolutions = [];
      return;
    }

    const selectedClient = this.clients.find(client =>
      (client.publicId || client.id?.toString()) === this.selectedClientId
    );

    if (selectedClient) {
      if (selectedClient.solutions && Array.isArray(selectedClient.solutions)) {
        this.filteredSolutions = selectedClient.solutions;
        console.log(`✅ ${this.filteredSolutions.length} solutions trouvées dans le client ${selectedClient.nom || selectedClient.libelle}`);
      } else {
        this.filteredSolutions = [];
        console.log(`⚠️ Aucune solution dans le client ${selectedClient.nom || selectedClient.libelle}`);
      }
    } else {
      this.filteredSolutions = [];
      console.log(`❌ Client non trouvé avec l'ID: ${this.selectedClientId}`);
    }
  }

  debugClientSolutions(): void {
    console.log('🔍 ========== DEBUG CLIENTS ==========');

    if (this.clients.length === 0) {
      console.log('❌ Aucun client chargé');
      return;
    }

    console.log(`📊 Nombre de clients: ${this.clients.length}`);

    const firstClient = this.clients[0];
    console.log('👤 Premier client:', {
      publicId: firstClient.publicId,
      id: firstClient.id,
      nom: firstClient.nom || firstClient.libelle,
      hasSolutions: !!firstClient.solutions,
      solutionsCount: firstClient.solutions?.length || 0,
      solutions: firstClient.solutions ? firstClient.solutions.slice(0, 2) : []
    });

    if (this.selectedClientId) {
      console.log(`🎯 Client sélectionné: ${this.selectedClientId}`);
      const selectedClient = this.clients.find(c =>
        (c.publicId || c.id?.toString()) === this.selectedClientId
      );

      if (selectedClient) {
        console.log(`📋 Solutions du client sélectionné: ${selectedClient.solutions?.length || 0}`);
        if (selectedClient.solutions?.length > 0) {
          console.log('📋 Première solution:', selectedClient.solutions[0]);
        }
      }
    }

    console.log('🔍 ========== FIN DEBUG ==========');
  }

  private filterSolutionsFromAll(clientId: string): void {
    console.log(`🔍 Filtrage des solutions locales pour le client ${clientId}`);

    const filtered = this.solutions.filter(solution => {
      if (solution.client?.publicId === clientId ||
        solution.client?.id?.toString() === clientId) {
        return true;
      }

      if (solution.clients && Array.isArray(solution.clients)) {
        return solution.clients.some((c: any) =>
          c.publicId === clientId || c.id?.toString() === clientId
        );
      }

      const agencesDuClient = this.filteredAgences.map(a => a.publicId);
      if (solution.agences && Array.isArray(solution.agences)) {
        return solution.agences.some((a: any) =>
          agencesDuClient.includes(a.publicId || a.id?.toString())
        );
      }

      return false;
    });

    if (filtered.length > 0) {
      this.filteredSolutions = filtered;
      console.log(`✅ ${filtered.length} solution(s) filtrées localement`);
    } else {
      this.filteredSolutions = this.solutions;
      console.log(`⚠️ Aucune solution spécifique trouvée, affichage de toutes les solutions`);
    }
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

    this.rapportService.getSolutionsByClientId(this.selectedClientId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur:', error);
          this.errorHandler.showBackendError(error, 'Erreur chargement solutions client');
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

  resetFilters(): void {
    this.selectedClientId = '';
    this.filteredAgences = this.agences;
    this.filteredSolutions = this.solutions;
    this.formPanierItem.agenceId = '';
    this.formPanierItem.solutionId = '';
    console.log('🔄 Filtres réinitialisés');
  }

  // ==================== EXPORT EXCEL ====================
  exportToExcel(): void {
    this.isLoading = true;
    this.rapportService.exportToExcel()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur export Excel');
          this.isLoading = false;
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (blob: Blob | null) => {
          if (!blob) return;

          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `prestations_${new Date().toISOString().split('T')[0]}.xlsx`;
          a.click();
          window.URL.revokeObjectURL(url);
          this.errorHandler.showSuccess('Export Excel réussi', 'Succès');
        }
      });
  }

  exportToExcelComplete(): void {
    if (!this.prestations || this.prestations.length === 0) {
      this.errorHandler.showValidationError([{
        field: 'Export',
        message: 'Aucune prestation à exporter'
      }]);
      return;
    }

    this.isExporting = true;
    this.errorHandler.showSuccess('Préparation de l\'export en cours...', 'Info');

    const prestationsAvecId = this.prestations.filter(p => p.publicId);

    if (prestationsAvecId.length === 0) {
      this.exportExcelService.exportPrestationsOnly(this.prestations);
      this.isExporting = false;
      this.errorHandler.showSuccess('Export Excel réussi (prestations uniquement)', 'Succès');
      return;
    }

    console.log(`📊 Préparation export pour ${prestationsAvecId.length} prestations`);

    const startTime = performance.now();

    const observations$ = this.rapportService.getAllObservations().pipe(
      catchError(error => {
        console.error('⚠️ Erreur récupération observations:', error);
        return of([]);
      })
    );

    const rapports$ = forkJoin(
      prestationsAvecId.map(prestation =>
        this.rapportService.getRapportsByPrestation(prestation.publicId!).pipe(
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
        this.errorHandler.showBackendError(error, 'Erreur lors de l\'export');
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
        const endTime = performance.now();

        console.log(`✅ Export préparé en ${Math.round(endTime - startTime)}ms`);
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

        this.errorHandler.showSuccess(
          `Export réussi: ${this.prestations.length} prestations, ${observations.length} observations, ${rapports.length} rapports`,
          'Succès'
        );
      }
    });
  }

  exportToExcelCompleteV2(): void {
    if (!this.prestations || this.prestations.length === 0) {
      this.errorHandler.showValidationError([{
        field: 'Export',
        message: 'Aucune prestation à exporter'
      }]);
      return;
    }

    this.isExporting = true;
    this.errorHandler.showSuccess('Préparation de l\'export en cours...', 'Info');

    const prestationsAvecId = this.prestations.filter(p => p.publicId);

    console.log(`📊 Export pour ${this.prestations.length} prestations (${prestationsAvecId.length} avec ID)`);

    this.rapportService.getAllObservations().pipe(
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
            this.rapportService.getRapportsByPrestation(prestation.publicId!).pipe(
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

              this.errorHandler.showSuccess(
                `Export réussi: ${this.prestations.length} prestations, ${observations.length} observations, ${tousLesRapports.length} rapports`,
                'Succès'
              );
            },
            error: (error) => {
              console.error('Erreur récupération rapports:', error);
              this.exportExcelService.exportPrestationsWithDetails(
                this.prestations,
                observations,
                []
              );
              this.errorHandler.showSuccess(
                `Export réussi (sans rapports): ${this.prestations.length} prestations, ${observations.length} observations`,
                'Succès'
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
          this.errorHandler.showSuccess(
            `Export réussi: ${this.prestations.length} prestations, ${observations.length} observations`,
            'Succès'
          );
        }
      },
      error: (error) => {
        console.error('❌ Erreur récupération observations:', error);

        if (prestationsAvecId.length > 0) {
          const rapportsRequests = prestationsAvecId.map(prestation =>
            this.rapportService.getRapportsByPrestation(prestation.publicId!).pipe(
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
              this.errorHandler.showSuccess(
                `Export réussi (sans observations): ${this.prestations.length} prestations, ${tousLesRapports.length} rapports`,
                'Succès'
              );
            },
            error: () => {
              this.exportExcelService.exportPrestationsOnly(this.prestations);
              this.errorHandler.showSuccess('Export réussi (prestations uniquement)', 'Succès');
            }
          });
        } else {
          this.exportExcelService.exportPrestationsOnly(this.prestations);
          this.isExporting = false;
          this.errorHandler.showSuccess('Export réussi (prestations uniquement)', 'Succès');
        }
      }
    });
  }

  exportToExcelSimple(): void {
    if (!this.prestations || this.prestations.length === 0) {
      this.errorHandler.showValidationError([{
        field: 'Export',
        message: 'Aucune prestation à exporter'
      }]);
      return;
    }

    this.isExporting = true;

    this.exportExcelService.exportPrestationsOnly(this.prestations);

    this.isExporting = false;
    this.errorHandler.showSuccess('Export Excel réussi', 'Succès');
  }

  refreshTypesAndReload(): void {
    this.isLoadingTypes = true;

    this.rapportService.getAllTypePrestations()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur rafraîchissement types:', error);
          this.errorHandler.showBackendError(error, 'Erreur rafraîchissement types');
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

  // ==================== GESTION DES CLICS ====================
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
    }
  }

  // ==================== MÉTHODES DEBUG ====================
  /*
  debugButtonConditions(): void {
    console.log('🔍 Debug conditions des boutons:');
 
    if (this.prestations.length === 0) {
      console.log('⚠️ Aucune prestation à analyser');
      return;
    }
 
    const firstPrestation = this.prestations[0];
 
    console.log('📋 Conditions pour la première prestation:');
    console.log('- isCE:', this.isCE);
    console.log('- Statut:', firstPrestation.statut);
    console.log('- Statut === "VALIDEE":', firstPrestation.statut === 'VALIDEE');
    console.log('- Statut === "EN_COURS":', firstPrestation.statut === 'EN_COURS');
    console.log('- canEditPrestation:', this.canEditPrestation(firstPrestation));
    console.log('- isPrestationForCurrentCE:', this.isPrestationForCurrentCE(firstPrestation));
 
    console.log('🔬 Propriétés prestation:', {
      clientCeId: firstPrestation.client?.ceId,
      agenceCeId: firstPrestation.agence?.ceId,
      directCeId: (firstPrestation as any).ceId,
      clientChargeExploitation: firstPrestation.client?.chargeExploitation,
      agenceChargeExploitation: firstPrestation.agence?.chargeExploitation
    });
 
    const currentUser = this.authService.getCurrentUser();
    console.log('👤 Utilisateur courant:', {
      publicId: currentUser?.publicId,
      role: currentUser?.roles,
      username: currentUser?.username
    });
  }
 
*/



  formatPlanificateurs(planificateurs?: string): string {
    if (!planificateurs) return 'Non assigné';
    return planificateurs;
  }

  formatRealisateurs(realisateurs?: string): string {
    if (!realisateurs) return 'Non assigné';
    return realisateurs;
  }




  // NOUVELLE MÉTHODE: Basculer l'affichage des filtres avancés
  toggleAdvancedFilters(): void {
    this.showAdvancedFilters = !this.showAdvancedFilters;
  }

  // NOUVELLE MÉTHODE: Appliquer les filtres avancés
  applyAdvancedFilters(): void {
    this.currentPage = 0;
    this.advancedFilters.page = 0;
    this.advancedFilters.size = this.pageSize;

    // Vérifier si des filtres sont actifs
    this.checkActiveFilters();

    // Charger les données avec les filtres
    this.loadPrestationsWithFilters();
  }

  /**
   * Vérifier si des filtres sont actifs (incluant le client)
   */
  checkActiveFilters(): void {
    const filterKeys = [
      'libelle', 'nom', 'prenom', 'statut',
      'dateDebutMin', 'dateDebutMax', 'dateFinMin', 'dateFinMax',
      'typePrestationNom', 'solutionNom', 'agenceNom', 'filialeNom', 'clientId'
    ];

    this.hasActiveFilters = filterKeys.some(key => {
      const value = this.advancedFilters[key as keyof FilterCriteria];
      return value !== '' && value !== null && value !== undefined;
    }) || !!this.selectedClientForFilter; // Inclure le client sélectionné
  }






  /**
   * Version améliorée de loadPrestationsWithFilters qui inclut le filtrage client
   */
  loadPrestationsWithFilters(): void {
    this.errorMessage = '';
    this.isLoading = true;

    // Préparer les filtres pour la recherche
    const searchFilters: FilterCriteria = {
      page: this.currentPage,
      size: this.pageSize,
      ...this.getActiveFilters()
    };

    // Si un client est sélectionné dans les filtres avancés, l'ajouter
    if (this.selectedClientForFilter) {
      searchFilters.clientId = this.selectedClientForFilter;
    }

    console.log('🔍 Recherche avec filtres:', searchFilters);

    this.rapportService.searchPrestationsWithFilters(searchFilters)
      .pipe(
        switchMap((response: PaginatedApiResponse<Prestation>) => {
          const prestations = response.data.content || [];
          return this.rapportService.enrichPrestationsWithClientData(prestations).pipe(
            map(enrichedPrestations => ({
              ...response,
              data: {
                ...response.data,
                content: enrichedPrestations
              }
            }))
          );
        }),
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur recherche avec filtres:', error);
          this.errorHandler.showBackendError(error, 'Erreur lors de la recherche');
          this.resetData();
          return of(null);
        }),
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response: PaginatedApiResponse<Prestation> | null) => {
          if (response) {
            this.handlePaginationResponse(response);
            this.filteredTotalElements = response.data.totalElements;

            // Afficher un message si des filtres sont actifs
            if (this.hasActiveFilters || this.selectedClientForFilter) {
              console.log(`📊 ${response.data.totalElements} résultats avec filtres`);
            }
          }
        }
      });
  }
  // NOUVELLE MÉTHODE: Obtenir les filtres actifs
  private getActiveFilters(): Partial<FilterCriteria> {
    const filters: Partial<FilterCriteria> = {};

    const addIfDefined = (key: keyof FilterCriteria, value: any) => {
      if (value !== '' && value !== null && value !== undefined) {
        filters[key] = value;
      }
    };

    addIfDefined('libelle', this.advancedFilters.libelle);
    addIfDefined('nom', this.advancedFilters.nom);
    addIfDefined('prenom', this.advancedFilters.prenom);
    addIfDefined('statut', this.advancedFilters.statut);
    addIfDefined('dateDebutMin', this.advancedFilters.dateDebutMin);
    addIfDefined('dateDebutMax', this.advancedFilters.dateDebutMax);
    addIfDefined('dateFinMin', this.advancedFilters.dateFinMin);
    addIfDefined('dateFinMax', this.advancedFilters.dateFinMax);
    addIfDefined('typePrestationNom', this.advancedFilters.typePrestationNom);
    addIfDefined('solutionNom', this.advancedFilters.solutionNom);
    addIfDefined('agenceNom', this.advancedFilters.agenceNom);
    addIfDefined('clientId', this.advancedFilters.clientId);
    addIfDefined('filialeNom', this.advancedFilters.filialeNom);

    return filters;
  }

  // NOUVELLE MÉTHODE: Effacer tous les filtres
  clearAllFilters(): void {
    this.advancedFilters = {
      libelle: '',
      nom: '',
      prenom: '',
      statut: '',
      dateDebutMin: '',
      dateDebutMax: '',
      dateFinMin: '',
      dateFinMax: '',
      typePrestationNom: '',
      solutionNom: '',
      agenceNom: '',
      clientId: '',
      filialeNom: '',
      page: 0,
      size: this.pageSize
    };

    this.hasActiveFilters = false;
    this.agencesFiltrees = this.agences;
    this.applyAdvancedFilters();
  }

  // NOUVELLE MÉTHODE: Gérer le changement de client pour les filtres
  /**
   * Gestion du changement de client dans les filtres avancés
   */
  onClientFilterChange(): void {
    this.advancedFilters.agenceNom = '';

    if (this.advancedFilters.clientId) {
      this.loadAgencesByClientForFilters();
      // Appliquer immédiatement le filtre client au tableau
      this.applyClientFilterToTable();
    } else {
      this.agencesFiltrees = this.agences;
      // Réinitialiser le filtre client
      this.selectedClientForFilter = '';
      this.applyAdvancedFilters();
    }
  }

  /**
   * Appliquer le filtre client au tableau des prestations
   */
  applyClientFilterToTable(): void {
    if (!this.advancedFilters.clientId) {
      this.selectedClientForFilter = '';
      this.applyAdvancedFilters();
      return;
    }

    // Sauvegarder l'ID du client sélectionné pour le filtrage
    this.selectedClientForFilter = this.advancedFilters.clientId;

    // Réappliquer tous les filtres
    this.applyAdvancedFilters();
  }


  // NOUVELLE MÉTHODE: Charger les agences par client pour les filtres
  /**
   * Chargement des agences par client pour les filtres
   */
  loadAgencesByClientForFilters(): void {
    if (!this.advancedFilters.clientId) {
      this.agencesFiltrees = this.agences;
      return;
    }

    this.isLoadingAgencesFiltrees = true;

    this.rapportService.getAgencesByClient(this.advancedFilters.clientId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement agences par client:', error);
          return of([]);
        }),
        finalize(() => this.isLoadingAgencesFiltrees = false)
      )
      .subscribe({
        next: (agences) => {
          this.agencesFiltrees = agences;
          console.log(`✅ ${agences.length} agences chargées pour le client ${this.advancedFilters.clientId}`);
        }
      });
  }


  // MODIFIER la méthode refreshList pour réinitialiser les filtres
  refreshList(): void {
    this.currentPage = 0;
    this.searchTerm = '';
    this.clearAllFilters(); // NOUVEAU
  }

  // MODIFIER la méthode exportToExcelComplete pour utiliser les filtres
  exportToExcelWithFilters(): void {
    if (this.prestations.length === 0) {
      this.errorHandler.showValidationError([{
        field: 'Export',
        message: 'Aucune prestation à exporter'
      }]);
      return;
    }

    this.isExporting = true;

    const exportFilters: FilterCriteria = {
      ...this.getActiveFilters(),
      page: 0,
      size: 10000
    };

    this.rapportService.exportPrestationsWithFiltersToExcel(exportFilters)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.errorHandler.showBackendError(error, 'Erreur export Excel');
          this.isExporting = false;
          return of(null);
        }),
        finalize(() => this.isExporting = false)
      )
      .subscribe({
        next: (blob: Blob | null) => {
          if (!blob) return;

          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          const dateStr = new Date().toISOString().split('T')[0];
          const filterSuffix = this.hasActiveFilters ? '_filtre' : '';

          a.href = url;
          a.download = `prestations_${dateStr}${filterSuffix}.xlsx`;
          a.click();
          window.URL.revokeObjectURL(url);

          this.errorHandler.showSuccess('Export Excel réussi', 'Succès');
        }
      });
  }


// Dans rapport.component.ts - Version respectant le format des autres composants

// ==================== MÉTHODES D'IMPRESSION ====================

// Chemin du logo (dossier public)
private logoPath = '/logo.jpeg';

/**
 * Imprime le grand tableau des prestations
 */
imprimerGrandTableau(): void {
  if (this.prestations.length === 0) {
    this.errorHandler.showValidationError([{
      field: 'Impression',
      message: 'Aucune prestation à imprimer'
    }]);
    return;
  }

  // Créer une fenêtre d'impression
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    this.errorHandler.showValidationError([{
      field: 'Impression',
      message: 'Veuillez autoriser les pop-ups pour l\'impression'
    }]);
    return;
  }

  // Générer le contenu HTML pour toutes les prestations
  const htmlContent = this.genererContenuImpressionTableau();

  // Écrire dans la fenêtre d'impression
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.focus();

  // Déclencher l'impression après le chargement
  printWindow.onload = () => {
    printWindow.print();
  };
}

/**
 * Génère le contenu HTML pour l'impression du tableau des prestations
 */
private genererContenuImpressionTableau(): string {
  // Générer les lignes du tableau
  let tableRows = '';
  
  this.prestations.forEach((prestation, index) => {
    const duree = this.calculateDaysBetween(prestation.dateDebut, prestation.dateFin);
    
    tableRows += `
      <tr>
        <td>${index + 1}</td>
        <td>${prestation.libelle || '-'}</td>
        <td>${prestation.clientNom || this.getClientName(prestation.agence) || '-'}</td>
        <td>${this.getAgenceDisplayName(prestation.agence)}</td>
        <td>${this.getSolutionDisplayName(prestation.solution)}</td>
        <td>${this.getTypePrestationDisplayName(prestation.typePrestation)}</td>
        <td>${this.formatDateShort(prestation.dateDebut)}</td>
        <td>${prestation.dateFin ? this.formatDateShort(prestation.dateFin) : '-'}</td>
        <td><span class="badge ${this.getStatusClass(prestation.statut)}">${this.getStatusLabel(prestation.statut)}</span></td>
        <td><span class="badge ${this.getPrioriteClass(prestation.priorite)}">${this.getPrioriteLabel(prestation.priorite)}</span></td>
        <td>${prestation.planificateurs || '-'}</td>
        <td>${prestation.realisateurs || '-'}</td>
        <td>${duree} j</td>
      </tr>
    `;
  });

  // Statistiques pour le résumé
  const totalPrestations = this.prestations.length;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Impression - Liste des Planifications</title>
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
          <h1>Liste des prestations</h1>
          <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          <p class="print-summary">Total: ${totalPrestations} Planification(s)</p>
        </div>
        
      
        
        <!-- Tableau principal -->
        <table class="print-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Description</th>
              <th>Client</th>
              <th>Agence</th>
              <th>Solution</th>
              <th>Type</th>
              <th>Début</th>
              <th>Fin</th>
              <th>Statut</th>
              <th>Priorité</th>
              <th>Planificateurs</th>
              <th>Réalisateurs</th>
              <th>Durée</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
        
       
        
        <div class="signature-section">
          <div class="row">
            <div class="col-6">
              <p class="mb-5">Fait à ____________________, le ________________</p>
            </div>
            <div class="col-6 text-end">
              <p>Cachet et signature</p>
              <div class="signature-placeholder"></div>
            </div>
          </div>
        </div>
        
        <div class="print-footer">
          <div class="footer-left">
            <img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'">
            <span class="footer-text">Document officiel</span>
          </div>
          <div class="footer-center">
            <p>Généré le ${new Date().toLocaleDateString('fr-FR')} par le système de gestion</p>
          </div>
          <div class="footer-right">
            <p class="page-count">Page 1 / 1</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}

/**
 * Retourne les styles CSS pour l'impression (même format que filiale)
 */
private getStylesImpression(): string {
  return `
    body {
      font-family: 'Arial', sans-serif;
      margin: 0;
      padding: 20px;
      color: #333;
      line-height: 1.5;
      background: white;
    }
    
    .print-container {
      max-width: 1400px;
      margin: 0 auto;
      position: relative;
    }
    
    /* Styles pour le logo et l'en-tête (même que filiale) */
    .header-with-logo {
      display: flex;
      align-items: center;
      gap: 20px;
      margin-bottom: 20px;
      padding: 10px;
      background: linear-gradient(to right, #f8f9fa, #ffffff);
      border-radius: 8px;
      border: 1px solid #e9ecef;
    }
    
    .company-logo {
      max-height: 80px;
      max-width: 200px;
      object-fit: contain;
      border-right: 2px solid #007bff;
      padding-right: 20px;
    }
    
    .company-info {
      flex: 1;
      text-align: left;
    }
    
    .company-info h2 {
      margin: 0 0 5px 0;
      color: #333;
      font-size: 18px;
      font-weight: bold;
    }
    
    .company-info p {
      margin: 2px 0;
      color: #666;
      font-size: 11px;
    }
    
    .header-separator {
      border: none;
      height: 2px;
      background: linear-gradient(to right, transparent, #007bff, transparent);
      margin: 15px 0;
    }
    
    .print-header {
      text-align: center;
      margin-bottom: 30px;
      padding-bottom: 20px;
    }
    
    .print-header h1 {
      margin: 10px 0 5px;
      color: #007bff;
      font-size: 24px;
    }
    
    .print-date {
      margin: 5px 0 0;
      color: #666;
      font-size: 12px;
    }
    
    .print-summary {
      margin: 10px 0 0;
      font-weight: bold;
      color: #28a745;
      font-size: 16px;
    }
    
    /* Styles pour le tableau (même que filiale) */
    .print-table {
      width: 100%;
      border-collapse: collapse;
      margin: 20px 0;
      font-size: 12px;
    }
    
    .print-table th {
      background-color: #007bff;
      color: white;
      padding: 8px 10px;
      text-align: left;
      font-weight: bold;
      border: 1px solid #0056b3;
    }
    
    .print-table td {
      padding: 6px 8px;
      border: 1px solid #ddd;
    }
    
    .print-table tr:nth-child(even) {
      background-color: #f9f9f9;
    }
    
    /* Styles pour les badges (adaptés de filiale) */
    .badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: normal;
    }
    
    .badge-success {
      background-color: #28a745;
      color: white;
    }
    
    .badge-warning {
      background-color: #ffc107;
      color: #333;
    }
    
    .badge-danger {
      background-color: #dc3545;
      color: white;
    }
    
    .badge-info {
      background-color: #17a2b8;
      color: white;
    }
    
    /* Styles pour les statuts */
    .status-badge.en-cours {
      background-color: #2196F3;
      color: white;
    }
    
    .status-badge.realise {
      background-color: #28a745;
      color: white;
    }
    
    .status-badge.non-realise {
      background-color: #ffc107;
      color: #333;
    }
    
    .status-badge.validee {
      background-color: #6f42c1;
      color: white;
    }
    
    /* Styles pour les priorités */
    .badge.bg-danger {
      background-color: #dc3545 !important;
    }
    
    .badge.bg-info {
      background-color: #17a2b8 !important;
    }
    
    .badge.bg-secondary {
      background-color: #6c757d !important;
    }
    
    /* Styles pour les filtres (même que filiale) */
    .filters-summary {
      background-color: #f5f5f5;
      padding: 15px;
      border-radius: 5px;
      margin-bottom: 20px;
      border-left: 4px solid #17a2b8;
    }
    
    .filters-summary h3 {
      margin-top: 0;
      margin-bottom: 10px;
      font-size: 16px;
      color: #333;
    }
    
    .filters-summary ul {
      margin: 0;
      padding-left: 20px;
      color: #666;
      font-size: 13px;
    }
    
    /* Styles pour le filigrane (même que filiale) */
    .watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-45deg);
      opacity: 0.1;
      font-size: 80px;
      font-weight: bold;
      color: #666;
      z-index: 1000;
      pointer-events: none;
      white-space: nowrap;
    }
    
    /* Styles pour le cachet (même que filiale) */
    .official-stamp {
      position: absolute;
      bottom: 150px;
      right: 100px;
      width: 150px;
      height: 150px;
      border: 3px solid #dc3545;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      transform: rotate(-15deg);
      opacity: 0.7;
    }
    
    .stamp-text {
      color: #dc3545;
      font-size: 18px;
      font-weight: bold;
      text-transform: uppercase;
      transform: rotate(15deg);
    }
    
    /* Styles pour la signature (même que filiale) */
    .signature-section {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 2px dashed #ccc;
    }
    
    .signature-placeholder {
      width: 200px;
      height: 50px;
      border-bottom: 2px solid #000;
      margin-left: auto;
    }
    
    /* Styles pour le pied de page (même que filiale) */
    .print-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 40px;
      padding-top: 10px;
      border-top: 2px solid #ddd;
    }
    
    .footer-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    
    .footer-logo {
      max-height: 30px;
      max-width: 80px;
      object-fit: contain;
    }
    
    .footer-text {
      font-size: 10px;
      color: #666;
      font-style: italic;
    }
    
    .footer-center {
      font-size: 10px;
      color: #999;
    }
    
    .footer-right {
      font-size: 10px;
      color: #999;
    }
    
    .page-count {
      margin: 5px 0 0;
    }
    
    .row {
      display: flex;
      margin: 0 -15px;
    }
    
    .col-6 {
      flex: 0 0 50%;
      padding: 0 15px;
    }
    
    @media print {
      body {
        padding: 0;
      }
      
      .print-header h1 {
        color: black;
      }
      
      .print-table th {
        background-color: #f0f0f0 !important;
        color: black !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      
      .badge, .official-stamp, .watermark {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      
      .header-with-logo {
        background: none !important;
        border: 1px solid #ddd;
      }
    }
  `;
}

// ==================== FIN DES MÉTHODES D'IMPRESSION ====================


}
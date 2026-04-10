import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators, FormControl, ValidatorFn, ValidationErrors, AbstractControl } from '@angular/forms';
import { Subject, takeUntil, forkJoin, of, catchError, finalize } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';

import { ClientService } from '../../Service/client.service';
import { FilialeService } from '../../Service/filiale.service';
import { AuthService } from '../Auth/auth.service';
import { PrestationService, ApiResponse as PrestationApiResponse } from '../../Service/prestation.service';

import {
  Client,
  Solution,
  ClientDetails,
  Page,
  PaginationParams,
  Repondant,
  UserIntervenant,
  ClientSolution,
  ClientSolutionRequest
} from '../../Model/client';
import { Agence, AgenceRequest, Ville } from '../../Model/agence';
import { ApiResponse, Filiale } from '../../Model/filial';
import { Prestation, PrestationPanierItem, PrestationMultipleRequest } from '../../Model/prestation';
import { TypePrestation } from '../../Model/type';

@Component({
  selector: 'app-client',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './client.component.html',
  styleUrls: ['./client.component.css']
})
export class ClientComponent implements OnInit, OnDestroy {

  // ============ VARIABLES PRINCIPALES ============
  allClients: Client[] = [];
  showAddForm = false;
  isEditing = false;
  currentClientId: string | null = null;
  searchTerm = '';
  clients: Client[] = [];
  filteredClients: Client[] = [];
  filiales: Filiale[] = [];
  loading = false;
  saving = false;
  loadingFiliales = false;

  // ============ PAGINATION FRONT-END ============
  currentPage = 0;
  pageSize = 10;
  pageSizeOptions = [5, 10, 20, 50];
  totalPages = 0;
  totalElements = 0;
  paginatedClients: Client[] = [];
  startIndex = 0;
  endIndex = 0;

  // ============ PANEL DÉTAILS ============
  showDetailsPanel = false;
  clientDetails: ClientDetails | null = null;
  loadingDetails = false;
  activeTab: 'agences' | 'solutions' | 'support' | 'repondants' | 'informations' | 'planification' = 'agences';

  // ============ AGENCES ============
  agences: Agence[] = [];
  showAgenceForm = false;
  editingAgence = false;
  currentAgenceId: string | null = null;
  agenceForm: FormGroup;
  loadingAgences = false;
  savingAgence = false;

  // ============ INTERVENANTS ============
  showIntervenantModal = false;
  loadingSupportUsers = false;
  intervenantErrorMessage = '';
  intervenantSuccessMessage = '';

  // ============ SOLUTIONS ============
  solutions: Solution[] = [];
  clientSolutions: ClientSolution[] = [];
  showClientSolutionForm = false;
  editingClientSolution = false;
  currentClientSolutionId: string | null = null;
  clientSolutionForm: FormGroup;
  loadingClientSolutions = false;
  savingClientSolution = false;

  // ============ RÉPONDANTS ============
  repondants: Repondant[] = [];
  showRepondantForm = false;
  editingRepondant = false;
  currentRepondantId: string | null = null;
  repondantForm: FormGroup;
  loadingRepondants = false;
  savingRepondant = false;

  // ============ VILLES ============
  villes: Ville[] = [];
  loadingVilles = false;

  // ============ INTERVENANTS SUPPORT ============
  intervenants: UserIntervenant[] = [];
  allSupportUsers: UserIntervenant[] = [];
  filteredSupportUsers: UserIntervenant[] = [];
  selectedIntervenants: string[] = [];
  loadingIntervenants = false;
  savingIntervenants = false;
  showIntervenantForm = false;

  // ============ FORMULAIRES ============
  clientForm: FormGroup;
  intervenantsControl: FormControl;

  // ============ MODAL CONFIRMATION ============
  showConfirmModal = false;
  confirmModalData: {
    title: string;
    message: string;
    type: 'warning' | 'danger';
    details?: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel?: () => void;
  } | null = null;

  // ============ VARIABLES PLANIFICATION ============
  prestations: Prestation[] = [];
  showPrestationForm = false;
  prestationForm: FormGroup;
  panier: PrestationPanierItem[] = [];
  formPanierItem: any = {
    agenceId: '',
    solutionId: '',
    dateDebut: '',
    dateFin: ''
  };
  typePrestations: TypePrestation[] = [];
  isLoadingTypes = false;
  loadingPrestations = false;
  isCreatingPrestation = false;
  selectedClientSolutions: any[] = [];
  filteredPrestationAgences: Agence[] = [];
  filteredPrestationSolutions: Solution[] = [];
  isRapportAvailable = false;
  isPrestationValidated = false;

  // ============ DÉTAIL PRESTATION ============
  showPrestationDetailModal = false;
  selectedPrestationForDetail: Prestation | null = null;
  prestationActiveTab: 'details' | 'rapports' | 'remarques' = 'details';
  prestationRapports: any[] = [];
  isLoadingRapports = false;
  prestationRemarques: any[] = [];
  isLoadingRemarques = false;

  // ============ RAPPORTS ============
  rapportForm: FormGroup;
  showRapportModal = false;
  selectedRapportFile: File | null = null;
  isLoadingRapportSubmit = false;
  typesRapport: any[] = [];
  isLoadingTypesRapport = false;

  // ============ REMARQUES ============
  remarqueForm: FormGroup;
  showRemarqueModal = false;
  isEditingRemarque = false;
  currentRemarqueId: string | null = null;
  isLoadingRemarqueSubmit = false;

  // ============ UTILITAIRES ============
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();
  selectedClient: Client | null = null;
  maxDate: string;

  // ============ CONSTRUCTEUR ============
  constructor(
    private fb: FormBuilder,
    private clientService: ClientService,
    private filialeService: FilialeService,
    public authService: AuthService,
    private router: Router,
    private prestationService: PrestationService
  ) {
    // Formulaire client
    this.clientForm = this.fb.group({
      nom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(300)]],
      telephone: ['', [Validators.required, Validators.pattern(/^[\+]?[0-9\s\-\(\)]{8,}$/)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(50)]],
      filialePublicId: ['', [Validators.required]],
      centralise: [false],
      nbreAgence: [0, [Validators.min(0)]],
      status: ['DISPONIBLE'],
      actif: [true]
    });

    // Formulaire agence
    this.agenceForm = this.fb.group({
      nom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(300)]],
      telephone: ['', [Validators.required, this.multiplePhoneNumbersValidator()]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(50)]],
      siege: [false],
      villePublicId: ['', [Validators.required]],
      dateCreationAgence: ['', [Validators.required]]
    });

    // Formulaire solution client
    this.clientSolutionForm = this.fb.group({
      solutionPublicId: ['', [Validators.required]],
      dateClientSolution: ['']
    });

    // Formulaire répondant
    this.repondantForm = this.fb.group({
      nom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      prenom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      telephone: ['', [Validators.required, Validators.pattern(/^[\+]?[0-9\s\-\(\)]{8,}$/)]],
      posteOccupe: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(50)]],
      actif: [true]
    });

    this.intervenantsControl = new FormControl([]);

    // Formulaire prestation
    this.prestationForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(300)]],
      typePrestationId: ['', Validators.required],
      versionSolution: [''],
      priorite: ['NON_URGENT'],
      planificateurs: [''],
      realisateurs: ['']
    });

    // Formulaire rapport
    this.rapportForm = this.fb.group({
      typeRapportId: ['', Validators.required],
      fichier: [null, Validators.required],
      titre: ['', Validators.maxLength(200)],
      description: ['', Validators.maxLength(500)]
    });

    // Formulaire remarque
    this.remarqueForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.maxLength(200)]],
      date: [this.formatDateForInput(new Date()), Validators.required],
      commentaire: ['', Validators.maxLength(500)]
    });

    this.maxDate = new Date().toISOString().split('T')[0];
  }

  // ============ GETTERS ============
  get f() { return this.clientForm.controls; }
  get af() { return this.agenceForm.controls; }
  get csf() { return this.clientSolutionForm.controls; }
  get rf() { return this.repondantForm.controls; }
  get pf() { return this.prestationForm.controls; }
  get rpf() { return this.rapportForm.controls; }
  get rmf() { return this.remarqueForm.controls; }

  // ============ NGONINIT / NGDESTROY ============
  ngOnInit(): void {
    this.loadAllClients();
    this.loadFiliales();
    this.loadVilles();
    this.loadAllSupportUsers();
    this.loadAllSolutions();
    this.loadTypePrestations();
    this.loadTypesRapport();

    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      this.performFrontEndSearch(searchTerm);
    });

    this.prestationService.panier$
      .pipe(takeUntil(this.destroy$))
      .subscribe(panier => {
        this.panier = panier;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ============ MÉTHODES DE VALIDATION ============

  multiplePhoneNumbersValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = control.value;
      
      if (!value) {
        return null;
      }
      
      const phoneNumbers: string[] = value.split('/').map((num: string) => num.trim());
      const validNumbers: string[] = phoneNumbers.filter((num: string) => num.length > 0);
      
      if (validNumbers.length === 0) {
        return { 'required': true };
      }
      
      const phoneRegex = /^[\+]?[\d\s\-\(\)]{8,}$/;
      
      for (const phone of validNumbers) {
        if (!phoneRegex.test(phone)) {
          return { 'pattern': true };
        }
      }
      
      return null;
    };
  }

  // ============ MÉTHODES SWEETALERT ============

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

  // ============ MÉTHODES DE CHARGEMENT PRINCIPALES ============

  loadAllClients(): void {
    this.loading = true;

    this.clientService.getAllClients()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'Erreur chargement clients');
          if (error.status === 401) {
            this.handleAuthError('Session expirée');
          }
          this.loading = false;
          return of([]);
        }),
        finalize(() => this.loading = false)
      )
      .subscribe({
        next: (clients: Client[]) => {
          this.allClients = clients;
          this.performFrontEndSearch(this.searchTerm);
        }
      });
  }

  loadClients(): void {
    this.loadAllClients();
  }

  loadFiliales(): void {
    this.loadingFiliales = true;

    this.filialeService.getAllFiliales()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement filiales:', error);
          this.showBackendError(error, 'Erreur chargement filiales');
          if (error.status === 401) {
            this.handleAuthError('Session expirée');
          }
          this.filiales = [];
          return of(null);
        }),
        finalize(() => this.loadingFiliales = false)
      )
      .subscribe({
        next: (response: any | null) => {
          if (!response) return;

          if (response?.code === 200) {
            if (response.data?.content && Array.isArray(response.data.content)) {
              this.filiales = response.data.content;
            } else if (Array.isArray(response.data)) {
              this.filiales = response.data;
            } else if (Array.isArray(response)) {
              this.filiales = response;
            } else {
              this.filiales = [];
            }

            this.filiales.sort((a, b) => a.nom.localeCompare(b.nom));

            if (this.isCE()) {
              const userFilialeNom = this.authService.getUserFilialeNom();
              if (userFilialeNom && userFilialeNom !== 'ALL') {
                this.filiales = this.filiales.filter(f => f.nom === userFilialeNom);
              }
            } else if (this.isLimitedUser()) {
              this.filiales = [];
            }
          } else {
            this.filiales = [];
          }
        }
      });
  }

  loadVilles(): void {
    this.loadingVilles = true;
    this.clientService.getAllVilles()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement villes:', error);
          this.showBackendError(error, 'Erreur chargement villes');
          return of([]);
        }),
        finalize(() => this.loadingVilles = false)
      )
      .subscribe({
        next: (villes: Ville[]) => {
          this.villes = villes;
        }
      });
  }

  loadAllSolutions(): void {
    this.clientService.getAllSolutions()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement solutions:', error);
          this.showBackendError(error, 'Erreur chargement solutions');
          return of([]);
        })
      )
      .subscribe({
        next: (solutions: Solution[]) => {
          this.solutions = solutions;
        }
      });
  }

  loadAllSupportUsers(): void {
    this.clientService.getAllSupportUsers()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement utilisateurs support:', error);
          this.showBackendError(error, 'Erreur chargement utilisateurs support');
          this.allSupportUsers = [];
          this.filteredSupportUsers = [];
          return of([]);
        })
      )
      .subscribe({
        next: (users: UserIntervenant[]) => {
          this.allSupportUsers = users;
          if (this.selectedClient?.filiale?.publicId) {
            this.filterSupportUsersByFiliale(this.selectedClient.filiale.publicId);
          } else {
            this.filteredSupportUsers = [...this.allSupportUsers];
          }
        }
      });
  }

  // ============ RECHERCHE FRONT-END ============

  onSearchInput(): void {
    this.searchSubject.next(this.searchTerm);
  }

  private performFrontEndSearch(searchTerm: string): void {
    if (!searchTerm || searchTerm.trim() === '') {
      this.clients = [...this.allClients];
      this.filteredClients = [...this.allClients];
      this.totalElements = this.allClients.length;
      this.totalPages = Math.ceil(this.totalElements / this.pageSize);
      this.currentPage = 0;
      this.updatePagination();
      return;
    }

    const searchLower = searchTerm.toLowerCase().trim();
    const filteredClients = this.allClients.filter(client =>
      client.nom?.toLowerCase().includes(searchLower) ||
      client.email?.toLowerCase().includes(searchLower) ||
      client.telephone?.toLowerCase().includes(searchLower) ||
      client.filiale?.nom?.toLowerCase().includes(searchLower)
    );

    this.clients = filteredClients;
    this.filteredClients = filteredClients;
    this.totalElements = filteredClients.length;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);

    if (this.currentPage >= this.totalPages && this.totalPages > 0) {
      this.currentPage = 0;
    }

    this.updatePagination();

    if (filteredClients.length === 0 && searchTerm.trim() !== '') {
      this.showInfo(`Aucun client trouvé pour "${searchTerm}"`, 'Recherche');
    }
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.currentPage = 0;
    this.performFrontEndSearch('');
  }

  refreshList(): void {
    this.searchTerm = '';
    this.currentPage = 0;
    this.loadAllClients();
  }

  searchClients(): void {
    this.onSearchInput();
  }

  private performLocalSearch(): void {
    this.performFrontEndSearch(this.searchTerm);
  }

  private resetSearch(): void {
    this.clearSearch();
  }

  // ============ MÉTHODES DE PAGINATION FRONT-END ============

  private updatePagination(): void {
    const start = this.currentPage * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedClients = this.clients.slice(start, end);
    this.startIndex = start + 1;
    this.endIndex = Math.min(end, this.totalElements);
  }

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);
    this.updatePagination();
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages) {
      this.currentPage = page;
      this.updatePagination();
    }
  }

  goToPageSafe(page: number | string): void {
    if (typeof page === 'number') {
      this.goToPage(page);
    }
  }

  goToFirstPage(): void {
    this.goToPage(0);
  }

  goToLastPage(): void {
    this.goToPage(this.totalPages - 1);
  }

  goToPreviousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  goToNextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  getPages(): (number | string)[] {
    const pages: (number | string)[] = [];
    const maxPagesToShow = 5;

    if (this.totalPages <= maxPagesToShow) {
      for (let i = 0; i < this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      let start = Math.max(0, this.currentPage - 2);
      let end = Math.min(this.totalPages - 1, start + maxPagesToShow - 1);

      if (end - start + 1 < maxPagesToShow) {
        start = Math.max(0, end - maxPagesToShow + 1);
      }

      if (start > 0) {
        pages.push(0);
        if (start > 1) pages.push('...');
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < this.totalPages - 1) {
        if (end < this.totalPages - 2) pages.push('...');
        pages.push(this.totalPages - 1);
      }
    }

    return pages;
  }

  getDisplayPageNumber(page: number | string): string {
    if (typeof page === 'number') {
      return (page + 1).toString();
    }
    return page;
  }

  getCurrentDisplayPage(): number {
    return this.currentPage + 1;
  }

  private handlePaginatedResponse(page: Page<Client>): void {
    this.allClients = page.content || [];
    this.clients = [...this.allClients];
    this.filteredClients = [...this.allClients];
    this.totalElements = page.totalElements || 0;
    this.totalPages = page.totalPages || 0;
    this.currentPage = page.number || 0;
    this.pageSize = page.size || 10;
    this.updatePaginationIndices();
  }

  private resetPagination(): void {
    this.clients = [];
    this.filteredClients = [];
    this.totalElements = 0;
    this.totalPages = 0;
    this.currentPage = 0;
    this.paginatedClients = [];
    this.startIndex = 0;
    this.endIndex = 0;
  }

  private updatePaginationIndices(): void {
    this.startIndex = (this.currentPage * this.pageSize);
    this.endIndex = Math.min(this.startIndex + this.pageSize, this.totalElements);
    this.paginatedClients = this.clients;
  }

  // ============ MÉTHODES PANEL DÉTAILS ============

  openDetailsPanel(client: Client): void {
    if (this.isLimitedUser()) {
      const userFilialeId = this.getUserFilialeId();
      if (userFilialeId && client.filiale?.publicId !== userFilialeId) {
        this.showValidationError('Vous n\'avez pas accès à ce client');
        return;
      }
    }

    this.selectedClient = client;
    this.loadingDetails = true;
    this.showDetailsPanel = true;
    this.activeTab = 'agences';

    this.loadClientAgences(client.publicId);
    this.loadClientSolutionsByClient(client.publicId);
    this.loadClientRepondants(client.publicId);
    this.loadIntervenantsByClient(client.publicId);
    this.loadClientDetails(client.publicId);
    this.loadAllSupportUsers();
    this.loadPrestationsByClient();
  }

  loadClientAgences(clientPublicId: string): void {
    this.loadingAgences = true;
    this.clientService.getAgencesByClientWithoutPagination(clientPublicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement agences:', error);
          this.showBackendError(error, 'Erreur chargement agences');
          if (error.status === 401) {
            this.handleAuthError('Session expirée');
          }
          return of([]);
        }),
        finalize(() => this.loadingAgences = false)
      )
      .subscribe({
        next: (agences: Agence[]) => {
          this.agences = agences;
        }
      });
  }

  loadClientSolutionsByClient(clientPublicId: string): void {
    this.loadingClientSolutions = true;
    this.clientService.getClientSolutionsByClient(clientPublicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement ClientSolutions:', error);
          this.showBackendError(error, 'Erreur chargement solutions client');
          return of([]);
        }),
        finalize(() => this.loadingClientSolutions = false)
      )
      .subscribe({
        next: (clientSolutions: ClientSolution[]) => {
          this.clientSolutions = clientSolutions;
        }
      });
  }

  loadClientRepondants(clientPublicId: string): void {
    this.loadingRepondants = true;
    this.clientService.getRepondantsByClient(clientPublicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement répondants:', error);
          this.showBackendError(error, 'Erreur chargement répondants');
          if (error.status === 401) {
            this.handleAuthError('Session expirée');
          }
          return of([]);
        }),
        finalize(() => this.loadingRepondants = false)
      )
      .subscribe({
        next: (repondants: Repondant[]) => {
          this.repondants = repondants;
        }
      });
  }

  loadClientDetails(publicId: string): void {
    this.clientService.getClientDetails(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement détails:', error);
          if (error.status === 401) {
            this.handleAuthError('Session expirée');
          } else if (error.status === 403) {
            this.showValidationError('Accès refusé à ce client');
            this.closeDetailsPanel();
          } else {
            this.showBackendError(error, 'Erreur chargement détails');
          }

          this.clientDetails = {
            client: this.selectedClient!,
            agences: this.agences,
            clientSolutions: this.clientSolutions,
            solutions: this.solutions,
            repondants: this.repondants,
            intervenants: this.intervenants
          };
          this.loadingDetails = false;
          return of(null);
        }),
        finalize(() => this.loadingDetails = false)
      )
      .subscribe({
        next: (response: ClientDetails | null) => {
          if (response) {
            this.clientDetails = response;
            this.repondants = response.repondants || [];
            this.intervenants = response.intervenants || [];
          } else {
            this.clientDetails = {
              client: this.selectedClient!,
              agences: this.agences,
              clientSolutions: this.clientSolutions,
              solutions: this.solutions,
              repondants: this.repondants,
              intervenants: this.intervenants
            };
          }
        }
      });
  }

  loadIntervenantsByClient(clientPublicId: string): void {
    this.loadingIntervenants = true;
    this.clientService.getIntervenantsByClient(clientPublicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement intervenants:', error);
          this.showBackendError(error, 'Erreur chargement intervenants');
          return of([]);
        }),
        finalize(() => this.loadingIntervenants = false)
      )
      .subscribe({
        next: (intervenants: UserIntervenant[]) => {
          this.intervenants = intervenants.sort((a, b) =>
            (a.fullName || '').localeCompare(b.fullName || '')
          );
          this.selectedIntervenants = intervenants.map(i => i.fullName).filter(name => name);
          this.intervenantsControl.setValue(this.selectedIntervenants);
        }
      });
  }

  filterSupportUsersByFiliale(clientFilialeId: string): void {
    if (!clientFilialeId || this.allSupportUsers.length === 0) {
      this.filteredSupportUsers = [...this.allSupportUsers];
      return;
    }

    const clientFiliale = this.filiales.find(f => f.publicId === clientFilialeId);
    if (!clientFiliale) {
      this.filteredSupportUsers = [...this.allSupportUsers];
      return;
    }

    const clientFilialeNom = clientFiliale.nom;
    const clientFilialePublicId = clientFiliale.publicId;

    this.filteredSupportUsers = this.allSupportUsers.filter(user => {
      const userFiliale = user.filiale;
      if (!userFiliale) return false;

      if (typeof userFiliale === 'string') {
        if (userFiliale === clientFilialeNom) return true;
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userFiliale)) {
          return userFiliale === clientFilialePublicId;
        }
      }

      if (typeof userFiliale === 'object' && userFiliale !== null) {
        if (userFiliale.nom === clientFilialeNom) return true;
        if (userFiliale.publicId === clientFilialePublicId) return true;
      }

      return false;
    });
  }

  closeDetailsPanel(): void {
    this.showDetailsPanel = false;
    this.selectedClient = null;
    this.clientDetails = null;
    this.agences = [];
    this.clientSolutions = [];
    this.repondants = [];
    this.intervenants = [];
    this.showIntervenantModal = false;
    this.selectedIntervenants = [];
    this.prestations = [];
    this.showPrestationForm = false;
    this.panier = [];
    this.showAgenceForm = false;
    this.showClientSolutionForm = false;
    this.showRepondantForm = false;
    this.showIntervenantForm = false;
    this.editingAgence = false;
    this.editingClientSolution = false;
    this.editingRepondant = false;
    this.currentAgenceId = null;
    this.currentClientSolutionId = null;
    this.currentRepondantId = null;
    this.agenceForm.reset({ siege: false });
    this.clientSolutionForm.reset();
    this.repondantForm.reset({ actif: true });
    this.intervenantsControl.reset([]);
    this.prestationForm.reset();
    this.viderPanier();
    this.activeTab = 'agences';
  }

  setActiveTab(tab: 'agences' | 'solutions' | 'support' | 'repondants' | 'informations' | 'planification'): void {
    this.activeTab = tab;
    this.showAgenceForm = false;
    this.showClientSolutionForm = false;
    this.showRepondantForm = false;
    this.showIntervenantForm = false;
    this.showPrestationForm = false;
    if (tab === 'planification' && this.selectedClient) {
      this.loadPrestationsByClient();
    }
  }

  // ============ MÉTHODES INTERVENANTS ============

  openIntervenantModal(): void {
    if (!this.selectedClient) {
      this.showValidationError('Aucun client sélectionné');
      return;
    }

    this.showIntervenantModal = true;
    this.loadingSupportUsers = true;
    this.intervenantErrorMessage = '';
    this.intervenantSuccessMessage = '';
    this.selectedIntervenants = this.intervenants.map(i => i.fullName).filter(name => name);

    this.clientService.getAllSupportUsers()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur chargement utilisateurs support:', error);
          this.showBackendError(error, 'Erreur chargement utilisateurs support');
          this.intervenantErrorMessage = 'Erreur lors du chargement des utilisateurs';
          return of([]);
        }),
        finalize(() => this.loadingSupportUsers = false)
      )
      .subscribe({
        next: (users: UserIntervenant[]) => {
          this.allSupportUsers = users;
          if (this.selectedClient?.filiale?.publicId) {
            this.filterSupportUsersByFiliale(this.selectedClient.filiale.publicId);
          } else {
            this.filteredSupportUsers = [...this.allSupportUsers];
          }
        }
      });
  }

  closeIntervenantModal(): void {
    this.showIntervenantModal = false;
    this.selectedIntervenants = [];
    this.intervenantErrorMessage = '';
    this.intervenantSuccessMessage = '';
  }

  isIntervenantSelected(user: UserIntervenant): boolean {
    return this.selectedIntervenants.includes(user.fullName);
  }

  toggleIntervenantSelection(user: UserIntervenant): void {
    const index = this.selectedIntervenants.indexOf(user.fullName);
    if (index === -1) {
      this.selectedIntervenants.push(user.fullName);
    } else {
      this.selectedIntervenants.splice(index, 1);
    }
  }

  removeIntervenantSelection(fullName: string): void {
    const index = this.selectedIntervenants.indexOf(fullName);
    if (index > -1) {
      this.selectedIntervenants.splice(index, 1);
    }
  }

  getIntervenantByName(fullName: string): UserIntervenant | undefined {
    return this.allSupportUsers.find(u => u.fullName === fullName);
  }

  getIntervenantEmail(fullName: string): string {
    if (!fullName) return '';
    const user = this.allSupportUsers.find(u => u.fullName === fullName);
    return user?.email || '';
  }

  getIntervenantRole(fullName: string): string {
    if (!fullName) return 'N/A';
    const user = this.allSupportUsers.find(u => u.fullName === fullName);
    return user?.role ? this.getRoleDisplay(user.role) : 'N/A';
  }

  saveIntervenants(): void {
    if (!this.selectedClient || this.selectedIntervenants.length === 0) {
      this.showValidationError('Veuillez sélectionner au moins un intervenant');
      return;
    }

    this.savingIntervenants = true;

    this.clientService.saveIntervenantsToClient(this.selectedClient.publicId, this.selectedIntervenants)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur sauvegarde intervenants:', error);
          this.showBackendError(error, 'Erreur sauvegarde intervenants');
          this.savingIntervenants = false;
          return of(null);
        }),
        finalize(() => this.savingIntervenants = false)
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          if (!response) return;
          if (response.code === 200 || response.code === 201) {
            this.showSuccess('Intervenants enregistrés avec succès', 'Succès');
            this.loadIntervenantsByClient(this.selectedClient!.publicId);
            this.selectedIntervenants = [];
            this.intervenantsControl.setValue([]);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de l\'enregistrement'
            }, 'Erreur');
          }
        }
      });
  }

  saveIntervenantsModal(): void {
    if (!this.selectedClient || this.selectedIntervenants.length === 0) {
      this.intervenantErrorMessage = 'Veuillez sélectionner au moins un intervenant';
      return;
    }

    this.savingIntervenants = true;
    this.intervenantErrorMessage = '';
    this.intervenantSuccessMessage = '';

    this.clientService.saveIntervenantsToClient(this.selectedClient.publicId, this.selectedIntervenants)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur sauvegarde intervenants:', error);
          this.showBackendError(error, 'Erreur sauvegarde intervenants');
          this.intervenantErrorMessage = error.message || 'Erreur lors de l\'enregistrement';
          this.savingIntervenants = false;
          return of(null);
        }),
        finalize(() => this.savingIntervenants = false)
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          if (!response) return;
          if (response.code === 200 || response.code === 201) {
            this.intervenantSuccessMessage = 'Intervenants enregistrés avec succès';
            this.showSuccess('Intervenants enregistrés avec succès', 'Succès');
            this.loadIntervenantsByClient(this.selectedClient!.publicId);
            setTimeout(() => {
              this.closeIntervenantModal();
            }, 1500);
          } else {
            this.intervenantErrorMessage = response.description || 'Erreur lors de l\'enregistrement';
          }
        }
      });
  }

  // ============ MÉTHODES CLIENT ============

  showAddClient(): void {
    if (!this.canCreateClient()) {
      this.showValidationError('Vous n\'avez pas la permission de créer un client');
      return;
    }

    this.showAddForm = true;
    this.isEditing = false;
    this.currentClientId = null;
    this.clientForm.reset({
      centralise: false,
      nbreAgence: 0,
      status: 'DISPONIBLE',
      actif: true
    });

    if (this.authService.getUserRole() === 'CE') {
      const userFilialeNom = this.authService.getUserFilialeNom();
      const userFiliale = this.filiales.find(f => f.nom === userFilialeNom);
      if (userFiliale) {
        this.clientForm.patchValue({
          filialePublicId: userFiliale.publicId
        });
      }
    } else if (this.filiales.length > 0) {
      this.clientForm.patchValue({
        filialePublicId: this.filiales[0].publicId
      });
    }
  }

  editClient(client: Client): void {
    if (!this.canModifyClient(client)) {
      this.showValidationError('Vous n\'avez pas la permission de modifier ce client');
      return;
    }

    this.showAddForm = true;
    this.isEditing = true;
    this.currentClientId = client.publicId || '';

    let filialePublicId = '';
    if (client.filiale?.publicId) {
      filialePublicId = client.filiale.publicId;
      const filialeExists = this.filiales.find(f => f.publicId === filialePublicId);
      if (!filialeExists && client.filiale.nom) {
        const filialeByName = this.filiales.find(f => f.nom === client.filiale?.nom);
        if (filialeByName) {
          filialePublicId = filialeByName.publicId;
        }
      }
    } else if (client.filiale) {
      filialePublicId = client.filiale.publicId || '';
    }

    this.clientForm.patchValue({
      nom: client.nom || '',
      telephone: client.telephone || '',
      email: client.email || '',
      filialePublicId: filialePublicId,
      centralise: client.centralise || false,
      nbreAgence: client.nbreAgence || 0,
      status: client.status || 'DISPONIBLE',
      actif: client.actif !== false
    });
  }

  cancelForm(): void {
    this.showAddForm = false;
    this.isEditing = false;
    this.currentClientId = null;
    this.clientForm.reset({ centralise: false, nbreAgence: 0, status: 'DISPONIBLE' });
  }

  saveClient(): void {
    if (this.clientForm.invalid || this.clientForm.get('nom')?.value.trim() === '') {
      const errors = this.getFormValidationErrors(this.clientForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
      return;
    }

    this.saving = true;

    const formValues = this.clientForm.getRawValue();
    const filialePublicId = formValues.filialePublicId;

    if (!filialePublicId) {
      this.showValidationError('Veuillez sélectionner une filiale');
      this.saving = false;
      return;
    }

    const selectedFiliale = this.filiales.find(f => f.publicId === filialePublicId);

    if (!selectedFiliale) {
      this.showValidationError('Filiale sélectionnée invalide');
      this.saving = false;
      return;
    }

    const clientData = {
      nom: formValues.nom.trim(),
      telephone: formValues.telephone,
      email: formValues.email,
      filiale: {
        id: selectedFiliale.id,
        publicId: selectedFiliale.publicId,
        nom: selectedFiliale.nom,
        pays: selectedFiliale.pays
      },
      centralise: formValues.centralise,
      nbreAgence: formValues.nbreAgence || 0,
      status: formValues.status || 'DISPONIBLE',
      actif: formValues.actif !== false,
    };

    const saveObservable = this.isEditing && this.currentClientId
      ? this.clientService.updateClient(this.currentClientId, clientData)
      : this.clientService.createClient(clientData);

    saveObservable.pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        console.error('❌ Erreur sauvegarde:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        } else if (error.status === 403) {
          this.showValidationError('Accès refusé : vous ne pouvez pas effectuer cette action');
        } else if (error.status === 404) {
          this.showValidationError('Client non trouvé. Veuillez actualiser la page.');
        } else if (error.status === 500) {
          if (error.error?.message?.includes('Filiale not found')) {
            this.showValidationError('Erreur : La filiale n\'a pas été trouvée.');
          } else {
            this.showBackendError(error, 'Erreur serveur');
          }
        } else {
          this.showBackendError(error, 'Erreur lors de l\'opération');
        }
        this.saving = false;
        return of(null);
      }),
      finalize(() => this.saving = false)
    )
      .subscribe({
        next: (response: any | null) => {
          if (!response) return;
          const responseData = response.body || response;
          if (responseData?.code === 200 || responseData?.code === 201) {
            this.showSuccess(
              responseData.description ||
              (this.isEditing ? 'Client mis à jour avec succès' : 'Client créé avec succès'),
              'Succès'
            );
            this.loadAllClients();
            setTimeout(() => this.cancelForm(), 1500);
          } else {
            this.showBackendError({
              message: responseData?.description || responseData?.message || 'Erreur lors de l\'opération'
            }, 'Erreur métier');
          }
        }
      });
  }

  deleteClient(publicId: string, clientName?: string): void {
    if (!publicId) return;
    
    const html = clientName
      ? `Le client <strong>"${clientName}"</strong> sera définitivement supprimé.`
      : 'Ce client sera définitivement supprimé.';
    
    this.showConfirmDelete('Êtes-vous sûr ?', html).then((confirmed) => {
      if (confirmed) {
        this.executeDeleteClient(publicId, clientName);
      }
    });
  }

  private executeDeleteClient(publicId: string, clientName?: string): void {
    this.clientService.deleteClient(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'Erreur suppression client');
          return of(null);
        })
      )
      .subscribe({
        next: (response: any | null) => {
          if (!response) return;
          if (response?.code === 200) {
            this.showSuccess(
              response.description || 'Client supprimé avec succès',
              'Succès'
            );
            this.loadAllClients();
          } else {
            this.showBackendError({
              message: response?.description || 'Échec de la suppression'
            }, 'Erreur');
          }
        }
      });
  }

  // ============ MÉTHODES AGENCE ============

  showAddAgence(): void {
    this.showAgenceForm = true;
    this.editingAgence = false;
    this.currentAgenceId = null;
    this.agenceForm.reset({ siege: false });
  }

  cancelAgenceForm(): void {
    this.showAgenceForm = false;
    this.editingAgence = false;
    this.currentAgenceId = null;
    this.agenceForm.reset({ siege: false });
  }

  editAgence(agence: Agence): void {
    this.showAgenceForm = true;
    this.editingAgence = true;
    this.currentAgenceId = agence.publicId;
    let dateCreationAgence = agence.dateCreationAgence;
    this.agenceForm.patchValue({
      nom: agence.nom || '',
      telephone: agence.telephone || '',
      email: agence.email || '',
      siege: agence.siege || false,
      villePublicId: agence.ville || '',
      dateCreationAgence: dateCreationAgence || null
    });
  }

  saveAgence(): void {
    if (this.agenceForm.invalid || !this.selectedClient) {
      if (!this.selectedClient) {
        this.showValidationError('Client non sélectionné');
        return;
      }
      const errors = this.getFormValidationErrors(this.agenceForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
      return;
    }

    this.savingAgence = true;

    const formValue = this.agenceForm.value;
    let dateCreationAgence = formValue.dateCreationAgence;
    if (dateCreationAgence instanceof Date) {
      dateCreationAgence = dateCreationAgence.toISOString().split('T')[0];
    }

    const agenceData: AgenceRequest = {
      ...formValue,
      dateCreationAgence: dateCreationAgence,
      clientPublicId: this.selectedClient.publicId
    };

    const request$ = this.editingAgence && this.currentAgenceId
      ? this.clientService.updateAgence(this.currentAgenceId, agenceData)
      : this.clientService.createAgence(agenceData);

    request$.pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        console.error('Erreur agence:', error);
        this.showBackendError(error, 'Erreur lors de l\'opération');
        this.savingAgence = false;
        return of(null);
      }),
      finalize(() => this.savingAgence = false)
    )
      .subscribe({
        next: (response: ApiResponse<Agence> | null) => {
          if (!response) return;
          if (response.code === 200 || response.code === 201) {
            this.showSuccess(
              this.editingAgence ? 'Agence mise à jour avec succès' : 'Agence créée avec succès',
              'Succès'
            );
            this.loadClientAgences(this.selectedClient!.publicId);
            setTimeout(() => {
              this.cancelAgenceForm();
            }, 2000);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de l\'opération'
            }, 'Erreur métier');
          }
        }
      });
  }

  deleteAgenceFromClient(publicId: string, nom: string): void {
    if (!publicId || !this.selectedClient) return;
    if (!this.canModifyClient(this.selectedClient)) {
      this.showValidationError('Vous n\'avez pas la permission de supprimer cette agence');
      return;
    }
    
    this.showConfirmDelete('Êtes-vous sûr ?', `Êtes-vous sûr de vouloir supprimer l'agence <strong>"${nom}"</strong> ?`).then((confirmed) => {
      if (confirmed) {
        this.executeDeleteAgence(publicId);
      }
    });
  }

  private executeDeleteAgence(publicId: string): void {
    this.clientService.deleteAgence(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur suppression agence:', error);
          let errorMessage = 'Erreur lors de la suppression';
          if (error.status === 401) {
            errorMessage = 'Session expirée';
            this.handleAuthError(errorMessage);
          }
          this.showBackendError(error, errorMessage);
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<void> | null) => {
          if (!response) return;
          if (response.code === 200) {
            this.showSuccess('Agence supprimée avec succès', 'Succès');
            this.loadClientAgences(this.selectedClient!.publicId);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de la suppression'
            }, 'Erreur');
          }
        }
      });
  }

  // ============ MÉTHODES SOLUTION CLIENT ============

  showAddClientSolution(): void {
    this.showClientSolutionForm = true;
    this.editingClientSolution = false;
    this.currentClientSolutionId = null;
    this.clientSolutionForm.reset();
  }

  cancelClientSolutionForm(): void {
    this.showClientSolutionForm = false;
    this.editingClientSolution = false;
    this.currentClientSolutionId = null;
    this.clientSolutionForm.reset();
  }

  editClientSolution(clientSolution: ClientSolution): void {
    this.showClientSolutionForm = true;
    this.editingClientSolution = true;
    this.currentClientSolutionId = clientSolution.publicId;
    this.clientSolutionForm.patchValue({
      solutionPublicId: clientSolution.solution?.publicId || '',
      dateClientSolution: clientSolution.dateClientSolution || ''
    });
  }

  saveClientSolution(): void {
    if (this.clientSolutionForm.invalid || !this.selectedClient) {
      if (!this.selectedClient) {
        this.showValidationError('Client non sélectionné');
        return;
      }
      const errors = this.getFormValidationErrors(this.clientSolutionForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
      return;
    }

    this.savingClientSolution = true;

    const solutionPublicId = this.clientSolutionForm.get('solutionPublicId')?.value;
    const dateClientSolution = this.clientSolutionForm.get('dateClientSolution')?.value;
    const selectedSolution = this.solutions.find(s => s.publicId === solutionPublicId);

    if (!selectedSolution) {
      this.showValidationError('Solution non trouvée');
      this.savingClientSolution = false;
      return;
    }

    const clientSolutionData: ClientSolutionRequest = {
      dateClientSolution: dateClientSolution || new Date().toISOString().split('T')[0],
      solution: { publicId: selectedSolution.publicId },
      client: { publicId: this.selectedClient.publicId }
    };

    const request$ = this.editingClientSolution && this.currentClientSolutionId
      ? this.clientService.updateClientSolution(this.currentClientSolutionId, clientSolutionData)
      : this.clientService.createClientSolution(clientSolutionData);

    request$.pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        console.error('Erreur ClientSolution:', error);
        this.showBackendError(error, 'Erreur lors de l\'opération');
        this.savingClientSolution = false;
        return of(null);
      }),
      finalize(() => this.savingClientSolution = false)
    )
      .subscribe({
        next: (response: ApiResponse<ClientSolution> | null) => {
          if (!response) return;
          if (response.code === 200 || response.code === 201) {
            this.showSuccess(
              this.editingClientSolution ? 'Solution mise à jour avec succès' : 'Solution ajoutée avec succès',
              'Succès'
            );
            this.loadClientSolutionsByClient(this.selectedClient!.publicId);
            setTimeout(() => {
              this.cancelClientSolutionForm();
            }, 2000);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de l\'opération'
            }, 'Erreur métier');
          }
        }
      });
  }

  deleteClientSolution(publicId: string, solutionName: string): void {
    if (!publicId || !this.selectedClient) return;
    
    this.showConfirmDelete('Supprimer la solution', `Êtes-vous sûr de vouloir supprimer la solution <strong>"${solutionName}"</strong> ?`).then((confirmed) => {
      if (confirmed) {
        this.executeDeleteClientSolution(publicId, solutionName);
      }
    });
  }

  private executeDeleteClientSolution(publicId: string, solutionName: string): void {
    this.clientService.deleteClientSolution(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'Erreur suppression solution');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          if (!response) return;
          if (response.code === 200) {
            this.showSuccess(
              `La solution "${solutionName}" a été supprimée avec succès`,
              'Succès'
            );
            this.loadClientSolutionsByClient(this.selectedClient!.publicId);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de la suppression'
            }, 'Erreur');
          }
        }
      });
  }

  // ============ MÉTHODES RÉPONDANT ============

  showAddRepondant(): void {
    this.showRepondantForm = true;
    this.editingRepondant = false;
    this.currentRepondantId = null;
    this.repondantForm.reset({ actif: true });
  }

  cancelRepondantForm(): void {
    this.showRepondantForm = false;
    this.editingRepondant = false;
    this.currentRepondantId = null;
    this.repondantForm.reset({ actif: true });
  }

  editRepondant(repondant: Repondant): void {
    this.showRepondantForm = true;
    this.editingRepondant = true;
    this.currentRepondantId = repondant.publicId;
    this.repondantForm.patchValue({
      nom: repondant.nom || '',
      prenom: repondant.prenom || '',
      telephone: repondant.telephone || '',
      posteOccupe: repondant.posteOccupe || '',
      email: repondant.email || '',
      actif: repondant.actif !== false
    });
  }

  saveRepondant(): void {
    if (this.repondantForm.invalid || !this.selectedClient) {
      if (!this.selectedClient) {
        this.showValidationError('Client non sélectionné');
        return;
      }
      const errors = this.getFormValidationErrors(this.repondantForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
      return;
    }

    this.savingRepondant = true;

    const repondantData = {
      ...this.repondantForm.value,
      client: { publicId: this.selectedClient.publicId }
    };

    const request$ = this.editingRepondant && this.currentRepondantId
      ? this.clientService.updateRepondant(this.currentRepondantId, repondantData)
      : this.clientService.createRepondant(repondantData);

    request$.pipe(
      takeUntil(this.destroy$),
      catchError(error => {
        console.error('Erreur répondant:', error);
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        }
        this.showBackendError(error, 'Erreur lors de l\'opération');
        this.savingRepondant = false;
        return of(null);
      }),
      finalize(() => this.savingRepondant = false)
    )
      .subscribe({
        next: (response: ApiResponse<Repondant> | null) => {
          if (!response) return;
          if (response.code === 200 || response.code === 201) {
            this.showSuccess(
              this.editingRepondant ? 'Répondant mis à jour avec succès' : 'Répondant créé avec succès',
              'Succès'
            );
            this.loadClientRepondants(this.selectedClient!.publicId);
            setTimeout(() => {
              this.cancelRepondantForm();
            }, 2000);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de l\'opération'
            }, 'Erreur métier');
          }
        }
      });
  }

  deleteRepondant(publicId: string, nom: string, prenom: string): void {
    if (!publicId || !this.selectedClient) return;
    const fullName = `${nom} ${prenom}`.trim();
    
    this.showConfirmDelete('Confirmer la suppression', `Voulez-vous vraiment supprimer le répondant <strong>"${fullName}"</strong> ?`).then((confirmed) => {
      if (confirmed) {
        this.executeDeleteRepondant(publicId);
      }
    });
  }

  private executeDeleteRepondant(publicId: string): void {
    this.clientService.deleteRepondant(publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'Erreur suppression répondant');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<any> | null) => {
          if (!response) return;
          if (response.code === 200) {
            this.showSuccess('Répondant supprimé avec succès', 'Succès');
            this.loadClientRepondants(this.selectedClient!.publicId);
          } else {
            this.showBackendError({
              message: response.description || 'Échec de la suppression'
            }, 'Erreur');
          }
        }
      });
  }

  // ============ MÉTHODES DE PLANIFICATION ============

  loadTypePrestations(): void {
    this.isLoadingTypes = true;
    this.prestationService.getAllTypePrestations()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement types:', error);
          this.showBackendError(error, 'Erreur chargement types prestation');
          return of([]);
        }),
        finalize(() => this.isLoadingTypes = false)
      )
      .subscribe({
        next: (types: TypePrestation[]) => {
          this.typePrestations = types;
        }
      });
  }

  loadTypesRapport(): void {
    this.isLoadingTypesRapport = true;
    this.prestationService.getAllTypeRapports()
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement types rapport:', error);
          this.showBackendError(error, 'Erreur chargement types rapport');
          return of([]);
        }),
        finalize(() => this.isLoadingTypesRapport = false)
      )
      .subscribe({
        next: (types: any[]) => {
          this.typesRapport = types;
        }
      });
  }

  loadPrestationsByClient(): void {
    if (!this.selectedClient?.publicId) return;
    this.loadingPrestations = true;
    this.prestationService.getPrestationsByClient(this.selectedClient.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement prestations:', error);
          this.showBackendError(error, 'Erreur chargement prestations');
          return of([]);
        }),
        finalize(() => this.loadingPrestations = false)
      )
      .subscribe({
        next: (prestations: Prestation[]) => {
          this.prestations = prestations;
        }
      });
  }

  filterAgencesForPrestation(): void {
    if (this.selectedClient) {
      this.filteredPrestationAgences = this.agences.filter(agence =>
        agence.client?.publicId === this.selectedClient?.publicId
      );
    } else {
      this.filteredPrestationAgences = this.agences;
    }
  }

  filterSolutionsForPrestation(): void {
    if (this.selectedClient) {
      const clientSolutionIds = this.clientSolutions.map(cs => cs.solution.publicId);
      this.filteredPrestationSolutions = this.solutions.filter(solution =>
        clientSolutionIds.includes(solution.publicId)
      );
    } else {
      this.filteredPrestationSolutions = this.solutions;
    }
  }

  openPrestationForm(): void {
    if (!this.selectedClient) {
      this.showValidationError('Aucun client sélectionné');
      return;
    }
    this.prestationForm.reset({
      libelle: '',
      typePrestationId: '',
      versionSolution: '',
      priorite: 'NON_URGENT',
      planificateurs: '',
      realisateurs: ''
    });
    this.formPanierItem = {
      agenceId: '',
      solutionId: '',
      dateDebut: this.formatDateForInput(new Date()),
      dateFin: ''
    };
    this.filterAgencesForPrestation();
    this.filterSolutionsForPrestation();
    this.viderPanier();
    this.showPrestationForm = true;
  }

  closePrestationForm(): void {
    this.showPrestationForm = false;
    this.prestationForm.reset();
    this.viderPanier();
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
      agence: { publicId: agence.publicId, nom: agence.nom || 'Agence inconnue' },
      solution: { publicId: solution.publicId, nom: solution.nom || 'Solution inconnue' },
      dateDebut: this.formPanierItem.dateDebut,
      dateFin: this.formPanierItem.dateFin || undefined
    };

    this.prestationService.ajouterAuPanier(panierItem);
    this.showSuccess('Élément ajouté au panier', 'Succès');

    this.formPanierItem = {
      agenceId: '',
      solutionId: '',
      dateDebut: '',
      dateFin: ''
    };
  }

  retirerDuPanier(index: number): void {
    this.prestationService.retirerDuPanier(index);
    this.showSuccess('Élément retiré du panier', 'Succès');
  }

  viderPanier(): void {
    this.prestationService.viderPanier();
    this.showSuccess('Panier vidé', 'Succès');
  }

  enregistrerPrestations(): void {
    if (this.panier.length === 0) {
      this.showValidationError('Le panier est vide. Veuillez ajouter des éléments au panier.');
      return;
    }

    if (this.prestationForm.invalid) {
      const errors = this.getFormValidationErrors(this.prestationForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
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
      clientNom = formValue.clientNom.nom || formValue.clientNom.libelle || formValue.clientNom.raisonSociale || 'Client sans nom';
    } else if (formValue.clientNom && typeof formValue.clientNom === 'string') {
      clientNom = formValue.clientNom;
    }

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
    };

    this.isCreatingPrestation = true;

    this.prestationService.createPrestationsMultiple(request)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          this.showBackendError(error, 'Erreur création des prestations');
          this.isCreatingPrestation = false;
          return of(null);
        }),
        finalize(() => this.isCreatingPrestation = false)
      )
      .subscribe({
        next: (response: PrestationApiResponse<Prestation[]> | null) => {
          if (!response) return;
          if (response.code === 200 || response.code === 0) {
            this.showSuccess(
              `${response.data?.length || 0} prestation(s) créée(s) avec succès!`,
              'Succès'
            );
            this.viderPanier();
            this.prestationForm.reset({
              libelle: '',
              typePrestationId: '',
              versionSolution: '',
              priorite: 'NON_URGENT',
              planificateurs: '',
              realisateurs: ''
            });
            this.showPrestationForm = false;
            this.loadPrestationsByClient();
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de la création des prestations',
            }, 'Erreur métier');
          }
        }
      });
  }

  viewPrestationDetails(prestation: Prestation, event: MouseEvent): void {
    event.stopPropagation();
    this.selectedPrestationForDetail = prestation;
    this.showPrestationDetailModal = true;
    this.prestationActiveTab = 'details';
    this.loadPrestationRapports(prestation.publicId!);
    this.isPrestationValidated = prestation.statut === 'VALIDEE' || prestation.valide === true;
    this.isRapportAvailable = this.isPrestationValidated;
  }

  loadPrestationRapports(prestationId: string): void {
    this.isLoadingRapports = true;
    this.prestationService.getRapportsByPrestation(prestationId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur chargement rapports:', error);
          this.showBackendError(error, 'Erreur chargement rapports');
          return of([]);
        }),
        finalize(() => this.isLoadingRapports = false)
      )
      .subscribe({
        next: (rapports: any[]) => {
          this.prestationRapports = rapports;
        }
      });
  }

  loadPrestationRemarques(prestationId: string): void {
    this.isLoadingRemarques = true;
    setTimeout(() => {
      this.prestationRemarques = [];
      this.isLoadingRemarques = false;
    }, 500);
  }

  setPrestationActiveTab(tab: 'details' | 'rapports' | 'remarques'): void {
    this.prestationActiveTab = tab;
    if (tab === 'rapports' && this.selectedPrestationForDetail?.publicId) {
      this.loadPrestationRapports(this.selectedPrestationForDetail.publicId);
    } else if (tab === 'remarques' && this.selectedPrestationForDetail?.publicId) {
      this.loadPrestationRemarques(this.selectedPrestationForDetail.publicId);
    }
  }

  closePrestationDetailModal(): void {
    this.showPrestationDetailModal = false;
    this.selectedPrestationForDetail = null;
    this.prestationRapports = [];
    this.prestationRemarques = [];
  }

  openRapportModal(prestation: Prestation, event: MouseEvent): void {
    event.stopPropagation();
    this.selectedPrestationForDetail = prestation;
    this.rapportForm.reset({
      typeRapportId: '',
      fichier: null,
      titre: '',
      description: ''
    });
    this.selectedRapportFile = null;
    this.showRapportModal = true;
  }

  closeRapportModal(): void {
    this.showRapportModal = false;
    this.rapportForm.reset();
    this.selectedRapportFile = null;
    this.isLoadingRapportSubmit = false;
  }

  onRapportFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        this.showValidationError('Le fichier est trop volumineux (max 10MB)');
        event.target.value = '';
        return;
      }

      const allowedExtensions = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.jpg', '.jpeg', '.png'];
      const fileExtension = '.' + file.name.split('.').pop().toLowerCase();

      if (!allowedExtensions.includes(fileExtension)) {
        this.showValidationError('Format de fichier non autorisé. Formats acceptés: PDF, Word, Excel, images');
        event.target.value = '';
        return;
      }

      this.selectedRapportFile = file;
      this.rapportForm.patchValue({ fichier: file });

      if (!this.rapportForm.get('titre')?.value) {
        const defaultTitle = `Rapport - ${new Date().toLocaleDateString('fr-FR')}`;
        this.rapportForm.patchValue({ titre: defaultTitle });
      }
    }
  }

  saveRapport(): void {
    if (this.rapportForm.invalid || !this.selectedPrestationForDetail?.publicId || !this.selectedRapportFile) {
      const errors = this.getFormValidationErrors(this.rapportForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
      return;
    }

    this.isLoadingRapportSubmit = true;
    const formValue = this.rapportForm.value;

    const rapportRequest = {
      prestationPublicId: this.selectedPrestationForDetail.publicId,
      typeRapportPublicId: formValue.typeRapportId,
      file: this.selectedRapportFile,
      titre: formValue.titre || `Rapport - ${new Date().toLocaleDateString('fr-FR')}`,
      description: formValue.description || '',
      date: new Date().toISOString().split('T')[0]
    };

    this.prestationService.createRapportWithFile(rapportRequest)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur création rapport:', error);
          this.showBackendError(error, 'Erreur création rapport');
          this.isLoadingRapportSubmit = false;
          return of(null);
        }),
        finalize(() => this.isLoadingRapportSubmit = false)
      )
      .subscribe({
        next: (response) => {
          if (!response) return;
          if (response.code === 200 || response.code === 0) {
            this.showSuccess('Rapport ajouté avec succès', 'Succès');
            if (this.selectedPrestationForDetail?.publicId) {
              this.loadPrestationRapports(this.selectedPrestationForDetail.publicId);
            }
            this.closeRapportModal();
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de l\'ajout du rapport'
            }, 'Erreur');
          }
        }
      });
  }

  downloadRapport(rapport: any, event: MouseEvent): void {
    event.stopPropagation();
    if (!rapport.publicId) {
      this.showValidationError('Aucun fichier à télécharger');
      return;
    }

    this.prestationService.downloadRapportFile(rapport.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur téléchargement:', error);
          this.showBackendError(error, 'Erreur téléchargement rapport');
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
          this.showSuccess('Téléchargement commencé', 'Succès');
        }
      });
  }

  deleteRapport(rapport: any, event: MouseEvent): void {
    event.stopPropagation();
    if (!rapport.publicId) return;

    this.showConfirmDelete('Confirmer la suppression', `Êtes-vous sûr de vouloir supprimer le rapport <strong>"${rapport.titre || rapport.fichier}"</strong> ?`).then((result) => {
      if (result) {
        this.executeDeleteRapport(rapport);
      }
    });
  }

  private executeDeleteRapport(rapport: any): void {
    this.prestationService.deleteRapport(rapport.publicId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('❌ Erreur dans catchError:', error);
          if (error.status === 200 && error.error && typeof error.error === 'string') {
            this.showSuccess(error.error, 'Succès');
            if (this.selectedPrestationForDetail?.publicId) {
              this.loadPrestationRapports(this.selectedPrestationForDetail.publicId);
            }
            return of(null);
          }
          this.showBackendError(error, 'Rapport Supprimer');
          return of(null);
        })
      )
      .subscribe({
        next: (response) => {
          if (response && (response.code === 200 || response.code === 0)) {
            this.showSuccess(response.description || 'Rapport supprimé avec succès', 'Succès');
            if (this.selectedPrestationForDetail?.publicId) {
              this.loadPrestationRapports(this.selectedPrestationForDetail.publicId);
            }
          }
        }
      });
  }

  openRemarqueModal(prestation: Prestation, event: MouseEvent): void {
    event.stopPropagation();
    this.selectedPrestationForDetail = prestation;
    this.remarqueForm.reset({
      libelle: '',
      date: this.formatDateForInput(new Date()),
      commentaire: ''
    });
    this.isEditingRemarque = false;
    this.currentRemarqueId = null;
    this.showRemarqueModal = true;
  }

  closeRemarqueModal(): void {
    this.showRemarqueModal = false;
    this.remarqueForm.reset();
    this.isEditingRemarque = false;
    this.currentRemarqueId = null;
    this.isLoadingRemarqueSubmit = false;
  }

  saveRemarque(): void {
    if (this.remarqueForm.invalid || !this.selectedPrestationForDetail?.publicId) {
      const errors = this.getFormValidationErrors(this.remarqueForm);
      this.showValidationError('Veuillez remplir correctement tous les champs du formulaire');
      return;
    }

    this.isLoadingRemarqueSubmit = true;
    setTimeout(() => {
      this.showSuccess(
        this.isEditingRemarque ? 'Remarque modifiée avec succès' : 'Remarque ajoutée avec succès',
        'Succès'
      );
      this.isLoadingRemarqueSubmit = false;
      this.closeRemarqueModal();
      if (this.selectedPrestationForDetail?.publicId) {
        this.loadPrestationRemarques(this.selectedPrestationForDetail.publicId);
      }
    }, 1000);
  }

  onIntervenantSelectionChange(): void {
    this.selectedIntervenants = this.intervenantsControl.value || [];
  }

  getPrestationStatusClass(status?: string): string {
    if (!status) return 'badge bg-secondary';
    switch (status.toUpperCase()) {
      case 'EN_COURS': return 'badge bg-primary';
      case 'REALISE': return 'badge bg-success';
      case 'NON_REALISE': return 'badge bg-warning';
      case 'VALIDEE': return 'badge bg-info';
      case 'DISPONIBLE': return 'badge bg-light text-dark';
      default: return 'badge bg-secondary';
    }
  }

  getPrestationStatusLabel(status?: string): string {
    if (!status) return 'N/A';
    switch (status.toUpperCase()) {
      case 'EN_COURS': return 'En cours';
      case 'REALISE': return 'Réalisé';
      case 'NON_REALISE': return 'Non réalisé';
      case 'VALIDEE': return 'Validée';
      case 'DISPONIBLE': return 'Disponible';
      default: return status;
    }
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

  getFileExtension(filename: string | undefined): string {
    if (!filename) return '';
    const parts = filename.split('.');
    return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : '';
  }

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
      return 'badge bg-success';
    } else if (days <= 30) {
      return 'badge bg-warning';
    } else {
      return 'badge bg-danger';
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

  // ============ MÉTHODES DE GESTION DES RÔLES ET PERMISSIONS ============

  isLimitedUser(): boolean {
    const role = this.authService.getUserRole();
    return role === 'SUPPORT';
  }

  canCreateClient(): boolean {
    const role = this.authService.getUserRole();
    return ['CE', 'ADMIN', 'DGAP', 'DSL'].includes(role);
  }

  canModifyClient(client: Client): boolean {
    const role = this.authService.getUserRole();
    const userFilialeId = this.getUserFilialeId();
    if (role === 'ADMIN' || role === 'DGAP' || role === 'DSL' || role === 'CE') {
      return true;
    }
    if (role === 'CE') {
      return client.filiale?.publicId === userFilialeId;
    }
    return false;
  }

  canDeleteClient(client: Client): boolean {
    return this.canModifyClient(client);
  }

  canViewAllClients(): boolean {
    return this.clientService.canViewAllClients();
  }

  isCE(): boolean {
    return this.authService.getUserRole() === 'CE';
  }

  isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  getUserFilialeId(): string {
    const currentUser = this.authService.getCurrentUser();
    return currentUser?.filiale || '';
  }

  // ============ MÉTHODES UTILITAIRES ============

  reloadClientsWithFilialeFilter(): void {
    this.loadAllClients();
  }

  getVilleName(villePublicId?: string | null): string {
    if (!villePublicId) return 'Non spécifiée';
    const ville = this.villes.find(v => v.publicId === villePublicId);
    return ville ? ville.libelle : 'Inconnue';
  }

  getClientFilialeName(): string {
    return this.selectedClient?.filiale?.nom || 'Non spécifiée';
  }

  getRoleDisplay(role: string): string {
    const roleMap: { [key: string]: string } = {
      'SUPPORT': 'Support',
      'CE': 'Chargé d\'Exploitation',
      'DSL': 'Directeur Service Logistique',
      'DGAP': 'Directeur Général Adjoint',
      'ADMIN': 'Administrateur'
    };
    return roleMap[role] || role;
  }

  getUserFilialeDisplay(user: UserIntervenant): string {
    if (!user.filiale) return 'Non spécifiée';
    if (typeof user.filiale === 'string') {
      return this.getFilialeName(user.filiale);
    }
    if (user.filiale && typeof user.filiale === 'object') {
      return user.filiale.nom || 'Inconnue';
    }
    return 'Inconnue';
  }

  getFilialeName(publicId?: string): string {
    if (!publicId) return 'Non spécifiée';
    const filiale = this.filiales.find(f => f.publicId === publicId);
    return filiale ? filiale.nom : 'Inconnue';
  }

  getFilteredFiliales(): Filiale[] {
    if (this.isCE()) {
      const userFilialeNom = this.authService.getUserFilialeNom();
      if (userFilialeNom && userFilialeNom !== 'ALL') {
        return this.filiales.filter(f => f.nom === userFilialeNom);
      }
    }
    return this.filiales;
  }

  // ============ MÉTHODES DE STATISTIQUES ============

  getTotalClients(): number {
    return this.totalElements;
  }

  getActiveClientsCount(): number {
    return this.clients.filter(c => c.actif).length;
  }

  getInactiveClientsCount(): number {
    return this.clients.filter(c => !c.actif).length;
  }

  getCentralizedClientsCount(): number {
    return this.clients.filter(c => c.centralise && c.actif).length;
  }

  getDecentralizedClientsCount(): number {
    return this.clients.filter(c => !c.centralise && c.actif).length;
  }

  // ============ MÉTHODES DE GESTION D'ERREURS ============

  private handleAuthError(message: string): void {
    console.error('Erreur d\'authentification:', message);
    this.showValidationError(`${message}. Redirection...`);
    setTimeout(() => {
      this.router.navigate(['/login'], {
        queryParams: {
          expired: 'true',
          returnUrl: this.router.url
        }
      });
    }, 1500);
  }

  // ============ MÉTHODES DE FORMATAGE ============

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

  private formatDateForInput(date: Date | string): string {
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  }

  formatDate(date: Date | string | undefined | null): string {
    if (!date) return 'Non disponible';
    try {
      const dateObj = new Date(date);
      if (isNaN(dateObj.getTime())) {
        return 'Date invalide';
      }
      return dateObj.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Date invalide';
    }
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
    if (errors.email) return 'Email invalide';
    if (errors.minlength) return `Minimum ${errors.minlength.requiredLength} caractères`;
    if (errors.maxlength) return `Maximum ${errors.maxlength.requiredLength} caractères`;
    if (errors.pattern) return 'Format invalide';
    if (errors.min) return `Valeur minimum: ${errors.min.min}`;
    return 'Erreur de validation';
  }

  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();
      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  // ============ MÉTHODES DE STATUT ============

  toggleClientActif(client: Client): void {
    const updatedData = {
      ...client,
      actif: !client.actif,
      status: !client.actif ? 'DISPONIBLE' : 'SUPPRIMER'
    };

    this.showConfirmDelete('Confirmation', `Êtes-vous sûr de vouloir ${client.actif ? 'désactiver' : 'activer'} ce client ?`).then((confirmed) => {
      if (confirmed) {
        this.executeToggleClientActif(client, updatedData);
      }
    });
  }

  private executeToggleClientActif(client: Client, updatedData: any): void {
    this.clientService.updateClient(client.publicId, updatedData)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur changement statut client:', error);
          this.showBackendError(error, 'Erreur lors du changement de statut');
          return of(null);
        })
      )
      .subscribe({
        next: (response: any) => {
          if (!response) return;
          if (response?.code === 200) {
            this.showSuccess(
              `Client ${client.actif ? 'désactivé' : 'activé'} avec succès`,
              'Succès'
            );
            this.loadAllClients();
          } else {
            this.showBackendError({
              message: response?.description || 'Erreur lors du changement de statut'
            }, 'Erreur');
          }
        }
      });
  }

  getClientStatus(client: Client): string {
    if (!client.actif) return 'Inactif';
    switch (client.status) {
      case 'DISPONIBLE': return 'Disponible';
      case 'SUPPRIMER': return 'Supprimé';
      case 'MODIFIER': return 'Modifié';
      default: return client.status || 'Inconnu';
    }
  }

  getClientStatusClass(client: Client): string {
    if (!client.actif) return 'badge bg-secondary';
    switch (client.status) {
      case 'DISPONIBLE': return 'badge bg-success';
      case 'SUPPRIMER': return 'badge bg-danger';
      case 'MODIFIER': return 'badge bg-warning';
      default: return 'badge bg-info';
    }
  }

  getRepondantStatus(repondant: Repondant): string {
    return repondant.actif ? 'Actif' : 'Inactif';
  }

  getRepondantStatusClass(repondant: Repondant): string {
    return repondant.actif ? 'badge bg-success' : 'badge bg-secondary';
  }

  toggleRepondantStatus(repondant: Repondant): void {
    const updatedData = {
      ...this.repondantForm.value,
      actif: !repondant.actif,
      client: {
        publicId: this.selectedClient!.publicId
      }
    };

    this.clientService.updateRepondant(repondant.publicId, updatedData)
      .pipe(
        takeUntil(this.destroy$),
        catchError(error => {
          console.error('Erreur changement statut répondant:', error);
          this.showBackendError(error, 'Erreur lors du changement de statut');
          return of(null);
        })
      )
      .subscribe({
        next: (response: ApiResponse<Repondant> | null) => {
          if (!response) return;
          if (response.code === 200) {
            this.showSuccess(
              `Répondant ${!repondant.actif ? 'activé' : 'désactivé'} avec succès`,
              'Succès'
            );
            this.loadClientRepondants(this.selectedClient!.publicId);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors du changement de statut'
            }, 'Erreur');
          }
        }
      });
  }

  // ============ GESTION DES CLICS MODAL ============

  onModalClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.classList.contains('modal-overlay')) {
      if (this.showPrestationForm) {
        this.closePrestationForm();
      }
      if (this.showAddForm) {
        this.cancelForm();
      }
      if (this.showAgenceForm) {
        this.cancelAgenceForm();
      }
      if (this.showClientSolutionForm) {
        this.cancelClientSolutionForm();
      }
      if (this.showRepondantForm) {
        this.cancelRepondantForm();
      }
      if (this.showPrestationDetailModal) {
        this.closePrestationDetailModal();
      }
      if (this.showRapportModal) {
        this.closeRapportModal();
      }
      if (this.showRemarqueModal) {
        this.closeRemarqueModal();
      }
    }
  }

  // ==================== MÉTHODES D'IMPRESSION ====================

  private logoPath = '/logo.jpeg';

  imprimerClient(client: Client): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }
    const htmlContent = this.genererContenuImpressionClient(client);
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerTousClients(): void {
    if (this.filteredClients.length === 0) {
      this.showValidationError('Aucun client à imprimer');
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }
    const htmlContent = this.genererContenuImpressionListeClients();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerOngletActuel(): void {
    if (!this.selectedClient) {
      this.showValidationError('Aucun client sélectionné');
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

  private genererContenuImpressionClient(client: Client): string {
    const dateCreation = this.formatDate(client.createdAt);
    const dateModification = client.updatedAt ? this.formatDate(client.updatedAt) : 'Jamais';
    const agencesHTML = this.genererSectionAgencesPourImpression();
    const solutionsHTML = this.genererSectionSolutionsPourImpression();
    const repondantsHTML = this.genererSectionRepondantsPourImpression();
    const intervenantsHTML = this.genererSectionIntervenantsPourImpression();
    const prestationsHTML = this.genererSectionPrestationsPourImpression();

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Fiche Client</title>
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
            <h1>Fiche détaillée du SFD/IMF</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-user">Par: ${this.authService.getCurrentUser()?.username || 'Utilisateur'}</p>
          </div>
          
          <div class="client-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr><th>Nom du SFD/IMF</th><td><span class="client-display"><i class="fas fa-building client-icon"></i>${client.nom || 'Non spécifié'}</span></td></tr>
                <tr><th>Téléphone</th><td><i class="fas fa-phone me-1"></i>${client.telephone || 'Non spécifié'}</td></tr>
                <tr><th>Email</th><td><i class="fas fa-envelope me-1"></i>${client.email || 'Non spécifié'}</td></tr>
                <tr><th>Filiale</th><td><span class="badge badge-filiale"><i class="fas fa-globe-americas me-1"></i>${client.filiale?.nom || this.getFilialeName(client.filiale?.publicId || '')}</span></td></tr>
                <tr><th>Type de gestion</th><td><span class="badge ${client.centralise ? 'badge-centralise' : 'badge-decentralise'}"><i class="fas ${client.centralise ? 'fa-building' : 'fa-code-branch'} me-1"></i>${client.centralise ? 'Centralisé' : 'Décentralisé'}</span></td></tr>
                <tr><th>Statut</th><td><span class="badge ${client.actif ? 'badge-actif' : 'badge-inactif'}"><i class="fas ${client.actif ? 'fa-check-circle' : 'fa-times-circle'} me-1"></i>${client.actif ? 'Actif' : 'Inactif'}</span></td></tr>
                <tr><th>Date de création</th><td>${dateCreation}</span></td></tr>
                <tr><th>Dernière modification</th><td>${dateModification}</span></td></tr>
              </table>
            </div>
            ${agencesHTML}
            ${solutionsHTML}
            ${repondantsHTML}
            ${intervenantsHTML}
            ${prestationsHTML}
            <div class="signature-section">
              <div class="row">
                <div class="col-6"><p class="mb-5">Fait à ____________________, le ________________</p></div>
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

  private genererContenuImpressionListeClients(): string {
    let rows = '';
    this.paginatedClients.forEach((client, index) => {
      rows += `
        <tr>
          <td>${this.startIndex + index}</span>
          <td><span class="client-name"><i class="fas fa-building me-1"></i>${client.nom || '-'}</span></span>
          <td><i class="fas fa-phone me-1"></i>${client.telephone || '-'}</span>
          <td><i class="fas fa-envelope me-1"></i>${client.email || '-'}</span>
          <td><span class="badge badge-filiale"><i class="fas fa-globe-americas me-1"></i>${client.filiale?.nom || this.getFilialeName(client.filiale?.publicId || '')}</span></span>
          <td><span class="badge ${client.centralise ? 'badge-centralise' : 'badge-decentralise'}">${client.centralise ? 'Centralisé' : 'Décentralisé'}</span></span>
          <td><span class="badge ${client.actif ? 'badge-actif' : 'badge-inactif'}">${client.actif ? 'Actif' : 'Inactif'}</span></span>
        </tr>
      `;
    });

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des SFD/IMF</title>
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
            <h1>Liste des SFD/IMF</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${this.filteredClients.length} client(s)</p>
          </div>
          <table class="print-table">
            <thead><tr><th>#</th><th>Nom</th><th>Téléphone</th><th>Email</th><th>Filiale</th><th>Type</th><th>Statut</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="signature-section">
            <div class="row">
              <div class="col-6"><p class="mb-5">Fait à ____________________, le ________________</p></div>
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

  private genererContenuImpressionOnglet(): string {
    let contenuOnglet = '';
    let titreOnglet = '';

    switch (this.activeTab) {
      case 'agences':
        titreOnglet = 'Agences';
        contenuOnglet = this.genererSectionAgencesPourImpression();
        break;
      case 'solutions':
        titreOnglet = 'Solutions';
        contenuOnglet = this.genererSectionSolutionsPourImpression();
        break;
      case 'repondants':
        titreOnglet = 'Répondants';
        contenuOnglet = this.genererSectionRepondantsPourImpression();
        break;
      case 'support':
        titreOnglet = 'Intervenants Support';
        contenuOnglet = this.genererSectionIntervenantsPourImpression();
        break;
      case 'planification':
        titreOnglet = 'Activités planifiées';
        contenuOnglet = this.genererSectionPrestationsPourImpression();
        break;
      case 'informations':
        titreOnglet = 'Informations générales';
        contenuOnglet = this.genererSectionInformationsPourImpression();
        break;
    }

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
            <h1>${titreOnglet} - ${this.selectedClient?.nom}</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          ${contenuOnglet}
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

  private genererSectionAgencesPourImpression(): string {
    if (this.agences.length === 0) {
      return `<div class="info-section"><h2>Agences</h2><div class="empty-message"><i class="fas fa-store"></i><p>Aucune agence associée à ce client</p></div></div>`;
    }

    let rows = '';
    this.agences.forEach(agence => {
      rows += `
        <tr>
          <td><span class="agence-name"><i class="fas fa-store me-1"></i>${agence.nom || '-'}</span></span>
          <td><i class="fas fa-phone me-1"></i>${agence.telephone || '-'}</span>
          <td><i class="fas fa-envelope me-1"></i>${agence.email || '-'}</span>
          <td><span class="badge badge-ville"><i class="fas fa-city me-1"></i>${this.getVilleName(agence.ville)}</span></span>
          <td><span class="badge ${agence.siege ? 'badge-siege' : 'badge-agence'}"><i class="fas ${agence.siege ? 'fa-flag' : 'fa-building'} me-1"></i>${agence.siege ? 'Siège' : 'Agence'}</span></span>
          <td>${this.formatDateShort(agence.dateCreationAgence) || '-'}</span>
        </tr>
      `;
    });

    return `<div class="info-section"><h2>Agences <span class="section-count">(${this.agences.length})</span></h2><table class="print-table"><thead><tr><th>Nom</th><th>Téléphone</th><th>Email</th><th>Ville</th><th>Type</th><th>Date création</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  private genererSectionSolutionsPourImpression(): string {
    if (this.clientSolutions.length === 0) {
      return `<div class="info-section"><h2>Solutions</h2><div class="empty-message"><i class="fas fa-cube"></i><p>Aucune solution associée à ce client</p></div></div>`;
    }

    let rows = '';
    this.clientSolutions.forEach(solution => {
      rows += `<tr>
        <td><span class="solution-name"><i class="fas fa-cube me-1"></i>${solution.solution.nom || '-'}</span></span>
        <td>${this.formatDateShort(solution.dateClientSolution) || '-'}</span>
      </tr>`;
    });

    return `<div class="info-section"><h2>Solutions <span class="section-count">(${this.clientSolutions.length})</span></h2><table class="print-table"><thead><tr><th>Solution</th><th>Date d'association</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  private genererSectionRepondantsPourImpression(): string {
    if (this.repondants.length === 0) {
      return `<div class="info-section"><h2>Répondants</h2><div class="empty-message"><i class="fas fa-headset"></i><p>Aucun répondant associé à ce client</p></div></div>`;
    }

    let rows = '';
    this.repondants.forEach(repondant => {
      rows += `<tr>
        <td><span class="repondant-name"><i class="fas fa-user me-1"></i>${repondant.nom} ${repondant.prenom}</span></span>
        <td><i class="fas fa-phone me-1"></i>${repondant.telephone || '-'}</span>
        <td><i class="fas fa-envelope me-1"></i>${repondant.email || '-'}</span>
        <td>${repondant.posteOccupe || '-'}</span>
        <td><span class="badge ${repondant.actif ? 'badge-actif' : 'badge-inactif'}"><i class="fas ${repondant.actif ? 'fa-check-circle' : 'fa-times-circle'} me-1"></i>${repondant.actif ? 'Actif' : 'Inactif'}</span></span>
      </tr>`;
    });

    return `<div class="info-section"><h2>Répondants <span class="section-count">(${this.repondants.length})</span></h2><table class="print-table"><thead><tr><th>Nom & Prénom</th><th>Téléphone</th><th>Email</th><th>Poste</th><th>Statut</th></tr></thead><tbody>${rows}</tbody></tr></div>`;
  }

  private genererSectionIntervenantsPourImpression(): string {
    if (this.intervenants.length === 0) {
      return `<div class="info-section"><h2>Intervenants Support</h2><div class="empty-message"><i class="fas fa-user-tie"></i><p>Aucun intervenant assigné à ce client</p></div></div>`;
    }

    let rows = '';
    this.intervenants.forEach(intervenant => {
      rows += `<tr>
        <td><span class="intervenant-name"><i class="fas fa-user-tie me-1"></i>${intervenant.fullName || '-'}</span></span>
        <td><i class="fas fa-envelope me-1"></i>${intervenant.email || '-'}</span>
        <td>${this.getRoleDisplay(intervenant.role)}</span>
        <td><span class="badge badge-filiale"><i class="fas fa-globe-americas me-1"></i>${this.getUserFilialeDisplay(intervenant)}</span></span>
      </tr>`;
    });

    return `<div class="info-section"><h2>Intervenants Support <span class="section-count">(${this.intervenants.length})</span></h2><table class="print-table"><thead><tr><th>Nom complet</th><th>Email</th><th>Rôle</th><th>Filiale</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  private genererSectionPrestationsPourImpression(): string {
    if (this.prestations.length === 0) {
      return `<div class="info-section"><h2>Activités planifiées</h2><div class="empty-message"><i class="fas fa-calendar-alt"></i><p>Aucune activité planifiée pour ce client</p></div></div>`;
    }

    let rows = '';
    this.prestations.forEach(prestation => {
      rows += `<tr>
        <td><span class="prestation-name"><i class="fas fa-tasks me-1"></i>${prestation.libelle || '-'}</span></span>
        <td><span class="badge badge-agence"><i class="fas fa-store me-1"></i>${prestation.agence?.nom || '-'}</span></span>
        <td><span class="badge badge-solution"><i class="fas fa-cube me-1"></i>${prestation.solution?.nom || '-'}</span></span>
        <td>${prestation.typePrestation?.libelle || '-'}</span>
        <td>${this.formatDateShort(prestation.dateDebut)}</span>
        <td>${this.formatDateShort(prestation.dateFin) || '-'}</span>
        <td><span class="badge ${this.getPrestationStatusClass(prestation.statut)}">${this.getPrestationStatusLabel(prestation.statut)}</span></span>
        <td><span class="badge badge-duree">${this.calculateDaysBetween(prestation.dateDebut, prestation.dateFin)} j</span></span>
      </tr>`;
    });

    return `<div class="info-section"><h2>Activités planifiées <span class="section-count">(${this.prestations.length})</span></h2><table class="print-table"><thead><tr><th>Description</th><th>Agence</th><th>Solution</th><th>Type</th><th>Début</th><th>Fin</th><th>Statut</th><th>Durée</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  private genererSectionInformationsPourImpression(): string {
    if (!this.selectedClient) return '';
    const client = this.selectedClient;
    const dateCreation = this.formatDate(client.createdAt);
    const dateModification = client.updatedAt ? this.formatDate(client.updatedAt) : 'Jamais';

    return `<div class="info-section"><h2>Informations générales</h2><table class="detail-table">
      <tr><th>Nom du SFD/IMF</th><td><span class="client-display"><i class="fas fa-building client-icon"></i>${client.nom || 'Non spécifié'}</span></td></tr>
      <tr><th>Téléphone</th><td><i class="fas fa-phone me-1"></i>${client.telephone || 'Non spécifié'}
            <tr>
      <tr><th>Email</th><td><i class="fas fa-envelope me-1"></i>${client.email || 'Non spécifié'}</span></td>
      <tr>
      <tr><th>Filiale</th><td><span class="badge badge-filiale"><i class="fas fa-globe-americas me-1"></i>${client.filiale?.nom || this.getFilialeName(client.filiale?.publicId || '')}</span></span></td>
      <tr>
      <tr><th>Type de gestion</th><td><span class="badge ${client.centralise ? 'badge-centralise' : 'badge-decentralise'}"><i class="fas ${client.centralise ? 'fa-building' : 'fa-code-branch'} me-1"></i>${client.centralise ? 'Centralisé' : 'Décentralisé'}</span></span></td>
      <tr>
      <tr><th>Statut</th><td><span class="badge ${client.actif ? 'badge-actif' : 'badge-inactif'}"><i class="fas ${client.actif ? 'fa-check-circle' : 'fa-times-circle'} me-1"></i>${client.actif ? 'Actif' : 'Inactif'}</span></span></td>
      <tr>
      <tr><th>Nombre d'agences</th><td>${client.nbreAgence || 0}</span></td>
      <tr>
      <tr><th>Agences enregistrées</th><td>${this.agences.length}</span></td>
      <tr>
      <tr><th>Solutions enregistrées</th><td>${this.clientSolutions.length}</span></td>
      <tr>
      <tr><th>Répondants enregistrés</th><td>${this.repondants.length}</span></td>
      <tr>
      <tr><th>Intervenants Support</th><td>${this.intervenants.length}</span></td>
      <tr>
      <tr><th>Date de création</th><td>${dateCreation}</span></td>
      </tr>
      <tr><th>Dernière modification</th><td>${dateModification}</span></td>
      </tr>
    </table></div>`;
  }

  private getStylesImpression(): string {
    return `
      body { font-family: 'Arial', sans-serif; margin: 0; padding: 20px; color: #333; line-height: 1.5; background: white; }
      .print-container { max-width: 1200px; margin: 0 auto; position: relative; }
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
      .badge-actif { background-color: #28a745; color: white; }
      .badge-inactif { background-color: #dc3545; color: white; }
      .badge-centralise { background-color: #17a2b8; color: white; }
      .badge-decentralise { background-color: #6c757d; color: white; }
      .badge-filiale { background-color: #e3f2fd; color: #0d47a1; border: 1px solid #90caf9; }
      .badge-siege { background-color: #fd7e14; color: white; }
      .badge-agence { background-color: #007bff; color: white; }
      .badge-ville { background-color: #6c757d; color: white; }
      .detail-table { width: 100%; border-collapse: collapse; margin: 15px 0; }
      .detail-table th { width: 200px; padding: 10px; background-color: #f5f5f5; border: 1px solid #ddd; text-align: left; font-weight: bold; }
      .detail-table td { padding: 10px; border: 1px solid #ddd; }
      .info-section { margin-bottom: 30px; page-break-inside: avoid; }
      .info-section h2 { font-size: 18px; color: #007bff; margin-bottom: 15px; padding-bottom: 5px; border-bottom: 2px solid #007bff; }
      .empty-message { padding: 20px; text-align: center; color: #999; background: #f9f9f9; border-radius: 5px; }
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
      @media print { body { padding: 0; } .print-header h1 { color: black; } .print-table th { background-color: #f0f0f0 !important; color: black !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .badge, .official-stamp, .watermark { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .detail-table th { background-color: #f0f0f0 !important; } .header-with-logo { background: none !important; border: 1px solid #ddd; } }
    `;
  }
}
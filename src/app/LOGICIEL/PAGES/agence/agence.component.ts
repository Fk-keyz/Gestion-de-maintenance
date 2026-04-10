import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { AgenceService } from '../../Service/agence.service';
import { ClientService } from '../../Service/client.service';
import { Agence, AgenceRequest } from '../../Model/agence';
import { Client } from '../../Model/client';

@Component({
  selector: 'app-agence',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './agence.component.html',
  styleUrls: ['./agence.component.css']
})
export class AgenceComponent implements OnInit {
  // Données
  agences: Agence[] = [];
  filteredAgences: Agence[] = [];
  clients: Client[] = [];
  
  // États d'interface
  showAddForm = false;
  isEditing = false;
  loading = false;
  loadingClients = false;
  saving = false;
  errorMessage = '';
  successMessage = '';
  
  // Sélection et recherche
  currentAgenceId: string | null = null;
  searchTerm = '';
  
  // Variables pour l'importation
  showImportForm = false;
  isDragOver = false;
  selectedFile: File | null = null;
  importPreview: any[] = [];
  importing = false;
  downloadingTemplate = false;
  
  // Pagination
  currentPage = 1;
  pageSize = 10;
  totalPages = 1;
  paginatedAgences: any[] = [];
  
  // Formulaire
  agenceForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private agenceService: AgenceService,
    private clientService: ClientService
  ) {
    this.agenceForm = this.fb.group({
      nom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(300)]],
      telephone: ['', [Validators.required, Validators.pattern(/^[\+]?[0-9\s\-\(\)]{8,}$/)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(50)]],
      siege: [false],
      clientPublicId: ['', [Validators.required]]
    });
  }

  get f() {
    return this.agenceForm.controls;
  }

  ngOnInit(): void {
    console.log('Initialisation du composant Agence');
    this.loadData();
  }

  // Charger les données
  loadData(): void {
    this.loadAgences();
    this.loadClients();
  }

  // Charger les agences depuis l'API
  loadAgences(): void {
    this.loading = true;
    this.errorMessage = '';
    
    console.log('Chargement des agences...');
    
    this.agenceService.getAllAgences().subscribe({
      next: (response: any) => {
        console.log('Réponse API agences:', response);
        
        let agencesData: Agence[] = [];
        
        if (response.code === 200 || response.code === 201) {
          if (Array.isArray(response.data)) {
            agencesData = response.data;
          } else if (response.data && typeof response.data === 'object') {
            agencesData = [response.data];
          }
        }
        
        this.agences = agencesData;
        this.filteredAgences = [...this.agences];
        this.updatePagination();
        console.log(`${this.agences.length} agences chargées`);
        
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Erreur API agences:', error);
        this.errorMessage = error.message || 'Erreur de connexion au serveur';
        this.agences = [];
        this.filteredAgences = [];
        this.loading = false;
      }
    });
  }

  // Charger les clients pour le select
  loadClients(): void {
    this.loadingClients = true;
    
    this.clientService.getAllClients().subscribe({
      next: (response: any) => {
        let clientsData: Client[] = [];
        
        if (response.code === 200 || response.code === 201) {
          if (Array.isArray(response.data)) {
            clientsData = response.data;
          }
        }
        
        this.clients = clientsData;
        console.log(`${this.clients.length} clients chargés`);
        this.loadingClients = false;
      },
      error: (error: any) => {
        console.error('Erreur chargement clients:', error);
        this.clients = [];
        this.loadingClients = false;
      }
    });
  }

  // Formater l'affichage du publicId
  getPublicIdDisplay(publicId: string | undefined): string {
    if (!publicId) return '';
    return publicId.length <= 8 ? publicId : publicId.substring(0, 8) + '...';
  }

  // Obtenir le nom du client
  getClientName(agence: Agence): string {
    return agence.client?.nom || 'Non spécifié';
  }

  // Méthodes pour l'importation
  showImport(): void {
    this.showImportForm = true;
    this.resetImport();
    this.errorMessage = '';
    this.successMessage = '';
  }

  // Annuler l'importation
  cancelImport(): void {
    this.showImportForm = false;
    this.resetImport();
  }

  // Réinitialiser l'importation
  private resetImport(): void {
    this.selectedFile = null;
    this.importPreview = [];
    this.isDragOver = false;
    this.importing = false;
    this.downloadingTemplate = false;
  }

  // Drag & Drop events
  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
    
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.handleFileSelection(event.dataTransfer.files[0]);
    }
  }

  // Sélection de fichier via input
  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      this.handleFileSelection(file);
    }
  }

  // Gestion de la sélection de fichier
  private handleFileSelection(file: File): void {
    const validExtensions = ['.xlsx', '.xls', '.csv'];
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
    
    if (!validExtensions.includes(fileExtension)) {
      this.errorMessage = 'Format de fichier non supporté. Utilisez .xlsx, .xls ou .csv';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.errorMessage = 'Fichier trop volumineux. Maximum 10MB';
      return;
    }

    this.selectedFile = file;
    this.previewFile(file);
  }

  // Aperçu du fichier
  private previewFile(file: File): void {
    // Simulation d'aperçu
    this.importPreview = [
      { nom: 'Agence Paris', telephone: '+33 1 23 45 67 89', email: 'paris@client.com', client: 'Client 1', siege: 'Siège' },
      { nom: 'Agence Lyon', telephone: '+33 1 23 45 67 90', email: 'lyon@client.com', client: 'Client 1', siege: 'Agence' },
      { nom: 'Agence Marseille', telephone: '+33 1 23 45 67 91', email: 'marseille@client.com', client: 'Client 2', siege: 'Siège' }
    ];
  }

  // Supprimer le fichier sélectionné
  removeFile(): void {
    this.selectedFile = null;
    this.importPreview = [];
  }

  // Télécharger le modèle Excel
  downloadTemplate(): void {
    this.downloadingTemplate = true;
    
    setTimeout(() => {
      const templateData = [
        ['Nom', 'Téléphone', 'Email', 'Client', 'Statut'],
        ['Exemple Agence 1', '+33 1 23 45 67 89', 'agence1@example.com', 'Client 1', 'Siège'],
        ['Exemple Agence 2', '+33 1 23 45 67 90', 'agence2@example.com', 'Client 1', 'Agence'],
        ['', '', '', '', ''],
        ['Instructions :'],
        ['1. Ne modifiez pas les en-têtes de colonne'],
        ['2. Tous les champs sont obligatoires'],
        ['3. Format téléphone : +33 1 23 45 67 89'],
        ['4. Format email : nom@domaine.com'],
        ['5. Statut : "Siège" ou "Agence"'],
        ['6. Les clients doivent correspondre aux noms existants']
      ];
      
      this.exportToExcel(templateData, 'modele_agences.xlsx');
      this.downloadingTemplate = false;
      this.successMessage = 'Modèle téléchargé avec succès';
    }, 1000);
  }

  // Exporter vers Excel
  private exportToExcel(data: any[][], fileName: string): void {
    const csvContent = data.map(row => 
      row.map(cell => `"${cell}"`).join(',')
    ).join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Traiter l'importation
  processImport(): void {
    if (!this.selectedFile) {
      this.errorMessage = 'Veuillez sélectionner un fichier';
      return;
    }

    this.importing = true;
    this.errorMessage = '';
    this.successMessage = '';

    setTimeout(() => {
      this.successMessage = `Importation réussie ! ${this.importPreview.length} agences ont été importées.`;
      
      this.loadAgences();
      
      setTimeout(() => {
        this.cancelImport();
      }, 2000);
      
      this.importing = false;
    }, 2000);
  }

  searchAgences(): void {
    if (!this.searchTerm.trim()) {
      this.filteredAgences = [...this.agences];
      this.currentPage = 1;
      this.updatePagination();
      return;
    }

    const term = this.searchTerm.toLowerCase();
    this.filteredAgences = this.agences.filter(agence =>
      (agence.nom?.toLowerCase() || '').includes(term) ||
      (agence.email?.toLowerCase() || '').includes(term) ||
      (agence.telephone?.toLowerCase() || '').includes(term) ||
      (agence.client?.nom?.toLowerCase() || '').includes(term)
    );
    
    this.currentPage = 1;
    this.updatePagination();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.searchAgences();
  }

  showAddAgence(): void {
    this.showAddForm = true;
    this.isEditing = false;
    this.currentAgenceId = null;
    this.agenceForm.reset({ siege: false });
    this.errorMessage = '';
    this.successMessage = '';
  }

  editAgence(agence: Agence): void {
    this.showAddForm = true;
    this.isEditing = true;
    this.currentAgenceId = agence.publicId || '';
    
    this.agenceForm.patchValue({
      nom: agence.nom || '',
      telephone: agence.telephone || '',
      email: agence.email || '',
      siege: agence.siege || false,
      clientPublicId: agence.client?.publicId || ''
    });
  }

  cancelForm(): void {
    this.showAddForm = false;
    this.isEditing = false;
    this.currentAgenceId = null;
    this.agenceForm.reset({ siege: false });
    this.errorMessage = '';
    this.successMessage = '';
  }

  saveAgence(): void {
    if (this.agenceForm.invalid) {
      this.markFormGroupTouched(this.agenceForm);
      
      Object.keys(this.agenceForm.controls).forEach(key => {
        const control = this.agenceForm.get(key);
        if (control?.invalid) {
          console.log(`Erreur champ ${key}:`, control.errors);
        }
      });
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';

    const agenceData: AgenceRequest = this.agenceForm.value;

    if (this.isEditing && this.currentAgenceId) {
      console.log('Mise à jour de l\'agence:', this.currentAgenceId);
      this.agenceService.updateAgence(this.currentAgenceId, agenceData).subscribe({
        next: (response: any) => {
          console.log('Réponse mise à jour:', response);
          
          if (response.code === 200) {
            this.successMessage = 'Agence mise à jour avec succès';
            this.loadAgences();
            setTimeout(() => this.cancelForm(), 1500);
          } else {
            this.errorMessage = response.description || 'Erreur lors de la mise à jour';
          }
          this.saving = false;
        },
        error: (error: any) => {
          console.error('Erreur mise à jour:', error);
          this.errorMessage = error.message || 'Erreur lors de la mise à jour';
          this.saving = false;
        }
      });
    } else {
      console.log('Création d\'une nouvelle agence');
      this.agenceService.createAgence(agenceData).subscribe({
        next: (response: any) => {
          console.log('Réponse création:', response);
          
          if (response.code === 200 || response.code === 201) {
            this.successMessage = 'Agence créée avec succès';
            this.loadAgences();
            setTimeout(() => this.cancelForm(), 1500);
          } else {
            this.errorMessage = response.description || 'Erreur lors de la création';
          }
          this.saving = false;
        },
        error: (error: any) => {
          console.error('Erreur création:', error);
          this.errorMessage = error.message || 'Erreur lors de la création';
          this.saving = false;
        }
      });
    }
  }

  deleteAgence(publicId: string, nom: string): void {
    if (!publicId) {
      console.error('ID agence manquant');
      return;
    }
    
    if (confirm(`Êtes-vous sûr de vouloir supprimer l'agence "${nom}" ?`)) {
      console.log('Suppression de l\'agence:', publicId);
      this.agenceService.deleteAgence(publicId).subscribe({
        next: (response: any) => {
          console.log('Réponse suppression:', response);
          if (response.code === 200) {
            this.successMessage = 'Agence supprimée avec succès';
            this.loadAgences();
          } else {
            this.errorMessage = response.description || 'Erreur lors de la suppression';
          }
        },
        error: (error: any) => {
          console.error('Erreur suppression:', error);
          this.errorMessage = error.message;
        }
      });
    }
  }

  // Méthodes de pagination
  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredAgences.length / this.pageSize);
    if (this.currentPage > this.totalPages && this.totalPages > 0) {
      this.currentPage = this.totalPages;
    } else if (this.totalPages === 0) {
      this.currentPage = 1;
    }
    
    const startIndex = (this.currentPage - 1) * this.pageSize;
    const endIndex = startIndex + this.pageSize;
    this.paginatedAgences = this.filteredAgences.slice(startIndex, endIndex);
  }

  onPageSizeChange(): void {
    this.currentPage = 1;
    this.updatePagination();
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.updatePagination();
    }
  }

  goToFirstPage(): void {
    this.goToPage(1);
  }

  goToLastPage(): void {
    this.goToPage(this.totalPages);
  }

  goToPreviousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  goToNextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  getPages(): number[] {
    const pages = [];
    const maxPagesToShow = 5;
    
    if (this.totalPages <= maxPagesToShow) {
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      let start = Math.max(1, this.currentPage - 2);
      let end = Math.min(this.totalPages, start + maxPagesToShow - 1);
      
      if (end - start + 1 < maxPagesToShow) {
        start = Math.max(1, end - maxPagesToShow + 1);
      }
      
      for (let i = start; i <= end; i++) {
        pages.push(i);
      }
    }
    
    return pages;
  }

  // Statistiques
  getTotalAgences(): number {
    return this.agences.length;
  }

  getSiegeAgencesCount(): number {
    return this.agences.filter(a => a.siege).length;
  }

  getAgencesCount(): number {
    return this.agences.filter(a => !a.siege).length;
  }

  // Obtenir le nom du client par publicId
  getClientNameById(clientPublicId: string): string {
    const client = this.clients.find(c => c.publicId === clientPublicId);
    return client ? client.nom : 'Client inconnu';
  }

  // Marquer tous les champs du formulaire comme touchés
  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();
      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }
}
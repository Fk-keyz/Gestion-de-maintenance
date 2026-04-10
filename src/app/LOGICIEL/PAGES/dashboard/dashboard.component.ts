// dashboard.component.ts - Version avec graphiques
import { Component, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { AuthService } from '../Auth/auth.service';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { DashboardStats, DashboardService } from '../../Service/dashboard.service';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData, ChartType } from 'chart.js';
// dashboard.component.ts - AJOUTEZ CET IMPORT EN HAUT
import { Chart, registerables } from 'chart.js';

// Ajoutez cette ligne APRÈS vos imports existants
Chart.register(...registerables);

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, BaseChartDirective],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit, OnDestroy {

  @ViewChild(BaseChartDirective) chart?: BaseChartDirective;

  // Propriétés utilisateur
  userName: string = '';
  userRole: string = '';
  today = new Date();
  tauxPerformance: any[] = [];

  // Statistiques
  stats: DashboardStats = {
    totalPlanifications: 0,
    planificationsEnCours: 0,
    planificationsRealisees: 0,
    planificationsNonRealisees: 0,
    planificationsCeMois: 0,
    totalFiliales: 0,
    totalClients: 0,
    totalAgences: 0,
    totalUrgences: 0,
    urgencesOuvertes: 0,
    urgencesCloturees: 0,
    urgencesUrgentes: 0,
    prestationsValidees: 0,
    prestationsEnAttente: 0,
    tauxCompletion: 0,
    tauxReussite: 0
  };

  // Données pour les graphiques
  public planificationChartData: ChartData<'doughnut'> = {
    labels: ['Réalisées', 'Non Réalisées', 'En Cours'],
    datasets: [
      {
        data: [0, 0, 0],
        backgroundColor: ['#28a745', '#dc3545', '#ffc107'],
        hoverBackgroundColor: ['#218838', '#c82333', '#e0a800'],
        borderWidth: 1,
      }
    ]
  };

  public planificationChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          font: {
            size: 12
          }
        }
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const label = context.label || '';
            const value = context.raw as number;
            const total = this.stats.totalPlanifications;
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0';
            return `${label}: ${value} (${percentage}%)`;
          }
        }
      }
    }
  };

  public planificationChartType: ChartType = 'doughnut';

  // Graphique d'évolution mensuelle
  public monthlyChartData: ChartData<'line'> = {
    labels: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'],
    datasets: [
      {
        data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        label: 'Planifications',
        backgroundColor: 'rgba(54, 162, 235, 0.2)',
        borderColor: 'rgba(54, 162, 235, 1)',
        pointBackgroundColor: 'rgba(54, 162, 235, 1)',
        pointBorderColor: '#fff',
        pointHoverBackgroundColor: '#fff',
        pointHoverBorderColor: 'rgba(54, 162, 235, 1)',
        fill: 'origin',
        tension: 0.4
      }
    ]
  };

  public monthlyChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: 'top'
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          stepSize: 1
        }
      }
    }
  };

  public monthlyChartType: ChartType = 'line';

  // Graphique de répartition par type
  public distributionChartData: ChartData<'bar'> = {
    labels: ['Filiales', 'Clients', 'Agences', 'Besoins'],
    datasets: [
      {
        data: [0, 0, 0, 0],
        label: 'Nombre',
        backgroundColor: [
          'rgba(13, 110, 253, 0.7)',
          'rgba(25, 135, 84, 0.7)',
          'rgba(13, 202, 240, 0.7)',
          'rgba(220, 53, 69, 0.7)'
        ],
        borderColor: [
          'rgb(13, 110, 253)',
          'rgb(25, 135, 84)',
          'rgb(13, 202, 240)',
          'rgb(220, 53, 69)'
        ],
        borderWidth: 1
      }
    ]
  };

  public distributionChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          stepSize: 1
        }
      }
    }
  };

  public distributionChartType: ChartType = 'bar';

  // Graphique des urgences
  public urgenceChartData: ChartData<'pie'> = {
    labels: ['Ouvertes', 'Clôturées', 'Urgentes'],
    datasets: [
      {
        data: [0, 0, 0],
        backgroundColor: ['#ffc107', '#28a745', '#dc3545'],
        hoverBackgroundColor: ['#e0a800', '#218838', '#c82333']
      }
    ]
  };

  public urgenceChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom'
      }
    }
  };

  public urgenceChartType: ChartType = 'pie';

  // Activités récentes
  recentActivities: any[] = [];

  // États de chargement
  isLoading = true;
  errorMessage = '';

  // Actions rapides (configuration)
  quickActions = [
    { title: 'Nouvelle Filiale', icon: 'fas fa-building', route: '/accueil/filial/', color: 'primary' },
    { title: 'Nouveau Client', icon: 'fas fa-user-plus', route: '/accueil/client/', color: 'success' },
    { title: 'Nouvelle Planification', icon: 'fas fa-calendar-plus', route: '/accueil/planification/', color: 'warning' },
    { title: 'Nouvelle Besoin', icon: 'fas fa-exclamation-triangle', route: '/accueil/Besoins/', color: 'danger' }
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private dashboardService: DashboardService
  ) { }

  ngOnInit(): void {
    this.loadUserInfo();
    this.loadDashboardData();
    this.calculerTauxPerformance();

  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }



  // Nouvelle méthode pour calculer tous les taux
  calculerTauxPerformance(): void {
    const total = this.stats.totalPlanifications;
    const realisees = this.stats.planificationsRealisees;
    const nonRealisees = this.stats.planificationsNonRealisees;
    const enCours = this.stats.planificationsEnCours;
    const enAttente = this.stats.prestationsEnAttente;
    const validees = this.stats.prestationsValidees;

    this.tauxPerformance = [
      {
        label: 'Taux de Réalisation',
        value: this.calculerTaux(realisees, total),
        color: 'primary',
        icon: 'fa-check-circle',
        description: `${realisees} réalisées`
      },
      {
        label: 'Taux de Non-Réalisation',
        value: this.calculerTaux(nonRealisees, total),
        color: 'danger',
        icon: 'fa-times-circle',
        description: `${nonRealisees} non réalisées`
      },
      {
        label: "Taux d'En Cours",
        value: this.calculerTaux(enCours, total),
        color: 'warning',
        icon: 'fa-spinner',
        description: `${enCours} en cours`
      },
      {
        label: "Taux d'En Attente",
        value: this.calculerTaux(enAttente, total),
        color: 'info',
        icon: 'fa-clock',
        description: `${enAttente} en attente`
      },
      {
        label: 'Taux de Validation',
        value: this.calculerTaux(validees, total),
        color: 'success',
        icon: 'fa-check-double',
        description: `${validees} validées`
      }
    ];
  }

  // Méthode utilitaire pour calculer un taux
  calculerTaux(valeur: number, total: number): number {
    if (total === 0) return 0;
    return Math.round((valeur / total) * 100);
  }

  private loadUserInfo(): void {
    const currentUser = this.authService.getCurrentUser();
    if (currentUser) {
      this.userName = currentUser.nom || currentUser.username || 'Utilisateur';
      this.userRole = currentUser.roles || 'USER';
    }
  }

  private loadDashboardData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    // Charger les stats et les activités en parallèle
    this.dashboardService.getAllStats()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (stats) => {
          this.stats = stats;
          this.updateCharts();
          this.calculerTauxPerformance();

          this.isLoading = false;
        },
        error: (error) => {
          console.error('Erreur chargement stats:', error);
          this.errorMessage = 'Erreur lors du chargement des statistiques';
          this.isLoading = false;
        }
      });

    // Charger les activités récentes
    this.dashboardService.getRecentActivities()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (activities) => {
          this.recentActivities = activities;
        },
        error: (error) => {
          console.error('Erreur chargement activités:', error);
        }
      });

    // Charger les données mensuelles
    this.loadMonthlyData();
  }

  private loadMonthlyData(): void {
    this.dashboardService.getMonthlyStats()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (monthlyData) => {
          this.monthlyChartData.datasets[0].data = monthlyData;
          this.chart?.update();
        },
        error: (error) => {
          console.error('Erreur chargement données mensuelles:', error);
        }
      });
  }

  // Mettez à jour la méthode updateCharts pour recalculer les taux
  private updateCharts(): void {
    // Mettre à jour le graphique des planifications
    this.planificationChartData.datasets[0].data = [
      this.stats.planificationsRealisees,
      this.stats.planificationsNonRealisees,
      this.stats.planificationsEnCours
    ];

    // Mettre à jour le graphique de distribution
    this.distributionChartData.datasets[0].data = [
      this.stats.totalFiliales,
      this.stats.totalClients,
      this.stats.totalAgences,
      this.stats.totalUrgences
    ];

    // Mettre à jour le graphique des urgences
    this.urgenceChartData.datasets[0].data = [
      this.stats.urgencesOuvertes,
      this.stats.urgencesCloturees,
      this.stats.urgencesUrgentes
    ];

    // Recalculer les taux de performance
    this.calculerTauxPerformance();

    // Rafraîchir les graphiques
    this.chart?.update();
  }

  getWelcomeMessage(): string {
    const hour = this.today.getHours();
    let greeting = '';

    if (hour < 12) greeting = 'Bonjour';
    else if (hour < 18) greeting = 'Bon après-midi';
    else greeting = 'Bonsoir';

    return `${greeting}, ${this.userName} !`;
  }

  getCurrentDate(): string {
    return this.today.toLocaleDateString('fr-FR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  refreshData(): void {
    this.loadDashboardData();
  }

  // Méthode utilitaire pour formater les pourcentages
  getPercentage(value: number, total: number): string {
    if (total === 0) return '0%';
    return ((value / total) * 100).toFixed(1) + '%';
  }
}
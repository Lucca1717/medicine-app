import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  IonApp,
  IonHeader,
  IonIcon,
  IonLabel,
  IonSelect,
  IonSelectOption,
  IonTabBar,
  IonTabButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { calendarOutline, heartOutline, homeOutline, listOutline, timerOutline } from 'ionicons/icons';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, startWith, switchMap } from 'rxjs';
import { CurrentUserService } from './core/services/current-user.service';
import { UsersApiService } from './core/services/users-api.service';
import { User } from './core/models/medication-manager';

addIcons({ calendarOutline, heartOutline, homeOutline, listOutline, timerOutline });

@Component({
  selector: 'app-root',
  standalone: true,
  styleUrl: './app.scss',
  imports: [
    IonApp,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonSelect,
    IonSelectOption,
    IonLabel,
    IonTabBar,
    IonTabButton,
    IonIcon,
      RouterOutlet,
    RouterLink,
    RouterLinkActive,
  ],
  template: `
    <ion-app>
      <ion-header>
        <ion-toolbar>
          <ion-title>Medication Manager</ion-title>
          <div class="user-picker" slot="end">
            <span class="user-picker-label">Current user</span>
            <ion-select
              aria-label="Select user"
              [value]="currentUserId()"
              (ionChange)="onUserChange($event.detail.value)"
            >
              @if (users().length === 0) {
                <ion-select-option value="create">Create user</ion-select-option>
              } @else {
                <ion-select-option value="">No user selected</ion-select-option>
              }
              @for (user of users(); track user.id) {
                <ion-select-option [value]="user.id">{{ user.name }}</ion-select-option>
              }
            </ion-select>
          </div>
        </ion-toolbar>
      </ion-header>

      <div class="route-content">
        <router-outlet></router-outlet>
      </div>

      <ion-tab-bar aria-label="Main navigation" slot="bottom">
        <ion-tab-button tab="today" routerLink="/today" routerLinkActive="active-tab" ariaCurrentWhenActive="page">
          <ion-icon name="home-outline"></ion-icon>
          <ion-label>Today</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="my-medications" routerLink="/my-medications" routerLinkActive="active-tab" ariaCurrentWhenActive="page">
          <ion-icon name="heart-outline"></ion-icon>
          <ion-label>My Meds</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="schedule" routerLink="/schedule" routerLinkActive="active-tab" ariaCurrentWhenActive="page">
          <ion-icon name="calendar-outline"></ion-icon>
          <ion-label>Schedule</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="intake-records" routerLink="/intake-records" routerLinkActive="active-tab" ariaCurrentWhenActive="page">
          <ion-icon name="timer-outline"></ion-icon>
          <ion-label>Intake</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="catalog" routerLink="/catalog" routerLinkActive="active-tab" ariaCurrentWhenActive="page">
          <ion-icon name="list-outline"></ion-icon>
          <ion-label>Catalog</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-app>
  `,
})
export class App {
  readonly currentUserService = inject(CurrentUserService);
  readonly currentUserId = this.currentUserService.selectedUserId;
  readonly users = signal<User[]>([]);
  protected router = inject(Router);
  constructor(usersApi: UsersApiService) {
    usersApi.changes
      .pipe(
        startWith(undefined),
        switchMap(() => usersApi.list().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((users) => this.users.set(users));
  }

  onUserChange(value: string): void {
    if (value === 'create') {
      void this.router.navigateByUrl('/users/new');
      return;
    }
    this.currentUserService.setSelectedUserId(value || null);
    if (value) {
      this.router.navigateByUrl('/my-medications');
    }
  }
}

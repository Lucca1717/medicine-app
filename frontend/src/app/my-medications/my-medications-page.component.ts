import { DatePipe, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonButton,
  IonChip,
  IonContent,
  IonFab,
  IonFabButton,
  IonIcon,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addOutline, checkmarkCircleOutline, ellipseOutline, timeOutline } from 'ionicons/icons';
import { Observable, finalize, forkJoin } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IntakeRecordResponse,
  IntakeStatus,
  MedicationPeriodResponse,
  MedicationResponse,
  PeriodResponse,
  UnitResponse,
  UserMedicationResponse,
} from '../core/models/medication-manager';
import { CurrentUserService } from '../core/services/current-user.service';
import {
  IntakeRecordsApiService,
  MedicationPeriodsApiService,
  MedicationsApiService,
  PeriodsApiService,
} from '../core/services/resource-api.service';
import { UserMedicationsApiService } from '../core/services/user-medications-api.service';
import { UnitsCacheService } from '../core/services/units-cache.service';
import { ResourceActionsService } from '../core/services/resource-actions.service';

addIcons({ addOutline, checkmarkCircleOutline, ellipseOutline, timeOutline });
registerLocaleData(localePt, 'pt-BR');

interface DashboardDose {
  key: string;
  record: IntakeRecordResponse;
  persisted: boolean;
  medicationName: string;
  dosage: string;
  quantity: string;
  periodName: string;
  periodTime: string;
}

interface CalendarDay {
  key: string;
  label: string;
  date: number;
}

@Component({
  selector: 'app-my-medications-page',
  standalone: true,
  styleUrl: './my-medications-page.component.scss',
  imports: [
    DatePipe,
    RouterLink,
    IonContent,
    IonButton,
    IonChip,
    IonIcon,
    IonFab,
    IonFabButton,
  ],
  template: `
    <ion-content>
      <main class="page-shell today-page" lang="pt-BR">
        <header class="welcome">
          <h1>{{ selectedDate() === todayKey ? 'Hoje' : 'Doses do dia' }}</h1>
          <p>{{ selectedDate() + 'T00:00:00' | date: 'EEEE, d MMMM' : undefined : 'pt-BR' }}</p>
        </header>

        <nav class="date-strip" aria-label="Selecionar dia">
          @for (day of weekDays(); track day.key) {
            <button
              type="button"
              class="date-button"
              [class.selected]="day.key === selectedDate()"
              [attr.aria-current]="day.key === selectedDate() ? 'date' : null"
              [attr.aria-label]="day.label + ' ' + day.date"
              (click)="selectedDate.set(day.key)"
            >
              <span>{{ day.label }}</span>
              <strong>{{ day.date }}</strong>
            </button>
          }
        </nav>

        @if (!currentUserId()) {
          <section class="empty-state surface-card">
            <ion-icon name="ellipse-outline" aria-hidden="true"></ion-icon>
            <h2>Selecione um usuário</h2>
            <p class="muted">Escolha o usuário atual no topo para carregar o plano.</p>
          </section>
        } @else if (selectedDoses().length === 0) {
          <section class="empty-state surface-card">
            <ion-icon name="time-outline" aria-hidden="true"></ion-icon>
            <h2>Nenhuma dose neste dia</h2>
          </section>
        } @else {
          <section class="progress-card" aria-labelledby="progress-title">
            <h2 id="progress-title" aria-live="polite">{{ takenCount() }} de {{ selectedDoses().length }} doses tomadas</h2>
            <progress [value]="takenCount()" [max]="selectedDoses().length" aria-labelledby="progress-title"></progress>
          </section>
          @for (group of doseGroups(); track group.name) {
            <section class="dose-group" [attr.aria-labelledby]="'group-' + group.name">
              <div class="group-heading">
                <h2 [id]="'group-' + group.name">{{ group.name }}</h2>
                <span class="muted">{{ group.doses.length }} {{ group.doses.length === 1 ? 'dose' : 'doses' }}</span>
              </div>
              @for (dose of group.doses; track dose.key) {
                <article class="dose-card surface-card">
                  <div class="dose-content">
                    <div class="dose-topline">
                      <span class="dose-time">{{ dose.periodTime }}</span>
                      <ion-chip [class]="'status-chip status-' + dose.record.status.toLowerCase()">
                        {{ statusLabel(dose.record.status) }}
                      </ion-chip>
                    </div>
                    <h3>{{ dose.medicationName }}</h3>
                    <p class="dose-detail">{{ dose.dosage }} · <strong>{{ dose.quantity }} por dose</strong></p>
                    <p class="muted">{{ dose.periodName }}</p>
                    <div class="dose-action">
                    @if (undoableDoses().has(dose.record.id) && dose.record.status === 'TAKEN') {
                      <ion-button class="undo-button" fill="outline" expand="block"
                        [disabled]="savingDoses().has(dose.key)"
                        (click)="undoDose(dose)"
                        [attr.aria-label]="'Desfazer registro de ' + dose.medicationName + ', ' + dose.periodTime">
                        Desfazer
                      </ion-button>
                    } @else if (dose.record.status !== 'TAKEN') {
                      <ion-button
                        class="take-button"
                        expand="block"
                        size="default"
                        [disabled]="savingDoses().has(dose.key)"
                        (click)="takeDose(dose)"
                        [attr.aria-label]="'Marcar como tomado: ' + dose.medicationName + ', ' + dose.periodTime"
                      >
                        <ion-icon slot="start" name="checkmark-circle-outline"></ion-icon>
                        {{ savingDoses().has(dose.key) ? 'Salvando…' : 'Marcar como tomado' }}
                      </ion-button>
                    }
                    </div>
                  </div>
                </article>
              }
            </section>
          }

        }
      </main>
      @if (currentUserId()) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button routerLink="/my-medications/new" aria-label="Adicionar medicamento">
            <ion-icon name="add-outline"></ion-icon>
          </ion-fab-button>
        </ion-fab>
      }
    </ion-content>
  `,
})
export class MyMedicationsPageComponent {
  private readonly currentUser = inject(CurrentUserService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly userMedicationsApi = inject(UserMedicationsApiService);
  private readonly medicationsApi = inject(MedicationsApiService);
  private readonly periodsApi = inject(PeriodsApiService);
  private readonly medicationPeriodsApi = inject(MedicationPeriodsApiService);
  private readonly intakesApi = inject(IntakeRecordsApiService);
  private readonly unitsCache = inject(UnitsCacheService);
  private readonly router = inject(Router);
  private readonly actions = inject(ResourceActionsService);

  readonly currentUserId = this.currentUser.selectedUserId;
  readonly items = signal<UserMedicationResponse[]>([]);
  readonly medications = signal<MedicationResponse[]>([]);
  readonly periods = signal<PeriodResponse[]>([]);
  readonly medicationPeriods = signal<MedicationPeriodResponse[]>([]);
  readonly records = signal<IntakeRecordResponse[]>([]);
  readonly units = this.unitsCache.units;
  readonly today = new Date();
  readonly todayKey = this.dateKey(this.today);
  readonly selectedDate = signal(this.todayKey);
  readonly undoableDoses = signal(new Map<string, DashboardDose>());
  readonly savingDoses = signal(new Set<string>());
  readonly weekDays = computed<CalendarDay[]>(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(this.today);
    date.setDate(this.today.getDate() - 2 + index);
    return { key: this.dateKey(date), label: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), date: date.getDate() };
  }));
  readonly selectedDoses = computed(() => this.records()
    .filter((record) => this.dateKey(new Date(record.scheduledAt)) === this.selectedDate())
    .map((record) => this.toDose(record, true))
    .filter((dose): dose is DashboardDose => dose !== null)
    .concat(this.medicationPeriods()
      .filter((scheduled) => this.items().some((item) => item.id === scheduled.userMedicationId && item.active))
      .map((scheduled) => {
        const period = this.periods().find((item) => item.id === scheduled.periodId);
        if (!period) return null;
        const scheduledAt = this.scheduledAt(this.selectedDate(), period.time);
        const hasRecord = this.records().some((record) =>
          record.medicationPeriodId === scheduled.id && this.dateKey(new Date(record.scheduledAt)) === this.selectedDate());
        return hasRecord ? null : this.toDose({
          id: `pending-${scheduled.id}-${this.selectedDate()}`,
          medicationPeriodId: scheduled.id,
          scheduledAt,
          takenAt: null,
          quantityValue: null,
          quantityUnitId: null,
          status: 'PENDING',
        }, false);
      })
      .filter((dose): dose is DashboardDose => dose !== null))
    .sort((a, b) => a.periodTime.localeCompare(b.periodTime) || a.key.localeCompare(b.key)));
  readonly takenCount = computed(() => this.selectedDoses().filter((dose) => dose.record.status === 'TAKEN').length);
  readonly doseGroups = computed(() => {
    const groups = [
      { name: 'Manhã', doses: [] as DashboardDose[] },
      { name: 'Tarde', doses: [] as DashboardDose[] },
      { name: 'Noite', doses: [] as DashboardDose[] },
    ];
    for (const dose of this.selectedDoses()) {
      const hour = Number(dose.periodTime.slice(0, 2));
      const group = hour < 12 ? groups[0] : hour < 18 ? groups[1] : groups[2];
      group.doses.push(dose);
    }
    return groups.filter((group) => group.doses.length > 0);
  });

  constructor() {
    this.unitsCache.load().pipe(takeUntilDestroyed()).subscribe();
    this.medicationsApi.list().pipe(takeUntilDestroyed()).subscribe((items) => this.medications.set(items));
    effect(() => this.loadForUser(this.currentUserId()));
  }

  private loadForUser(userId: string | null): void {
    if (!userId) {
      this.items.set([]); this.periods.set([]); this.medicationPeriods.set([]); this.records.set([]);
      return;
    }
    forkJoin({
      items: this.userMedicationsApi.listForUser(userId),
      periods: this.periodsApi.list({ userId }),
      medicationPeriods: this.medicationPeriodsApi.list(),
      records: this.intakesApi.list(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ items, periods, medicationPeriods, records }) => {
      const itemIds = new Set(items.map((item) => item.id));
      const periodIds = new Set(periods.map((period) => period.id));
      const ownedMedicationPeriods = medicationPeriods.filter((item) => itemIds.has(item.userMedicationId) && periodIds.has(item.periodId));
      const ownedMedicationPeriodIds = new Set(ownedMedicationPeriods.map((item) => item.id));
      this.items.set(items);
      this.periods.set(periods);
      this.medicationPeriods.set(ownedMedicationPeriods);
      this.records.set(records.filter((record) => ownedMedicationPeriodIds.has(record.medicationPeriodId)));
    });
  }

  private toDose(record: IntakeRecordResponse, persisted: boolean): DashboardDose | null {
    const medicationPeriod = this.medicationPeriods().find((item) => item.id === record.medicationPeriodId);
    const period = this.periods().find((item) => item.id === medicationPeriod?.periodId);
    const userMedication = this.items().find((item) => item.id === medicationPeriod?.userMedicationId);
    const medication = this.medications().find((item) => item.id === userMedication?.medicationId);
    if (!medicationPeriod || !period || !medication) return null;
    return {
      key: `${record.medicationPeriodId}-${new Date(record.scheduledAt).toISOString()}`,
      record,
      persisted,
      medicationName: medication.name,
      dosage: `${medication.dosageValue} ${this.unitAbbreviation(medication.dosageUnitId)}`,
      quantity: `${medicationPeriod.quantityValue} ${this.unitAbbreviation(medicationPeriod.quantityUnitId)}`,
      periodName: period.name,
      periodTime: period.time.slice(0, 5),
    };
  }

  takeDose(dose: DashboardDose): void {
    if (this.savingDoses().has(dose.key)) return;

    const previous = dose.record;
    const request = {
      medicationPeriodId: previous.medicationPeriodId,
      scheduledAt: previous.scheduledAt,
      takenAt: new Date().toISOString(),
      quantityValue: dose.record.quantityValue ?? Number(dose.quantity.split(' ')[0]),
      quantityUnitId: dose.record.quantityUnitId ?? this.medicationPeriods().find((item) => item.id === previous.medicationPeriodId)?.quantityUnitId ?? null,
      status: 'TAKEN' as IntakeStatus,
    };
    const operation = dose.persisted
      ? this.intakesApi.update(previous.id, request)
      : this.intakesApi.create(request);
    const userId = this.currentUserId();
    this.savingDoses.update((keys) => new Set(keys).add(dose.key));
    operation.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.clearSavingDose(dose.key)),
    ).subscribe({
      next: (updated) => {
        if (this.currentUserId() !== userId) return;
        this.undoableDoses.update((items) => new Map(items).set(updated.id, dose));
        this.records.update((records) => dose.persisted
          ? records.map((record) => record.id === updated.id ? updated : record)
          : [...records, updated]);
      },
      error: (error: unknown) => this.actions.failure(error),
    });
  }

  undoDose(dose: DashboardDose): void {
    const previous = this.undoableDoses().get(dose.record.id);
    if (!previous || this.savingDoses().has(dose.key)) return;

    const userId = this.currentUserId();
    const id = dose.record.id;
    const { id: previousId, ...request } = previous.record;
    const operation: Observable<IntakeRecordResponse | void> = previous.persisted
      ? this.intakesApi.update(previousId, request)
      : this.intakesApi.delete(id);

    this.savingDoses.update((keys) => new Set(keys).add(dose.key));
    operation.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.clearSavingDose(dose.key)),
    ).subscribe({
      next: (restored) => {
        this.undoableDoses.update((items) => {
          const remaining = new Map(items);
          remaining.delete(id);
          return remaining;
        });
        if (this.currentUserId() !== userId) return;
        this.records.update((records) => restored
          ? records.map((record) => record.id === id ? restored : record)
          : records.filter((record) => record.id !== id));
      },
      error: (error: unknown) => this.actions.failure(error),
    });
  }

  private clearSavingDose(key: string): void {
    this.savingDoses.update((keys) => {
      const remaining = new Set(keys);
      remaining.delete(key);
      return remaining;
    });
  }

  statusLabel(status: IntakeStatus): string {
    return { TAKEN: 'Tomado', PENDING: 'Pendente', SKIPPED: 'Pulado', OVERDUE: 'Atrasado' }[status];
  }

  medicationName(id: string): string {
    return this.medications().find((medication) => medication.id === id)?.name ?? 'Medicamento';
  }

  medicationDosage(id: string): string {
    const medication = this.medications().find((item) => item.id === id);
    return medication ? `${medication.dosageValue} ${this.unitAbbreviation(medication.dosageUnitId)}` : '';
  }

  unitAbbreviation(id: string): string {
    return this.units().find((unit: UnitResponse) => unit.id === id)?.abbreviation ?? '';
  }

  edit(id: string): void {
    void this.router.navigate(['/my-medications', id, 'edit']);
  }

  private dateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private scheduledAt(dateKey: string, time: string): string {
    return new Date(`${dateKey}T${time.slice(0, 5)}:00`).toISOString();
  }
}

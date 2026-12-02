import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MedicationsCacheService } from '../../core/services/medications-cache.service';
import { MedicationFormPageComponent } from './medication-form-page.component';

describe('MedicationFormPageComponent', () => {
  it('prefills the saved record even when the catalog cache contains only a newly created medication', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'saved' }) } } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const saved = { name: 'Saved medication', dosageValue: 5, dosageUnitId: 'mg' };
    const added = { ...saved, name: 'New medication' };
    TestBed.inject(MedicationsCacheService).create(added).subscribe();
    http.expectOne('/api/medications').flush({ id: 'new', ...added });

    const fixture = TestBed.createComponent(MedicationFormPageComponent);
    http.expectOne('/api/units').flush([]);
    http.expectOne('/api/medications/saved').flush({ id: 'saved', ...saved });
    expect(fixture.componentInstance.form.getRawValue()).toEqual(saved);
    http.verify();
  });

  it('requires a positive dosage value and a dosage unit', async () => {
    await TestBed.configureTestingModule({
      imports: [MedicationFormPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(MedicationFormPageComponent);
    const component = fixture.componentInstance;
    expect(component.form.invalid).toBe(true);
    component.form.patchValue({ name: 'Dipyrone', dosageValue: 500, dosageUnitId: 'unit-1' });
    expect(component.form.valid).toBe(true);
    component.form.controls.dosageValue.setValue(0);
    expect(component.form.invalid).toBe(true);
  });
});

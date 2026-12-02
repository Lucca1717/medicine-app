import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { App } from './app';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UsersApiService } from './core/services/users-api.service';

@Component({ template: '' })
class TestPage {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: 'today', component: TestPage }, { path: 'catalog', component: TestPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(HttpTestingController).expectOne('/api/users').flush([]);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the app title', async () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(HttpTestingController).expectOne('/api/users').flush([]);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Medication Manager');
  });

  it('refreshes the user picker after a successful write instead of on navigation', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    http.expectOne('/api/users').flush([]);
    fixture.detectChanges();

    await router.navigateByUrl('/today');
    await router.navigateByUrl('/catalog');
    http.expectNone('/api/users');

    const user = { id: 'new-user', name: 'Test User', email: 'user@example.test' };
    TestBed.inject(UsersApiService).create({ ...user, password: null }).subscribe();
    http.expectOne({ method: 'POST', url: '/api/users' }).flush(user);
    http.expectOne({ method: 'GET', url: '/api/users' }).flush([user]);
    expect(fixture.componentInstance.users()).toEqual([user]);
    http.verify();
  });
});

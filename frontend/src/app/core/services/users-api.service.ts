import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Subject, tap } from 'rxjs';
import { ApiBaseService } from './api-base.service';
import { User, UserRequest } from '../models/medication-manager';

@Injectable({ providedIn: 'root' })
export class UsersApiService extends ApiBaseService<User, UserRequest> {
  private readonly mutations = new Subject<void>();
  readonly changes = this.mutations.asObservable();

  constructor(http: HttpClient) {
    super(http, 'users');
  }

  override create(request: UserRequest) {
    return super.create(request).pipe(tap(() => this.mutations.next()));
  }

  override update(id: string, request: UserRequest) {
    return super.update(id, request).pipe(tap(() => this.mutations.next()));
  }

  override delete(id: string) {
    return super.delete(id).pipe(tap(() => this.mutations.next()));
  }
}

import { Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from './return-url';

interface DemoAccount {
  role: string;
  email: string;
  can: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'Analyst', email: 'analyst@example.com', can: 'Creates, edits and submits records' },
  { role: 'Reviewer', email: 'reviewer@example.com', can: 'Approves or rejects submissions' },
  { role: 'Admin', email: 'admin@example.com', can: 'Manages users (read-only on records)' },
];

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule],
  templateUrl: './login-page.html',
})
export class LoginPage {
  /** Bound from the query string by the router (withComponentInputBinding). */
  readonly returnUrl = input<string>();
  readonly expired = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly demoAccounts = environment.demoLogins ? DEMO_ACCOUNTS : [];
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.auth
      .login(email, password)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
        error: (err: unknown) => this.error.set(apiErrorMessage(err)),
      });
  }

  protected useDemo(account: DemoAccount): void {
    this.form.setValue({ email: account.email, password: environment.demoPassword });
    this.submit();
  }

}

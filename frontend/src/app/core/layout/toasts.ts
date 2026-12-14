import { Component, inject } from '@angular/core';
import { ToastService } from '../toast/toast.service';

@Component({
  selector: 'app-toasts',
  template: `
    <div class="toasts" role="status" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <div class="toast" [class]="'toast toast-' + toast.tone">
          <span>{{ toast.text }}</span>
          <button type="button" class="toast-close" aria-label="Dismiss" (click)="toastService.dismiss(toast.id)">×</button>
        </div>
      }
    </div>
  `,
})
export class Toasts {
  protected readonly toastService = inject(ToastService);
}

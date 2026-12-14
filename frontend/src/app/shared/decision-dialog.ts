import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

/** A small modal that asks to confirm an action, with an optional or required comment. */
@Component({
  selector: 'app-decision-dialog',
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    <!-- No close-on-backdrop-click: a stray click must not throw away a typed reason. -->
    <div class="overlay">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="decision-title">
        <h2 id="decision-title">{{ heading() }}</h2>
        <p class="muted">{{ message() }}</p>
        <div class="field">
          <label for="decision-comment">
            {{ commentLabel() }}
            @if (commentRequired()) {
              <span class="req" aria-hidden="true">*</span>
            }
          </label>
          <textarea
            #box
            id="decision-comment"
            class="input"
            rows="3"
            maxlength="500"
            [value]="comment()"
            (input)="comment.set($any($event.target).value)"
          ></textarea>
          @if (error(); as message) {
            <div class="field-error">{{ message }}</div>
          } @else if (commentRequired()) {
            <div class="field-hint">At least 3 characters, so the analyst knows what to fix.</div>
          }
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" [disabled]="busy()" (click)="dismissed.emit()">Cancel</button>
          <button
            type="button"
            class="btn"
            [class.btn-danger]="tone() === 'danger'"
            [class.btn-success]="tone() === 'success'"
            [disabled]="busy() || !valid()"
            (click)="confirmed.emit(comment().trim())"
          >
            {{ busy() ? 'Working…' : confirmLabel() }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class DecisionDialog {
  readonly heading = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input('Confirm');
  readonly tone = input<'success' | 'danger'>('success');
  readonly commentLabel = input('Comment (optional)');
  readonly commentRequired = input(false);
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<string>();
  readonly dismissed = output<void>();

  protected readonly comment = signal('');
  protected readonly valid = computed(
    () => !this.commentRequired() || this.comment().trim().length >= 3,
  );

  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected onEscape(): void {
    if (!this.busy()) this.dismissed.emit();
  }
}

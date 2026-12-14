import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DecisionDialog } from './decision-dialog';

describe('DecisionDialog', () => {
  let fixture: ComponentFixture<DecisionDialog>;
  let el: HTMLElement;
  const confirmed: string[] = [];
  let dismissed = 0;

  async function render(inputs: Record<string, unknown>): Promise<void> {
    fixture = TestBed.createComponent(DecisionDialog);
    fixture.componentRef.setInput('heading', 'Reject BOLT-1');
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.componentInstance.confirmed.subscribe((c) => confirmed.push(c));
    fixture.componentInstance.dismissed.subscribe(() => dismissed++);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function type(text: string): Promise<void> {
    const box = el.querySelector('textarea')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  const confirmButton = () => el.querySelectorAll<HTMLButtonElement>('.dialog-actions button')[1]!;

  beforeEach(() => {
    confirmed.length = 0;
    dismissed = 0;
  });

  it('needs a reason of at least 3 characters when one is required, and sends it trimmed', async () => {
    await render({ commentRequired: true, confirmLabel: 'Reject', tone: 'danger' });
    expect(confirmButton().disabled).toBe(true);

    await type('  ok ');
    expect(confirmButton().disabled).toBe(true);

    await type('  Price is wrong  ');
    expect(confirmButton().disabled).toBe(false);
    expect(confirmButton().classList).toContain('btn-danger');

    confirmButton().click();
    expect(confirmed).toEqual(['Price is wrong']);
  });

  it('lets an optional comment stay empty', async () => {
    await render({ confirmLabel: 'Approve' });
    expect(confirmButton().disabled).toBe(false);
    confirmButton().click();
    expect(confirmed).toEqual(['']);
  });

  it('closes on Escape, but not while the request is running', async () => {
    await render({ busy: true });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dismissed).toBe(0);
    expect(confirmButton().textContent).toContain('Working…');

    fixture.componentRef.setInput('busy', false);
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dismissed).toBe(1);
  });

  it('shows the API error', async () => {
    await render({ error: 'This approval was already decided' });
    expect(el.querySelector('.field-error')?.textContent).toContain('already decided');
  });
});

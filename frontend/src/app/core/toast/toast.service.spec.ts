import { ToastService } from './toast.service';

describe('ToastService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows messages and hides each one after a few seconds', () => {
    const toasts = new ToastService();
    toasts.success('Saved');
    vi.advanceTimersByTime(2000);
    toasts.error('Failed');

    expect(toasts.toasts().map((t) => [t.text, t.tone])).toEqual([
      ['Saved', 'success'],
      ['Failed', 'error'],
    ]);

    vi.advanceTimersByTime(2000);
    expect(toasts.toasts().map((t) => t.text)).toEqual(['Failed']);
    vi.advanceTimersByTime(2000);
    expect(toasts.toasts()).toEqual([]);
  });

  it('can be closed early', () => {
    const toasts = new ToastService();
    toasts.show('Hello');
    toasts.dismiss(toasts.toasts()[0]!.id);
    expect(toasts.toasts()).toEqual([]);
  });
});

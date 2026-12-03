import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { AttendanceService, type WorkHoliday } from './attendance.service';

@Component({
  selector: 'app-work-calendar',
  standalone: true,
  template: `
    <section class="panel work-calendar" aria-label="Work calendar">
      <h2 class="section-title">Work calendar</h2>
      <p class="muted">Monday–Saturday are working days. Sunday is weekly off.</p>
      <nav aria-label="Calendar month">
        <button class="button button--secondary" type="button" (click)="changeMonth(-1)" aria-label="Previous month">‹</button>
        <strong>{{ monthLabel() }}</strong>
        <button class="button button--secondary" type="button" (click)="changeMonth(1)" aria-label="Next month">›</button>
      </nav>
      @if (result().status === 'loading') {
        <p role="status">Loading holidays…</p>
      } @else if (result().status === 'error') {
        <p class="notice" role="alert">Could not load holidays for this month.</p>
        <button class="button button--outline" type="button" (click)="retryLoad()">Retry</button>
      } @else {
        <div class="calendar">
          @for (weekday of weekdays; track weekday) {
            <span class="weekday">{{ weekday }}</span>
          }
          @for (day of days(); track $index) {
            @if (day) {
              <span [class.off]="day.off" [class.holiday]="day.holiday"
                [attr.aria-label]="day.date + ' ' + (day.holiday || (day.off ? 'Weekly off' : 'Working day'))">
                {{ day.number }}
              </span>
            } @else {
              <span></span>
            }
          }
        </div>
        @if (result().holidays.length) {
          <h3>Company holidays</h3>
          <ul>
            @for (holiday of result().holidays; track holiday.date) {
              <li><time [attr.datetime]="holiday.date">{{ holiday.date.slice(-2) }}</time> <span>{{ holiday.name }}</span></li>
            }
          </ul>
        } @else {
          <p class="muted">No additional holidays this month.</p>
        }
      }
    </section>
  `,
  styles: [`
    .work-calendar { display: grid; gap: 12px; }
    .work-calendar > p { font-size: .86rem; }
    nav { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    nav button { min-width: 44px; min-height: 44px; padding: 0; font-size: 1.45rem; }
    .calendar { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); gap: 4px; }
    .calendar span { display: grid; min-height: 32px; place-items: center; border-radius: 8px; background: var(--canvas); font-size: .84rem; }
    .calendar span:empty, .calendar .weekday { background: transparent; }
    .calendar .weekday { color: var(--muted); font-size: clamp(.62rem, 2.5vw, .75rem); font-weight: 700; }
    .calendar .off { background: var(--green-soft); color: var(--green-deep); }
    .calendar .holiday { background: var(--yellow); color: #252314; font-weight: 800; }
    h3 { font-size: .95rem; }
    ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
    li { display: flex; align-items: center; gap: 9px; padding: 7px 10px; border-radius: 9px; background: var(--canvas); font-size: .85rem; overflow-wrap: anywhere; }
    li time { display: grid; min-width: 26px; min-height: 26px; place-items: center; border-radius: 6px; background: var(--yellow); color: #252314; font-weight: 800; }
  `],
})
export class WorkCalendarComponent {
  private api = inject(AttendanceService);
  private month = signal(new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit',
  }).format(new Date()));
  private retry = signal(0);
  readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  private request = computed(() => ({ month: this.month(), retry: this.retry() }));
  readonly result = toSignal(toObservable(this.request).pipe(
    switchMap(({ month }) => this.api.getWorkCalendar(month).pipe(
      map(({ data }) => ({ status: 'ready' as const, holidays: data })),
      startWith({ status: 'loading' as const, holidays: [] as WorkHoliday[] }),
      catchError(() => of({ status: 'error' as const, holidays: [] as WorkHoliday[] })),
    )),
  ), { initialValue: { status: 'loading', holidays: [] as WorkHoliday[] } });

  readonly monthLabel = computed(() => new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC', year: 'numeric', month: 'long',
  }).format(new Date(`${this.month()}-01`)));

  readonly days = computed(() => {
    const first = new Date(`${this.month()}-01`);
    const offset = (first.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const holidays = new Map(this.result().holidays.map(({ date, name }) => [date, name]));
    return Array.from({ length: offset + count }, (_, index) => {
      const number = index - offset + 1;
      if (number < 1) return null;
      const date = `${this.month()}-${String(number).padStart(2, '0')}`;
      return { date, number, off: index % 7 === 6, holiday: holidays.get(date) };
    });
  });

  changeMonth(delta: number) {
    const first = new Date(`${this.month()}-01`);
    first.setUTCMonth(first.getUTCMonth() + delta);
    this.month.set(first.toISOString().slice(0, 7));
  }

  retryLoad() {
    this.retry.update((value) => value + 1);
  }
}

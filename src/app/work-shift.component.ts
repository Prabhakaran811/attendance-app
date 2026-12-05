import { Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, interval } from 'rxjs';
import { AttendanceService, type ShiftAction, type ShiftState } from './attendance.service';

@Component({
  selector: 'app-work-shift',
  standalone: true,
  template: `
    <section class="panel shift" aria-label="Work shift">
      <h2 class="section-title">Work shift</h2>
      @if (error()) { <p class="notice" role="alert">{{ error() }}</p> }
      @if (state(); as current) {
        @if (current.shift; as shift) {
          <p class="state" [class.state--paused]="shift.pausedFor" [class.state--closed]="shift.endedAt" role="status">
            {{ shift.endedAt ? (shift.closedAutomatically ? 'Automatically checked out' : 'Checked out')
              : shift.pausedFor ? 'On ' + shift.pausedFor.toLowerCase() : 'Working' }}
          </p>
          <dl class="totals">
            <div><dt>Worked</dt><dd>{{ duration(shift.workedSeconds) }}</dd></div>
            <div><dt>Break</dt><dd>{{ duration(shift.breakSeconds) }}</dd></div>
            <div><dt>Lunch</dt><dd>{{ duration(shift.lunchSeconds) }}</dd></div>
          </dl>
          <dl class="times">
            <div><dt>Check in</dt><dd>{{ time(shift.startedAt) }}</dd></div>
            @if (shift.endedAt) {
              <div><dt>Check out</dt><dd>{{ time(shift.endedAt) }}</dd></div>
            } @else {
              <div><dt>Automatic check-out</dt><dd>{{ time(shift.autoOutAt) }}</dd></div>
            }
          </dl>
          @if (!shift.endedAt) {
            <div class="controls">
              @if (shift.pausedFor) {
                <button class="button button--accent shift-primary control-wide" type="button" [disabled]="busy()" (click)="change('resume')">
                  <span class="action-icon action-icon--play" aria-hidden="true"></span> Resume work
                </button>
              } @else {
                <button class="button button--secondary shift-control" type="button" [disabled]="busy()" (click)="change('start-break')">
                  <span class="action-icon action-icon--pause" aria-hidden="true"></span> Start break
                </button>
                <button class="button button--secondary shift-control" type="button" [disabled]="busy()" (click)="change('start-lunch')">
                  <span class="action-icon action-icon--lunch" aria-hidden="true"></span> Start lunch
                </button>
              }
              <button class="button button--outline shift-control control-wide" type="button" [disabled]="busy()" (click)="change('clock-out')">
                <span class="action-icon action-icon--stop" aria-hidden="true"></span> Check out
              </button>
            </div>
          }
          @if (shift.pauses.length) {
            <h3 class="activity-title">Breaks and lunch</h3>
            <ul>
              @for (pause of shift.pauses; track $index) {
                <li>
                  <strong>{{ pause.kind }}</strong>
                  <span>{{ time(pause.startedAt) }}{{ pause.endedAt ? ' – ' + time(pause.endedAt) : ' · In progress' }}</span>
                </li>
              }
            </ul>
          }
        }
        @if (current.canClockIn) {
          @if (!current.shift) { <p class="muted">Check in when you start work.</p> }
          <div class="controls">
            <button class="button button--accent shift-primary control-wide" type="button" [disabled]="busy()" (click)="change('clock-in')">
              <span class="action-icon action-icon--play" aria-hidden="true"></span> Check in
            </button>
          </div>
        }
      } @else if (busy()) {
        <p role="status">Loading your shift…</p>
      } @else {
        <button class="button button--outline" type="button" (click)="refresh()">Retry</button>
      }
    </section>
  `,
  styles: [`
    .shift { display: grid; justify-items: start; gap: 14px; }
    .state { display: inline-flex; align-items: center; gap: 7px; padding: 4px 10px; border-radius: 20px; background: var(--green-soft); color: var(--green-deep); font-size: .8rem; font-weight: 800; }
    .state::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    .state--paused { background: #fff3c8; color: #624800; }
    .state--closed { background: var(--canvas); color: var(--muted); }
    .totals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; width: 100%; }
    .totals div { min-width: 0; padding: 10px 8px; border-radius: 12px; background: var(--canvas); }
    .totals div:first-child { background: var(--green); color: #fff; }
    .totals dt { font-size: .77rem; }
    .totals dd { font-size: clamp(.84rem, 3.8vw, 1.34rem); font-weight: 800; font-variant-numeric: tabular-nums; }
    .times { width: 100%; border-block: 1px solid var(--line); padding-block: 7px; }
    .times div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 3px 16px; padding: 4px 0; font-size: .84rem; }
    .times dt { color: var(--muted); }
    .times dd { font-weight: 750; }
    .controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
    .control-wide, .controls :only-child { grid-column: 1 / -1; }
    .shift-primary { min-height: 54px; gap: 10px; font-size: 1rem; }
    .shift-control { gap: 7px; padding-inline: 8px; font-size: .87rem; }
    .action-icon { display: inline-block; flex: 0 0 auto; width: 12px; height: 12px; }
    .action-icon--play { width: 0; height: 0; border-block: 6px solid transparent; border-left: 9px solid currentColor; }
    .action-icon--pause { width: 9px; border-inline: 3px solid currentColor; }
    .action-icon--lunch { height: 8px; border: 1.5px solid currentColor; border-radius: 2px 2px 8px 8px; }
    .action-icon--stop { background: currentColor; border-radius: 2px; width: 9px; height: 9px; }
    .activity-title { font-size: .95rem; }
    ul { display: grid; gap: 7px; width: 100%; margin: 0; padding: 0; list-style: none; }
    li { display: grid; padding: 8px 10px; border-left: 3px solid var(--yellow); border-radius: 0 8px 8px 0; background: var(--canvas); font-size: .82rem; }
    li span { color: var(--muted); }
  `],
})
export class WorkShiftComponent implements OnInit {
  private api = inject(AttendanceService);
  private destroyRef = inject(DestroyRef);
  readonly token = input.required<string>();
  readonly sessionExpired = output<void>();
  readonly state = signal<ShiftState | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  private mutation = 0;
  private formatter = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
  });

  ngOnInit() {
    this.refresh();
    interval(15_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.state() && !this.busy()) this.refresh(true);
    });
  }

  refresh(background = false) {
    const mutation = this.mutation;
    if (!background) this.busy.set(true);
    this.api.getShift(this.token()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (!background) this.busy.set(false); }),
    ).subscribe({
      next: ({ data }) => {
        if (mutation === this.mutation) this.state.set(data);
      },
      error: (error: HttpErrorResponse) => {
        if (!background || error.status === 401) this.handleError(error);
      },
    });
  }

  change(action: ShiftAction) {
    if (this.busy()) return;
    this.mutation++;
    this.busy.set(true);
    this.error.set('');
    this.api.updateShift(this.token(), action).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: ({ data }) => this.state.set(data),
      error: (error: HttpErrorResponse) => this.handleError(error),
    });
  }

  private handleError(error: HttpErrorResponse) {
    if (error.status === 401) {
      this.sessionExpired.emit();
      return;
    }
    if (error.status === 409 && error.error?.data) this.state.set(error.error.data);
    this.error.set(error.error?.message || 'Could not update your shift. Try again.');
  }

  time(value: string) {
    return `${this.formatter.format(new Date(value))} IST`;
  }

  duration(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }
}

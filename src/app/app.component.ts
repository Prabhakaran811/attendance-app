import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AttendanceService, type EmployeeSession } from './attendance.service';
import { WorkCalendarComponent } from './work-calendar.component';
import { EmployeeTasksComponent } from './employee-tasks.component';
import { WorkShiftComponent } from './work-shift.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, WorkCalendarComponent, EmployeeTasksComponent, WorkShiftComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  private api = inject(AttendanceService);
  private destroyRef = inject(DestroyRef);
  session = signal<EmployeeSession | null>(null);
  loading = signal(false);
  error = signal('');
  page = signal<'attendance' | 'tasks' | 'calendar'>('attendance');

  employeeCode = '';

  login() {
    if (this.loading()) return;
    const employeeCode = this.employeeCode.trim().toUpperCase();
    if (!employeeCode) {
      this.error.set('Enter your employee code.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    this.api.login(employeeCode).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ data }) => this.session.set(data),
      error: (err) => {
        this.error.set(err?.error?.message || 'Could not sign in. Try again.');
      },
    });
  }

  expireSession() {
    this.logout();
    this.error.set('Your session has expired. Sign in again.');
  }

  logout() {
    this.session.set(null);
    this.employeeCode = '';
    this.error.set('');
    this.page.set('attendance');
  }

}

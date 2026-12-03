import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AttendanceService } from './attendance.service';

type Step = 'login' | 'mark' | 'done';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  private api = inject(AttendanceService);

  step = signal<Step>('login');
  loading = signal(false);
  error = signal('');
  message = signal('');

  employeeCode = '';
  employeeId = '';
  employeeName = '';
  department = '';
  designation = '';
  today = new Date().toDateString();

  private todayKey(id: string) {
    return `attendance_${id}_${new Date().toISOString().slice(0, 10)}`;
  }

  login() {
    if (!this.employeeCode.trim()) {
      this.error.set('Please enter your employee code');
      return;
    }
    this.error.set('');
    this.loading.set(true);

    this.api.getEmployeeByCode(this.employeeCode).subscribe({
      next: (res) => {
        this.loading.set(false);
        console.log('Employee data:', res.data);
        this.employeeId = res.data._id;
        this.employeeName = res.data.employeeName;
        this.department = res.data.department;
        this.designation = res.data.designation;

        // already marked today on this device
        if (localStorage.getItem(this.todayKey(this.employeeId))) {
          this.message.set('You already marked present today');
          this.step.set('done');
        } else {
          this.step.set('mark');
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Invalid employee code or server error');
      }
    });
  }

  markPresent() {
    this.error.set('');
    this.loading.set(true);

    this.api.markAttendance(this.employeeId).subscribe({
      next: (res) => {
        this.loading.set(false);
        localStorage.setItem(this.todayKey(this.employeeId), '1');
        this.message.set(res.message || 'Attendance marked successfully');
        this.step.set('done');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Could not mark attendance');
      }
    });
  }

  logout() {
    this.employeeCode = '';
    this.employeeId = '';
    this.error.set('');
    this.message.set('');
    this.step.set('login');
  }
}
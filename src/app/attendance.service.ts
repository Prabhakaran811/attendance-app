import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';

export interface EmployeeChoice {
  _id: string;
  employeeCode: string;
  employeeName: string;
}

export interface EmployeeSession {
  token: string;
  employee: EmployeeChoice & { department: string; designation: string };
}

export const TASK_STATUSES = ['Pending', 'In progress', 'Completed'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];

export interface EmployeeTask {
  _id: string;
  title: string;
  description: string;
  status: TaskStatus;
  scheduledAt?: string;
  assignee: EmployeeChoice | null;
  assignedBy: EmployeeChoice | null;
}

export interface WorkHoliday {
  date: string;
  name: string;
}

export type ShiftAction = 'clock-in' | 'start-break' | 'start-lunch' | 'resume' | 'clock-out';
export type PauseKind = 'Break' | 'Lunch';

export interface ShiftState {
  canClockIn: boolean;
  asOf: string;
  shift: {
    startedAt: string;
    endedAt: string | null;
    autoOutAt: string;
    closedAutomatically: boolean;
    pausedFor: PauseKind | null;
    pauses: { kind: PauseKind; startedAt: string; endedAt: string | null }[];
    workedSeconds: number;
    breakSeconds: number;
    lunchSeconds: number;
  } | null;
}

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;
  private workspace = `${this.base}/api/employee-workspace`;

  private auth(token: string) {
    return { headers: { Authorization: `Bearer ${token}` } };
  }

  getWorkCalendar(month: string) {
    return this.http.get<{ data: WorkHoliday[] }>(`${this.base}/api/work-calendar`, { params: { month } });
  }

  login(employeeCode: string) {
    return this.http.post<{ data: EmployeeSession }>(`${this.workspace}/login`, { employeeCode });
  }

  getShift(token: string) {
    return this.http.get<{ data: ShiftState }>(`${this.workspace}/shift`, this.auth(token));
  }

  updateShift(token: string, action: ShiftAction) {
    return this.http.post<{ data: ShiftState }>(`${this.workspace}/shift`, { action }, this.auth(token));
  }

  getTasks(token: string) {
    return this.http.get<{ data: { reports: EmployeeChoice[]; tasks: EmployeeTask[] } }>(
      `${this.workspace}/tasks`, this.auth(token),
    );
  }

  createTask(token: string, task: { title: string; description: string; assignee?: string; scheduledAt?: string }) {
    return this.http.post<{ data: EmployeeTask }>(`${this.workspace}/tasks`, task, this.auth(token));
  }

  updateTask(token: string, id: string, status: TaskStatus) {
    return this.http.patch<{ data: EmployeeTask }>(
      `${this.workspace}/tasks/${id}/status`, { status }, this.auth(token),
    );
  }
}

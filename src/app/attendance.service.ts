import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface EmployeeResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    employeeCode: string;
    employeeName: string;
    department: string;
    designation: string;
  };
}

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private http = inject(HttpClient);
  private base = "https://veyon-erp-server.onrender.com"; 

  getEmployeeByCode(code: string) {
    return this.http.get<EmployeeResponse>(
      `${this.base}/api/employees/code/${encodeURIComponent(code.trim())}`
    );
  }

  markAttendance(employeeId: string) {
    return this.http.post<{ success: boolean; message: string }>(
      `${this.base}/api/employee-leaves/attendance/mark`,
      { employeeId }
    );
  }
}
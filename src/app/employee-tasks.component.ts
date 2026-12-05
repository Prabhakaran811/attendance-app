import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, type Observable } from 'rxjs';
import {
  AttendanceService, TASK_STATUSES, type EmployeeChoice, type EmployeeSession,
  type EmployeeTask, type TaskStatus,
} from './attendance.service';

type TaskView = 'mine' | 'team';
type TaskEditor = 'personal' | 'assignment';

@Component({
  selector: 'app-employee-tasks',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="task-page" aria-labelledby="tasks-title">
      <div class="task-page-heading">
        <h2 class="section-title" id="tasks-title">{{ history() ? 'Task History' : 'Tasks' }}</h2>
        @if (ready() && !editor()) {
          <button class="button button--outline" type="button" (click)="history.set(!history())">
            {{ history() ? 'Back to tasks' : 'Task History' }}
          </button>
        }
      </div>
      @if (error()) { <p class="notice" role="alert">{{ error() }}</p> }
      @if (notice()) { <p class="success" role="status">{{ notice() }}</p> }
      @if (!ready()) {
        @if (busy()) { <p role="status">Loading tasks…</p> }
        @else { <button class="button button--outline" type="button" (click)="load()">Retry</button> }
      } @else {
        @if (editor(); as mode) {
          <form class="panel task-form" (ngSubmit)="save(mode)">
            <h3>{{ mode === 'personal' ? 'New personal task' : 'Assign task' }}</h3>
            @if (mode === 'assignment') {
              <label for="task-assignee">Employee</label>
              <select class="field-control" id="task-assignee" name="assignee" [(ngModel)]="assignee" required>
                <option value="">Select a direct report</option>
                @for (employee of reports(); track employee._id) {
                  <option [value]="employee._id">{{ employee.employeeName }} · {{ employee.employeeCode }}</option>
                }
              </select>
            }
            <label for="task-title">Task title</label>
            <input class="field-control" id="task-title" name="title" maxlength="120" [(ngModel)]="title" required />
            <label for="task-description">Details</label>
            <textarea class="field-control" id="task-description" name="description" maxlength="2000" [(ngModel)]="description"></textarea>
            @if (mode === 'personal') {
              <div class="schedule-fields">
                <div>
                  <label for="task-scheduled-date">Date</label>
                  <input class="field-control" id="task-scheduled-date" name="scheduledDate" type="date"
                    [(ngModel)]="scheduledDate" required />
                </div>
                <div>
                  <label for="task-scheduled-time">Time (IST)</label>
                  <input class="field-control" id="task-scheduled-time" name="scheduledTime" type="time"
                    [(ngModel)]="scheduledTime" required />
                </div>
              </div>
            }
            <div class="form-actions">
              <button class="button button--outline" type="button" (click)="closeEditor()" [disabled]="busy()">Cancel</button>
              <button class="button button--accent" [disabled]="busy() || !title.trim() || (mode === 'personal' ? !scheduledDate || !scheduledTime : !assignee)">
                {{ busy() ? 'Saving…' : mode === 'personal' ? 'Schedule task' : 'Assign task' }}
              </button>
            </div>
          </form>
        } @else if (!history()) {
          <div class="task-actions" [class.task-actions--manager]="reports().length">
            <button class="button button--accent" type="button" (click)="openEditor('personal')">+ New personal task</button>
            @if (reports().length) {
              <button class="button button--secondary" type="button" (click)="openEditor('assignment')">Assign task</button>
            }
          </div>
        }

        @if (reports().length) {
          <nav class="task-views" aria-label="Task lists">
            <button type="button" [attr.aria-pressed]="view() === 'mine'" (click)="view.set('mine')">
              My tasks <span>{{ mine().length }}</span>
            </button>
            <button type="button" [attr.aria-pressed]="view() === 'team'" (click)="view.set('team')">
              Direct reports <span>{{ team().length }}</span>
            </button>
          </nav>
        }

        @if (view() === 'mine') {
          @if (!reports().length) { <h3 class="list-title">My tasks</h3> }
          @for (task of mine(); track task._id) {
            <article class="panel task-item">
              <div class="task-heading">
                <h4>{{ task.title }}</h4>
                <span class="task-status" [attr.data-status]="task.status">{{ task.status }}</span>
              </div>
              @if (task.scheduledAt) {
                <p>Scheduled for <time [attr.datetime]="task.scheduledAt">{{ formatSchedule(task.scheduledAt) }}</time></p>
              }
              @if (task.assignedBy && task.assignedBy._id !== session().employee._id) {
                <p>Assigned by {{ task.assignedBy.employeeName }}</p>
              }
              @if (task.description) { <p class="task-description">{{ task.description }}</p> }
              @if (!history()) {
                <label class="status-label" [attr.for]="'status-' + task._id">Update status</label>
                <select class="field-control status-control" [id]="'status-' + task._id" [ngModel]="task.status"
                  (ngModelChange)="update(task, $event)" [disabled]="busy()">
                  @for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }
                </select>
              }
            </article>
          } @empty { <p class="panel muted">{{ history() ? 'No completed tasks yet.' : 'No active tasks.' }}</p> }
        } @else {
          @for (group of teamGroups(); track group.employee._id) {
            <section class="report-group" [attr.aria-label]="group.employee.employeeName + ' tasks'">
              <div class="report-heading">
                <div>
                  <h3>{{ group.employee.employeeName }}</h3>
                  <p>{{ group.employee.employeeCode }}</p>
                </div>
                <span>{{ group.tasks.length }} {{ group.tasks.length === 1 ? 'task' : 'tasks' }}</span>
              </div>
              @for (task of group.tasks; track task._id) {
                <article class="panel task-item">
                  <div class="task-heading">
                    <h4>{{ task.title }}</h4>
                    <span class="task-status" [attr.data-status]="task.status">{{ task.status }}</span>
                  </div>
                  @if (task.scheduledAt) {
                    <p>Scheduled for <time [attr.datetime]="task.scheduledAt">{{ formatSchedule(task.scheduledAt) }}</time></p>
                  }
                  @if (task.assignedBy?._id === session().employee._id) {
                    <p>Assigned by you</p>
                  } @else if (task.assignedBy?._id === group.employee._id) {
                    <p>Personal task</p>
                  } @else if (task.assignedBy) {
                    <p>Assigned by {{ task.assignedBy.employeeName }}</p>
                  }
                  @if (task.description) { <p class="task-description">{{ task.description }}</p> }
                </article>
              } @empty { <p class="panel muted">{{ history() ? 'No completed tasks for this employee.' : 'No active tasks for this employee.' }}</p> }
            </section>
          }
        }
      }
    </section>
  `,
  styles: [`
    .task-page, .report-group { display: grid; gap: 10px; min-width: 0; }
    .task-page-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .task-page-heading .button { min-height: 44px; padding-inline: 10px; font-size: .82rem; }
    .task-actions, .form-actions { display: grid; gap: 8px; }
    .task-actions--manager, .form-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .task-actions .button, .form-actions .button { padding-inline: 8px; font-size: .86rem; }
    .task-views { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 4px; border: 1px solid var(--line); border-radius: 13px; background: var(--surface); }
    .task-views button { min-height: 44px; padding: 5px; border: 0; border-radius: 9px; background: transparent; color: var(--muted); font-weight: 750; font-size: .84rem; }
    .task-views button[aria-pressed="true"] { background: var(--green-soft); color: var(--green-deep); }
    .task-views span { margin-left: 3px; font-variant-numeric: tabular-nums; }
    .task-form h3, .task-item h4 { font-size: 1rem; line-height: 1.35; overflow-wrap: anywhere; }
    .task-form label, .status-label { display: block; margin: 10px 0 4px; font-size: .78rem; font-weight: 750; }
    .schedule-fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 8px; }
    .schedule-fields .field-control { max-width: 100%; }
    .schedule-fields input::-webkit-date-and-time-value { min-width: 0; text-align: left; }
    @media (min-width: 480px) { .schedule-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .form-actions { margin-top: 14px; }
    .task-item { padding: 13px 14px; }
    .task-heading, .report-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px 10px; flex-wrap: wrap; }
    .task-heading h4 { flex: 1 1 120px; }
    .task-status { display: inline-block; padding: 3px 8px; border-radius: 20px; background: #fff3c8; color: #624800; font-size: .69rem; font-weight: 800; white-space: nowrap; }
    .task-status[data-status="In progress"] { background: #e6eff9; color: #224e79; }
    .task-status[data-status="Completed"], .success { background: var(--green-soft); color: var(--green-deep); }
    .success { padding: 8px 12px; border-radius: 9px; font-size: .84rem; }
    .task-item p, .report-heading p { margin-top: 4px; color: var(--muted); overflow-wrap: anywhere; font-size: .82rem; }
    .task-description { white-space: pre-wrap; }
    .status-control { min-height: 44px; }
    .report-heading { padding: 9px 11px; border-radius: 11px; background: var(--green-soft); color: var(--green-deep); }
    .report-heading h3, .list-title { font-size: .94rem; overflow-wrap: anywhere; }
    .report-heading span { font-size: .78rem; font-weight: 750; }
  `],
})
export class EmployeeTasksComponent implements OnInit {
  private api = inject(AttendanceService);
  private destroyRef = inject(DestroyRef);
  readonly session = input.required<EmployeeSession>();
  readonly sessionExpired = output<void>();
  readonly statuses = TASK_STATUSES;
  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly editor = signal<TaskEditor | null>(null);
  readonly view = signal<TaskView>('mine');
  readonly history = signal(false);
  readonly reports = signal<EmployeeChoice[]>([]);
  private tasks = signal<EmployeeTask[]>([]);
  private visibleTasks = computed(() => {
    const history = this.history();
    return this.tasks().filter((task) => (task.status === 'Completed') === history);
  });
  readonly mine = computed(() => this.visibleTasks().filter((task) => task.assignee?._id === this.session().employee._id));
  readonly teamGroups = computed(() => {
    const tasksByEmployee = new Map<string, EmployeeTask[]>();
    for (const task of this.visibleTasks()) {
      if (!task.assignee) continue;
      const id = task.assignee._id;
      const list = tasksByEmployee.get(id) ?? [];
      list.push(task);
      tasksByEmployee.set(id, list);
    }
    return this.reports().map((employee) => ({ employee, tasks: tasksByEmployee.get(employee._id) ?? [] }));
  });
  readonly team = computed(() => this.teamGroups().flatMap((group) => group.tasks));
  title = '';
  description = '';
  scheduledDate = '';
  scheduledTime = '';
  assignee = '';
  private scheduleFormatter = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
  });

  ngOnInit() {
    this.load();
  }

  load() {
    this.request(this.api.getTasks(this.session().token), ({ data }) => {
      this.reports.set(data.reports);
      this.tasks.set(data.tasks);
      this.ready.set(true);
    });
  }

  openEditor(mode: TaskEditor) {
    this.error.set('');
    this.notice.set('');
    this.editor.set(mode);
  }

  closeEditor() {
    this.editor.set(null);
    this.error.set('');
    this.title = '';
    this.description = '';
    this.scheduledDate = '';
    this.scheduledTime = '';
    this.assignee = '';
  }

  save(mode: TaskEditor) {
    if (!this.title.trim() || (mode === 'personal' ? !this.scheduledDate || !this.scheduledTime : !this.assignee)) return;
    const task = { title: this.title, description: this.description };
    const scheduledAt = mode === 'personal' ? new Date(`${this.scheduledDate}T${this.scheduledTime}+05:30`) : undefined;
    if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
      this.error.set('Enter a valid date and time.');
      return;
    }
    this.request(this.api.createTask(this.session().token, {
      ...task,
      ...(scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : { assignee: this.assignee }),
    }), ({ data }) => {
      this.tasks.update((tasks) => [data, ...tasks]);
      this.closeEditor();
      this.view.set(mode === 'personal' ? 'mine' : 'team');
      this.notice.set(mode === 'personal' ? 'Personal task scheduled.' : 'Task assigned.');
    });
  }

  formatSchedule(value: string) {
    return `${this.scheduleFormatter.format(new Date(value))} IST`;
  }

  update(task: EmployeeTask, status: TaskStatus) {
    if (task.status === status) return;
    this.request(this.api.updateTask(this.session().token, task._id, status), ({ data }) => {
      this.tasks.update((tasks) => tasks.map((item) => item._id === data._id ? data : item));
    });
  }

  private request<T>(request: Observable<T>, next: (value: T) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next,
      error: (err) => {
        if (err.status === 401) this.sessionExpired.emit();
        else this.error.set(err?.error?.message || 'Could not complete the task request.');
      },
    });
  }
}

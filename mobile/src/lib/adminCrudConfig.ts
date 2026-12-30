import { CrudField } from '@/components/AdminCrudSheet';

export type CrudModuleKey =
  | 'departments'
  | 'classes'
  | 'subjects'
  | 'exams'
  | 'meetings'
  | 'bookings'
  | 'helpdesk'
  | 'delegations';

export interface CrudModuleConfig {
  endpoint: string;
  singular: string;
  canEdit: boolean;
  fields: CrudField[];
}

export const ADMIN_CRUD_CONFIG: Record<CrudModuleKey, CrudModuleConfig> = {
  departments: {
    endpoint: '/admin/departments',
    singular: 'Department',
    canEdit: true,
    fields: [
      { key: 'name', label: 'Department Name', placeholder: 'e.g. Computer Science', required: true },
      { key: 'code', label: 'Code', placeholder: 'e.g. CS', required: true },
      { key: 'branch_code', label: 'Branch Code', placeholder: 'Optional' },
      { key: 'staff_count', label: 'Staff Count', placeholder: '0', keyboardType: 'numeric' },
    ],
  },
  classes: {
    endpoint: '/admin/classes',
    singular: 'Class',
    canEdit: true,
    fields: [
      { key: 'name', label: 'Class Name', placeholder: 'e.g. B.Sc CS A', required: true },
      { key: 'department_id', label: 'Department ID', placeholder: 'e.g. 1', required: true, keyboardType: 'numeric' },
      { key: 'program_type', label: 'Program (UG/PG)', placeholder: 'UG' },
      { key: 'batch_year', label: 'Batch Year', placeholder: 'e.g. 2024-2027' },
      { key: 'year', label: 'Year', placeholder: 'I / II / III' },
      { key: 'block', label: 'Block', placeholder: 'e.g. Main Block' },
      { key: 'floor', label: 'Floor', placeholder: 'e.g. 1' },
    ],
  },
  subjects: {
    endpoint: '/admin/subjects',
    singular: 'Subject',
    canEdit: true,
    fields: [
      { key: 'code', label: 'Subject Code', placeholder: 'e.g. CS301', required: true },
      { key: 'name', label: 'Subject Name', placeholder: 'e.g. Data Structures', required: true },
      { key: 'department_id', label: 'Department ID', placeholder: 'e.g. 1', required: true, keyboardType: 'numeric' },
      { key: 'credits', label: 'Credits', placeholder: '4', keyboardType: 'numeric' },
      { key: 'lecture_hours_per_week', label: 'Hours / Week', placeholder: '5', keyboardType: 'numeric' },
      { key: 'year', label: 'Year', placeholder: 'I / II / III' },
      { key: 'sem', label: 'Semester', placeholder: 'e.g. 1' },
    ],
  },
  exams: {
    endpoint: '/admin/exams',
    singular: 'Exam',
    canEdit: true,
    fields: [
      { key: 'exam_name', label: 'Exam Name', placeholder: 'e.g. CIA I', required: true },
      { key: 'exam_date', label: 'Exam Date (YYYY-MM-DD)', placeholder: '2026-12-28', required: true },
      { key: 'session', label: 'Session', placeholder: 'FN / AN' },
      { key: 'start_time', label: 'Start Time', placeholder: '09:30' },
      { key: 'end_time', label: 'End Time', placeholder: '12:30' },
      { key: 'room_no', label: 'Room No', placeholder: 'e.g. 101' },
      { key: 'notes', label: 'Notes', placeholder: 'Optional', multiline: true },
    ],
  },
  meetings: {
    endpoint: '/admin/meetings',
    singular: 'Meeting',
    canEdit: true,
    fields: [
      { key: 'title', label: 'Title', placeholder: 'e.g. Dept Review Meeting', required: true },
      { key: 'meeting_date', label: 'Date (YYYY-MM-DD)', placeholder: '2026-12-28', required: true },
      { key: 'start_time', label: 'Start Time', placeholder: '10:30' },
      { key: 'venue', label: 'Venue', placeholder: 'Conference Hall' },
      { key: 'agenda', label: 'Agenda', placeholder: 'Brief agenda...', multiline: true },
    ],
  },
  bookings: {
    endpoint: '/admin/bookings',
    singular: 'Booking',
    canEdit: true,
    fields: [
      { key: 'purpose', label: 'Purpose', placeholder: 'e.g. Seminar Hall Booking', required: true },
      { key: 'description', label: 'Description', placeholder: 'Details...', multiline: true },
    ],
  },
  helpdesk: {
    endpoint: '/admin/helpdesk',
    singular: 'Ticket',
    canEdit: true,
    fields: [
      { key: 'subject', label: 'Subject', placeholder: 'e.g. Projector issue', required: true },
      { key: 'description', label: 'Description', placeholder: 'Describe issue...', required: true, multiline: true },
      { key: 'category', label: 'Category', placeholder: 'it / general / electrical' },
      { key: 'location', label: 'Location', placeholder: 'Room 204' },
      { key: 'priority', label: 'Priority', placeholder: 'low / medium / high / urgent' },
    ],
  },
  delegations: {
    endpoint: '/admin/delegations',
    singular: 'Delegation',
    canEdit: false,
    fields: [
      { key: 'from_employee_id', label: 'From Employee ID', placeholder: 'e.g. 5', required: true, keyboardType: 'numeric' },
      { key: 'to_employee_id', label: 'To Employee ID', placeholder: 'e.g. 12', required: true, keyboardType: 'numeric' },
      { key: 'department_id', label: 'Department ID', placeholder: 'Optional', keyboardType: 'numeric' },
      { key: 'starts_on', label: 'Start Date (YYYY-MM-DD)', placeholder: '2026-12-27', required: true },
      { key: 'ends_on', label: 'End Date (YYYY-MM-DD)', placeholder: '2026-12-30', required: true },
      { key: 'reason', label: 'Reason', placeholder: 'Optional', multiline: true },
    ],
  },
};

export function isCrudModule(view: string): view is CrudModuleKey {
  return Object.prototype.hasOwnProperty.call(ADMIN_CRUD_CONFIG, view);
}

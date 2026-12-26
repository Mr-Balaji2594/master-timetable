export interface DepartmentOption {
  id: number;
  name: string;
}

export interface MobileUser {
  id: number;
  emp_id: string;
  name: string;
  designation: string | null;
  role: 'staff' | 'office_admin' | 'hod' | 'vice_principal' | 'principal' | 'admin' | string;
  department_id: number | null;
  department_name: string | null;
  email: string | null;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  photo_path: string | null;
  managed_department_ids: number[];
  acts_as_hod: boolean;
  is_management: boolean;
  is_admin: boolean;
  has_totp: boolean;
}

export interface BootstrapPayload {
  user: MobileUser;
  permissions: Record<string, boolean>;
  settings: Record<string, unknown>;
  unread_notifications_count: number;
}

export interface LoginResponse {
  success: boolean;
  requires_totp: boolean;
  challenge_token?: string;
  expires_in?: number;
  employee?: {
    emp_id: string;
    name: string;
  };
  token?: string;
  token_type?: string;
  data?: BootstrapPayload;
  code?: string;
  message?: string;
}

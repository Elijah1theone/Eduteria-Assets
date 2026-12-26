// ============================================================
// Central Type Definitions for Asset Management System
// ============================================================

export interface AssetHistoryEntry {
  date: string;
  action: string;
  by: string;
  details?: string;
}

export interface AssetAttachment {
  name: string;
  url: string;
  type: string; // MIME type, e.g. "image/jpeg", "application/pdf"
  uploadedAt: string;
  uploadedBy: string;
  storagePath: string;
}

export interface Asset {
  id: string;
  type: string;
  vendor?: string;
  details: string;
  assignedTo: string;
  status: 'Active' | 'In Storage' | string;
  warehouse?: string;
  // Financial & Pro Features
  purchaseDate?: string;
  purchasePrice?: number;
  lifespanMonths?: number;
  nextMaintenanceDate?: string;
  
  logs?: MaintenanceLog[];
  history?: AssetHistoryEntry[];
  attachments?: AssetAttachment[];
}

export interface MaintenanceLog {
  date: string;
  entry: string;
}

export interface Employee {
  id: string;
  empId?: string;
  name: string;
  mobile?: string;
  department?: string;
  role?: string;
  floor?: string;
  center?: string;
}

export interface FireExtinguisher {
  id: string;
  location: string;
  vendor?: string;
  type: string;
  capacity?: string;
  expiry?: string;
  nextMaintenanceDate?: string; // New pro feature
  status?: string;
}

export interface ActivityLogEntry {
  id: string;
  user: string;
  action: string;
  timestamp: any; // Firestore Timestamp
  avatar?: string;
}

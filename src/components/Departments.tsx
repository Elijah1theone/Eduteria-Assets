import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Building2, Plus, Trash2, Monitor, Users, X, UserPlus } from 'lucide-react';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db, auth } from '../firebase';
import {
  subscribeDepartments,
  saveDepartment,
  removeDepartment,
  mergeDepartmentNames,
  type Department,
} from '../utils/departments';
import type { Asset, Employee, AssetHistoryEntry } from '../types';

interface DepartmentsProps {
  employees?: Employee[];
  globalAssets?: Asset[];
  logActivity?: (action: string) => Promise<void>;
}

const Departments = ({ employees = [], globalAssets = [], logActivity }: DepartmentsProps) => {
  const [savedDepartments, setSavedDepartments] = useState<Department[]>([]);
  const [newDeptName, setNewDeptName] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [assignDept, setAssignDept] = useState<string | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState('');

  useEffect(() => {
    const unsub = subscribeDepartments(setSavedDepartments);
    return () => unsub();
  }, []);

  const departmentNames = mergeDepartmentNames(savedDepartments, employees);

  const makeHistoryEntry = (action: string, details?: string): AssetHistoryEntry => {
    const user = auth.currentUser;
    const by = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    const entry: AssetHistoryEntry = { date: new Date().toLocaleString(), action, by };
    if (details) entry.details = details;
    return entry;
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const added = await saveDepartment(newDeptName);
      if (logActivity) await logActivity(`added department ${added}`);
      toast.success(`Department "${added}" added!`);
      setNewDeptName('');
      setIsAddOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add department.');
    }
  };

  const handleDeleteDepartment = async (dept: Department) => {
    if (!window.confirm(`Remove saved department "${dept.name}"?`)) return;
    try {
      await removeDepartment(dept.id);
      if (logActivity) await logActivity(`removed department ${dept.name}`);
      toast.success(`Department "${dept.name}" removed.`);
    } catch {
      toast.error('Failed to remove department.');
    }
  };

  const handleAssignAssetToDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignDept || !selectedAssetId) return;
    const targetLabel = `Department: ${assignDept}`;
    const historyEntry = makeHistoryEntry(`Assigned to ${targetLabel}`);
    try {
      await updateDoc(doc(db, 'assets', String(selectedAssetId)), {
        assignedTo: targetLabel,
        status: 'Active',
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`assigned asset ${selectedAssetId} to ${targetLabel}`);
      toast.success(`Asset ${selectedAssetId} assigned to ${assignDept}!`);
      setAssignDept(null);
      setSelectedAssetId('');
    } catch {
      toast.error('Failed to assign asset to department.');
    }
  };

  const handleUnassignDeptAsset = async (assetId: string, deptName: string) => {
    const historyEntry = makeHistoryEntry('Returned to storage', `Unassigned from Department: ${deptName}`);
    try {
      await updateDoc(doc(db, 'assets', String(assetId)), {
        assignedTo: 'Unassigned',
        status: 'In Storage',
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`unassigned asset ${assetId} from Department: ${deptName}`);
      toast.success(`Asset ${assetId} returned to storage.`);
    } catch {
      toast.error('Failed to unassign asset.');
    }
  };

  const assignableAssets = globalAssets.filter(a => a.assignedTo === 'Unassigned' || a.status === 'In Storage');

  return (
    <>
      <div className="top-bar">
        <h1 className="header-title">Departments</h1>
        <div className="action-buttons">
          <button className="btn btn-primary" onClick={() => setIsAddOpen(true)}>
            <Plus size={16} /> Add Department
          </button>
        </div>
      </div>

      <div className="content-area">
        {departmentNames.length === 0 ? (
          <div className="glass-panel" style={{ padding: '48px', textAlign: 'center' }}>
            <Building2 size={40} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
            <h3 style={{ marginBottom: '8px' }}>No Departments Yet</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>
              Create a department to organize employees and assign shared assets to an entire department.
            </p>
            <button className="btn btn-primary" onClick={() => setIsAddOpen(true)}>
              <Plus size={16} /> Add Department
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
            {departmentNames.map((deptName) => {
              const saved = savedDepartments.find(d => d.name.toLowerCase() === deptName.toLowerCase());
              const deptEmployees = employees.filter(e => (e.department || '').trim().toLowerCase() === deptName.toLowerCase());
              const deptAssets = globalAssets.filter(a => a.assignedTo === `Department: ${deptName}`);

              return (
                <div key={deptName} className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(60, 80, 224, 0.12)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Building2 size={18} />
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{deptName}</h3>
                        <div style={{ display: 'flex', gap: '12px', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Users size={12} /> {deptEmployees.length} employees
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Monitor size={12} /> {deptAssets.length} dept assets
                          </span>
                        </div>
                      </div>
                    </div>

                    {saved && (
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '6px 8px', color: '#f87171' }}
                        onClick={() => handleDeleteDepartment(saved)}
                        title="Delete saved department"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                        Department Assets
                      </span>
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                        onClick={() => {
                          setAssignDept(deptName);
                          setSelectedAssetId(assignableAssets[0]?.id || '');
                        }}
                      >
                        <UserPlus size={13} /> Assign Asset
                      </button>
                    </div>

                    {deptAssets.length === 0 ? (
                      <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
                        No assets assigned directly to this department.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                        {deptAssets.map(asset => (
                          <div key={asset.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '0.8125rem' }}>
                            <div>
                              <strong>{asset.id}</strong> <span style={{ color: 'var(--text-muted)' }}>({asset.type})</span>
                            </div>
                            <button
                              className="btn btn-secondary"
                              style={{ padding: '2px 8px', fontSize: '0.75rem', color: '#f87171' }}
                              onClick={() => handleUnassignDeptAsset(asset.id, deptName)}
                            >
                              Unassign
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Department Modal */}
      {isAddOpen && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Add New Department</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setIsAddOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddDepartment}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Department Name *</label>
                  <input
                    required
                    type="text"
                    className="form-control"
                    placeholder="e.g. Content, IT, Accounts, Sales"
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Department</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Assign Asset to Department Modal */}
      {assignDept && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Assign Asset to {assignDept}</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setAssignDept(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAssignAssetToDept}>
              <div className="modal-body">
                {assignableAssets.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                    No unassigned/storage assets available. Add a new asset in <strong>All Assets</strong> or unassign an existing one first.
                  </p>
                ) : (
                  <div className="form-group">
                    <label>Select Unassigned Asset</label>
                    <select
                      className="form-control"
                      value={selectedAssetId}
                      onChange={(e) => setSelectedAssetId(e.target.value)}
                      required
                    >
                      {assignableAssets.map(asset => (
                        <option key={asset.id} value={asset.id}>
                          {asset.id} — {asset.type} ({asset.details})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setAssignDept(null)}>Cancel</button>
                {assignableAssets.length > 0 && (
                  <button type="submit" className="btn btn-primary">Assign to Department</button>
                )}
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default Departments;

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, UserPlus, ClipboardList, Paperclip, History, Info } from 'lucide-react';
import Barcode from 'react-barcode';
import { doc, updateDoc, arrayUnion } from '../lib/mongoClient';
import toast from 'react-hot-toast';
import { db, auth } from '../firebase';
import AssetAttachments from './AssetAttachments';
import type { Asset, AssetHistoryEntry, MaintenanceLog } from '../types';

const MAIN_WAREHOUSE = 'Main Warehouse (Rajeev Nagar)';

interface AssetDetailDrawerProps {
  asset: Asset | null;
  onClose: () => void;
  employees: any[];
  departments: string[];
  onPrintBarcode: (asset: Asset) => void;
  logActivity?: (action: string) => Promise<void>;
}

const AssetDetailDrawer = ({
  asset,
  onClose,
  employees,
  departments,
  onPrintBarcode,
  logActivity,
}: AssetDetailDrawerProps) => {
  const [tab, setTab] = useState<'overview' | 'history' | 'maintenance' | 'attachments'>('overview');
  const [targetAssignee, setTargetAssignee] = useState('');
  const [newLog, setNewLog] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (asset) {
      setTargetAssignee(asset.assignedTo || 'Unassigned');
      setTab('overview');
    }
  }, [asset?.id]);

  if (!asset) return null;

  const makeHistoryEntry = (action: string, details?: string): AssetHistoryEntry => {
    const user = auth.currentUser;
    const by = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    const entry: AssetHistoryEntry = { date: new Date().toLocaleString(), action, by };
    if (details) entry.details = details;
    return entry;
  };

  const handleQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const isStorage = targetAssignee === 'Unassigned';
    const newStatus = isStorage ? 'In Storage' : 'Active';
    const action = isStorage
      ? `Returned to ${MAIN_WAREHOUSE}`
      : `Assigned to ${targetAssignee}`;
    const historyEntry = makeHistoryEntry(action);

    try {
      await updateDoc(doc(db, 'assets', String(asset.id)), {
        assignedTo: targetAssignee,
        status: newStatus,
        warehouse: isStorage ? MAIN_WAREHOUSE : '',
        history: arrayUnion(historyEntry),
      });
      if (logActivity) {
        await logActivity(
          isStorage
            ? `moved asset ${asset.id} to ${MAIN_WAREHOUSE}`
            : `assigned asset ${asset.id} to ${targetAssignee}`
        );
      }
      toast.success(isStorage ? `Moved ${asset.id} to ${MAIN_WAREHOUSE}` : `Assigned ${asset.id} to ${targetAssignee}`);
    } catch {
      toast.error('Failed to update assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLog.trim()) return;
    const logItem: MaintenanceLog = { date: new Date().toLocaleString(), entry: newLog.trim() };
    const historyEntry = makeHistoryEntry('Maintenance log added', newLog.trim());
    try {
      await updateDoc(doc(db, 'assets', String(asset.id)), {
        logs: arrayUnion(logItem),
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`added maintenance log to asset ${asset.id}`);
      toast.success('Maintenance log added');
      setNewLog('');
    } catch {
      toast.error('Failed to add maintenance log.');
    }
  };

  const history = asset.history || [];
  const logs = asset.logs || [];

  return createPortal(
    <div
      className="modal-overlay"
      style={{ justifyContent: 'flex-end', padding: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '480px',
          maxWidth: '95vw',
          height: '100vh',
          borderRadius: 0,
          borderLeft: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-sidebar)',
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{asset.id}</h2>
              <span className={`badge ${asset.status === 'Active' ? 'badge-green' : 'badge-red'}`}>
                {asset.status}
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: 'var(--text-main)' }}>
              {asset.type} • Vendor: {asset.vendor || 'Unknown'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary" style={{ padding: '6px 10px' }} onClick={() => onPrintBarcode(asset)} title="Print Barcode">
              <Printer size={15} />
            </button>
            <button className="btn btn-secondary" style={{ padding: '6px 10px' }} onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Drawer Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', padding: '0 16px', gap: '4px' }}>
          {[
            { id: 'overview', label: 'Overview', icon: Info },
            { id: 'history', label: `History (${history.length})`, icon: History },
            { id: 'maintenance', label: `Logs (${logs.length})`, icon: ClipboardList },
            { id: 'attachments', label: `Files (${asset.attachments?.length || 0})`, icon: Paperclip },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '12px 10px',
                  border: 'none',
                  borderBottom: active ? '2px solid var(--primary)' : '2px solid transparent',
                  background: 'transparent',
                  color: active ? 'var(--text-heading)' : 'var(--text-main)',
                  fontWeight: active ? 600 : 400,
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                }}
              >
                <Icon size={14} /> {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {tab === 'overview' && (
            <>
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-main)', textTransform: 'uppercase', marginBottom: '6px' }}>Specifications / Details</div>
                <div style={{ color: 'var(--text-heading)', fontSize: '0.9rem', lineHeight: 1.5 }}>{asset.details || 'No details provided'}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-main)' }}>Current Holder</div>
                  <div style={{ color: 'var(--text-heading)', fontWeight: 600, marginTop: '4px', fontSize: '0.875rem' }}>
                    {asset.assignedTo === 'Unassigned'
                      ? `📦 ${MAIN_WAREHOUSE}`
                      : asset.assignedTo}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-main)' }}>Purchase Price</div>
                  <div style={{ color: 'var(--text-heading)', fontWeight: 600, marginTop: '4px', fontSize: '0.875rem' }}>
                    {asset.purchasePrice ? `$${asset.purchasePrice}` : 'N/A'}
                  </div>
                </div>
              </div>

              {/* Quick Reassign / Move to Warehouse */}
              <form onSubmit={handleQuickAssign} style={{ padding: '16px', borderRadius: '10px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--text-heading)', fontSize: '0.9rem' }}>
                  <UserPlus size={16} color="var(--primary)" /> Quick Assign / Move to Warehouse
                </div>
                <select
                  className="form-control"
                  value={targetAssignee}
                  onChange={(e) => setTargetAssignee(e.target.value)}
                >
                  <option value="Unassigned">-- {MAIN_WAREHOUSE} (In Storage) --</option>
                  <optgroup label="Whole Department">
                    {departments.map(d => (
                      <option key={d} value={`Department: ${d}`}>🏢 {d} (Whole Department)</option>
                    ))}
                  </optgroup>
                  <optgroup label="Employees">
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.name}>{emp.name}</option>
                    ))}
                  </optgroup>
                </select>

                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Update Assignment'}
                </button>
              </form>

              <div style={{ textAlign: 'center', padding: '12px', background: '#fff', borderRadius: '10px' }}>
                <Barcode value={asset.id} width={1.6} height={54} fontSize={12} />
              </div>
            </>
          )}

          {tab === 'history' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {history.length === 0 ? (
                <p style={{ color: 'var(--text-main)' }}>No audit history recorded yet.</p>
              ) : (
                [...history].reverse().map((h, i) => (
                  <div key={i} style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-heading)', fontSize: '0.875rem' }}>{h.action}</div>
                    {h.details && <div style={{ fontSize: '0.8125rem', color: 'var(--text-main)', marginTop: '4px' }}>{h.details}</div>}
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-main)', marginTop: '6px' }}>
                      By {h.by} • {h.date}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'maintenance' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <form onSubmit={handleAddLog} style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Add maintenance note..."
                  value={newLog}
                  onChange={(e) => setNewLog(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>Add</button>
              </form>
              {logs.length === 0 ? (
                <p style={{ color: 'var(--text-main)' }}>No maintenance logs yet.</p>
              ) : (
                [...logs].reverse().map((l, i) => (
                  <div key={i} style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)' }}>
                    <div style={{ color: 'var(--text-heading)', fontSize: '0.875rem' }}>{l.entry}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-main)', marginTop: '4px' }}>{l.date}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'attachments' && (
            <AssetAttachments
              assetId={asset.id}
              attachments={asset.attachments || []}
              logActivity={logActivity}
            />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AssetDetailDrawer;

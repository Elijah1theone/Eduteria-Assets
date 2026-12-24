import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Download, Upload, Plus, ArrowLeft, UserCircle, X, Edit, ClipboardList, Trash2, Printer, Camera, Paperclip } from 'lucide-react';
import BarcodeScanner from './BarcodeScanner';
import AssetAttachments from './AssetAttachments';
import Barcode from 'react-barcode';
import { db, auth } from '../firebase';
import { collection, onSnapshot, doc, updateDoc, setDoc, arrayUnion } from 'firebase/firestore';
import toast from 'react-hot-toast';
import type { Asset, Employee, AssetHistoryEntry } from '../types';

interface EmployeeProfileProps {
  employee: Employee | null;
  onBack: () => void;
  onUpdateEmployee: (emp: Employee) => void;
  logActivity?: (action: string) => Promise<void>;
}

const EmployeeProfile = ({ employee, onBack, onUpdateEmployee, logActivity }: EmployeeProfileProps) => {

  // Helper to create a history entry (omit undefined fields for Firestore)
  const makeHistoryEntry = (action: string, details?: string): AssetHistoryEntry => {
    const user = auth.currentUser;
    const by = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    const entry: AssetHistoryEntry = { date: new Date().toLocaleString(), action, by };
    if (details !== undefined && details !== '') {
      entry.details = details;
    }
    return entry;
  };
  const [selectedAssetType, setSelectedAssetType] = useState('desktop');
  const [isAssignFormVisible, setIsAssignFormVisible] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [logModalAsset, setLogModalAsset] = useState<Asset | null>(null);
  const [attachmentsAsset, setAttachmentsAsset] = useState<Asset | null>(null);
  const [printingAsset, setPrintingAsset] = useState<Asset | null>(null);
  const [newLogEntry, setNewLogEntry] = useState('');
  const [scannerTarget, setScannerTarget] = useState<string | null>(null);
  const [sortOption, setSortOption] = useState('default');
  const importFileRef = useRef(null);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileFormData, setProfileFormData] = useState({
    empId: '', name: '', mobile: '', department: '', role: '', floor: '', center: ''
  });

  const handleEditProfileClick = () => {
    setProfileFormData({
      empId: employee.empId || '',
      name: employee.name || '',
      mobile: employee.mobile || '',
      department: employee.department || '',
      role: employee.role || '',
      floor: employee.floor || '',
      center: employee.center || ''
    });
    setIsEditingProfile(true);
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    const oldName = employee.name;
    const newName = profileFormData.name;

    if (onUpdateEmployee) {
      onUpdateEmployee({
        ...employee,
        empId: profileFormData.empId,
        name: profileFormData.name,
        mobile: profileFormData.mobile,
        department: profileFormData.department,
        role: profileFormData.role,
        floor: profileFormData.floor,
        center: profileFormData.center
      });
    }

    // If the name changed, update assignedTo on all their assets in Firestore
    if (oldName !== newName) {
      try {
        const assetsToRename = assignedAssets.filter(a => a.assignedTo === oldName);
        await Promise.all(
          assetsToRename.map(a =>
            updateDoc(doc(db, 'assets', String(a.id)), { assignedTo: newName })
          )
        );
      } catch (err) {
        console.error('Failed to update asset assignments after rename:', err);
      }
    }

    setIsEditingProfile(false);
  };


  const assetTypes = [
    { id: 'desktop', label: 'Desktop' },
    { id: 'laptop', label: 'Laptop' },
    { id: 'monitor', label: 'Monitor' },
    { id: 'studio', label: 'Studio Equipment' },
    { id: 'phone', label: 'Phone + SIM' },
    { id: 'tablet', label: 'Tablet' },
    { id: 'ups', label: 'UPS' },
    { id: 'custom', label: 'Custom' },
  ];

  const [assignedAssets, setAssignedAssets] = useState([]);
  const [unassignedAssets, setUnassignedAssets] = useState([]);

  useEffect(() => {
    if (employee) {
      const unsubscribe = onSnapshot(collection(db, 'assets'), (snapshot) => {
        const assetsData = [];
        snapshot.forEach(doc => {
          assetsData.push({ id: doc.id, ...doc.data() });
        });
        
        const userAssets = assetsData.filter(a => a.assignedTo === employee.name);
        setAssignedAssets(userAssets);
        
        const unassigned = assetsData.filter(a => a.assignedTo === 'Unassigned' || !a.assignedTo);
        setUnassignedAssets(unassigned);
      });
      return () => unsubscribe();
    }
  }, [employee]);

  const currentLogAsset = logModalAsset ? 
    (assignedAssets.find(a => a.id === logModalAsset.id) || unassignedAssets.find(a => a.id === logModalAsset.id)) : null;
  const assetLogs = currentLogAsset?.logs || [];

  const handleAddLog = async () => {
    if (!newLogEntry.trim() || !logModalAsset) return;
    const newLog = {
      date: new Date().toLocaleString(),
      entry: newLogEntry
    };
    const historyEntry = makeHistoryEntry('Maintenance log added', newLogEntry);
    try {
      await updateDoc(doc(db, 'assets', String(logModalAsset.id)), {
        logs: arrayUnion(newLog),
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`added maintenance log to asset ${logModalAsset.id}`);
      setNewLogEntry('');
    } catch (err) {
      console.error(err);
    }
  };

  if (!employee) return null;

  const handleExportExcel = () => {
    import('xlsx').then(XLSX => {
      const exportData = assignedAssets.map(a => {
        const row = {
          "Asset ID": a.id,
          "Type": a.type,
          "Vendor": a.vendor || "Unknown",
          "Assigned Employee": employee.name
        };

        if (a.details && a.details !== 'No details provided') {
          const detailsArray = a.details.split(', ');
          detailsArray.forEach(detail => {
            const separatorIndex = detail.indexOf(': ');
            if (separatorIndex !== -1) {
              const key = detail.substring(0, separatorIndex).trim();
              const value = detail.substring(separatorIndex + 2).trim();
              const finalKey = key.toUpperCase() === 'CPU' ? 'PROCESSOR' : key;
              row[finalKey] = value;
            } else {
              row["Other Details"] = (row["Other Details"] ? row["Other Details"] + ", " : "") + detail;
            }
          });
        }
        
        row["Status"] = a.status;
        return row;
      });

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Assigned Assets");
      XLSX.writeFile(wb, `${employee.name.replace(/\s+/g, '_')}_Assets.csv`, { bookType: "csv" });
    });
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    import('xlsx').then(XLSX => {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        const wb = XLSX.read(evt.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws);
        const excludeKeys = new Set(['Asset ID', 'Type', 'Assigned Employee', 'Status', 'Vendor']);
        for (const row of data) {
          const assetId = String(row['Asset ID'] || '').trim();
          if (!assetId) continue;
          const detailParts = [];
          for (const [k, v] of Object.entries(row)) {
            if (!excludeKeys.has(k) && v !== undefined && v !== '') {
              detailParts.push(`${k}: ${v}`);
            }
          }
          const asset = {
            id: assetId,
            type: String(row['Type'] || 'Custom'),
            vendor: String(row['Vendor'] || 'Unknown'),
            details: detailParts.join(', ') || 'No details provided',
            assignedTo: employee.name,
            status: String(row['Status'] || 'Active'),
          };
          try {
            await setDoc(doc(db, 'assets', assetId), asset);
          } catch (err) {
            console.error('Failed to import asset:', assetId, err);
          }
        }
        if (importFileRef.current) importFileRef.current.value = '';
      };
      reader.readAsArrayBuffer(file);
    });
  };

  const handleEditClick = (asset) => {
    setSelectedAssetType(asset.type.toLowerCase());
    setEditMode(true);
    setEditingAssetId(asset.id);
    setIsAssignFormVisible(true);
  };

  const handleAssignClick = () => {
    setEditMode(false);
    setEditingAssetId(null);
    setIsAssignFormVisible(!isAssignFormVisible);
  };

  const handleAssignExisting = async (asset: Asset) => {
    const historyEntry = makeHistoryEntry(`Assigned to ${employee!.name}`);
    try {
      await updateDoc(doc(db, 'assets', String(asset.id)), {
        assignedTo: employee!.name,
        status: 'Active',
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`assigned existing asset ${asset.id} to ${employee!.name}`);
      setIsAssignFormVisible(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveAsset = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const formData = new FormData(e.target as HTMLFormElement);
    const detailsArray: string[] = [];
    const finalId = formData.get('assetId') as string;
    const vendor = (formData.get('Vendor') as string) || 'Unknown';
    
    for (let [key, value] of formData.entries()) {
      if (key !== 'assetId' && key !== 'Vendor' && (value as string).trim() !== '') {
        detailsArray.push(`${key}: ${value}`);
      }
    }
    
    const typeObj = assetTypes.find(t => t.id === selectedAssetType);
    const typeLabel = typeObj ? typeObj.label : 'Custom';

    if (editMode && editingAssetId) {
      const historyEntry = makeHistoryEntry('Edited', `Specs/vendor updated`);
      try {
        await updateDoc(doc(db, 'assets', String(editingAssetId)), {
          details: detailsArray.join(', ') || 'No details provided',
          type: typeLabel,
          vendor: vendor,
          history: arrayUnion(historyEntry),
        });
        if (logActivity) await logActivity(`edited asset ${editingAssetId} specs`);
        setIsAssignFormVisible(false);
        setEditMode(false);
        setEditingAssetId(null);
      } catch (err) {
        console.error(err);
      }
      return;
    }

    const historyEntry = makeHistoryEntry(`Assigned to ${employee!.name}`, 'New asset created and assigned');
    const newAsset: Asset = {
      id: finalId,
      type: typeLabel,
      vendor: vendor,
      details: detailsArray.join(', ') || 'No details provided',
      assignedTo: employee!.name,
      status: 'Active',
      history: [historyEntry],
    };

    try {
      await setDoc(doc(db, 'assets', String(newAsset.id)), newAsset);
      if (logActivity) await logActivity(`created and assigned asset ${newAsset.id} to ${employee!.name}`);
      toast.success(`Asset ${newAsset.id} assigned to ${employee!.name}!`);
      setIsAssignFormVisible(false);
    } catch (err) {
      console.error(err);
      toast.error('Failed to add asset. Please try again.');
    }
  };

  const handleUnassign = async (id: string) => {
    const targetAsset = assignedAssets.find(a => a.id === id);
    if (!targetAsset) return;
    const historyEntry = makeHistoryEntry(`Unassigned from ${employee!.name}`, 'Returned to storage');
    try {
      await updateDoc(doc(db, 'assets', String(id)), {
        assignedTo: 'Unassigned',
        status: 'In Storage',
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`unassigned asset ${id} from ${employee!.name}`);
    } catch (err) {
      console.error(err);
    }
  };

  const handlePrintBarcode = (asset) => {
    setPrintingAsset(asset);
    document.body.classList.add('barcode-print');
    setTimeout(() => {
      const cleanup = () => {
        setPrintingAsset(null);
        document.body.classList.remove('barcode-print');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
    }, 100);
  };

  const availableItems = unassignedAssets.filter(i => 
    i.type?.toString().toLowerCase() === selectedAssetType.toLowerCase() || 
    (selectedAssetType === 'custom' && !assetTypes.find(t => t.label.toLowerCase() === i.type?.toString().toLowerCase()))
  );

  return (
    <>
      <div className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={onBack} className="btn btn-secondary" style={{ padding: '8px' }}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="header-title">Employee Profile</h1>
        </div>
        <div className="action-buttons" style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-secondary" onClick={() => {
            document.body.classList.add('profile-print');
            const cleanup = () => {
              document.body.classList.remove('profile-print');
              window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            window.print();
          }}>
            <Printer size={16} /> Print Profile
          </button>
          <input
            type="file"
            ref={importFileRef}
            style={{ display: 'none' }}
            accept=".csv, .xlsx, .xls"
            onChange={handleImportExcel}
          />
          <button className="btn btn-secondary" onClick={() => importFileRef.current?.click()}>
            <Upload size={16} /> Import Excel
          </button>
          <button className="btn btn-primary" onClick={handleExportExcel}>
            <Download size={16} /> Export Excel
          </button>
        </div>
      </div>

      <div className="content-area">
        <div className="glass-panel" style={{ padding: '24px', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
          {isEditingProfile ? (
            <form onSubmit={handleProfileSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>Edit Employee Profile</h3>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setIsEditingProfile(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Save Changes</button>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Employee ID</label>
                  <input type="text" className="form-control" value={profileFormData.empId} onChange={e => setProfileFormData({...profileFormData, empId: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Name</label>
                  <input required type="text" className="form-control" value={profileFormData.name} onChange={e => setProfileFormData({...profileFormData, name: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Phone Number</label>
                  <input required type="text" className="form-control" value={profileFormData.mobile} onChange={e => setProfileFormData({...profileFormData, mobile: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Role</label>
                  <input type="text" className="form-control" value={profileFormData.role} onChange={e => setProfileFormData({...profileFormData, role: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Department</label>
                  <input type="text" className="form-control" value={profileFormData.department} onChange={e => setProfileFormData({...profileFormData, department: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Floor</label>
                  <input type="text" className="form-control" value={profileFormData.floor} onChange={e => setProfileFormData({...profileFormData, floor: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Center</label>
                  <input type="text" className="form-control" value={profileFormData.center} onChange={e => setProfileFormData({...profileFormData, center: e.target.value})} />
                </div>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                <UserCircle size={64} color="var(--accent-blue)" />
                <div>
                  <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '8px' }}>{employee.name}</h2>
                  <div style={{ display: 'flex', gap: '24px', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                    {employee.empId && <p><strong>Emp ID:</strong> {employee.empId}</p>}
                    <p><strong>Role:</strong> {employee.role}</p>
                    <p><strong>Department:</strong> {employee.department}</p>
                    <p><strong>Mobile:</strong> {employee.mobile}</p>
                    {employee.floor && <p><strong>Location:</strong> {employee.floor}, {employee.center}</p>}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  className="btn btn-secondary"
                  onClick={handleEditProfileClick}
                >
                  <Edit size={16} /> Edit Profile
                </button>
                <button 
                  className={`btn ${isAssignFormVisible && !editMode ? 'btn-secondary' : 'btn-primary'}`}
                  onClick={handleAssignClick}
                >
                  {isAssignFormVisible && !editMode ? <><X size={16} /> Cancel Assignment</> : <><Plus size={16} /> Assign New Asset</>}
                </button>
              </div>
            </div>
          )}
        </div>

        {!isAssignFormVisible && (
          <div style={{ marginTop: '16px' }}>
             <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
               <h3 style={{ margin: 0 }}>Assigned Assets</h3>
               <select className="form-control" style={{ width: 'auto', minWidth: '150px' }} value={sortOption} onChange={e => setSortOption(e.target.value)}>
                 <option value="default">Default Sort</option>
                 <option value="vendor">Sort by Vendor (A-Z)</option>
               </select>
             </div>
             <div className="data-table-wrapper glass-panel" style={{ marginTop: '16px' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Barcode</th>
                      <th>Asset ID</th>
                      <th>Type</th>
                      <th>Vendor</th>
                      <th>Details</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...assignedAssets].sort((a, b) => {
                      if (sortOption === 'vendor') {
                        return (a.vendor || 'Unknown').localeCompare(b.vendor || 'Unknown');
                      }
                      return 0;
                    }).length > 0 ? [...assignedAssets].sort((a, b) => {
                      if (sortOption === 'vendor') {
                        return (a.vendor || 'Unknown').localeCompare(b.vendor || 'Unknown');
                      }
                      return 0;
                    }).map(asset => (
                      <tr key={asset.id}>
                        <td>
                          <div style={{ background: 'white', padding: '4px', borderRadius: '4px', display: 'inline-block', maxWidth: '100px', overflow: 'hidden' }}>
                            <Barcode value={asset.id} width={1} height={30} fontSize={10} displayValue={false} />
                          </div>
                        </td>
                        <td style={{ fontWeight: '600' }}>{asset.id}</td>
                        <td>{asset.type}</td>
                        <td>{asset.vendor || 'Unknown'}</td>
                        <td>{asset.details}</td>
                        <td><span className="badge badge-green">{asset.status}</span></td>
                        <td>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => handlePrintBarcode(asset)} title="Print Barcode">
                              <Printer size={14} />
                            </button>
                            <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => handleEditClick(asset)} title="Edit Specs">
                              <Edit size={14} />
                            </button>
                            <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setLogModalAsset(asset)} title="Maintenance Log">
                              <ClipboardList size={14} />
                            </button>
                            <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setAttachmentsAsset(asset)} title="Attachments">
                              <Paperclip size={14} />
                            </button>
                            <button className="btn btn-secondary" style={{ padding: '6px', color: 'var(--accent-red)' }} onClick={() => handleUnassign(asset.id)} title="Unassign / Transfer Asset">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                          No assets assigned yet. Click "Assign New Asset" to add one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
             </div>
          </div>
        )}

        {isAssignFormVisible && (
          <div style={{ marginTop: '24px', animation: 'fadeIn 0.3s ease' }}>
            <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>{editMode ? 'Edit Asset Specifications' : 'Select Asset Type'}</h3>
              {editMode && (
                <button className="btn btn-secondary" onClick={() => setIsAssignFormVisible(false)}>
                  <X size={16} /> Cancel Edit
                </button>
              )}
            </div>

            <div className="form-group" style={{ maxWidth: '300px' }}>
              <select 
                className="form-control"
                value={selectedAssetType}
                onChange={(e) => setSelectedAssetType(e.target.value)}
                disabled={editMode}
              >
                {assetTypes.map(type => (
                  <option key={type.id} value={type.id}>{type.label}</option>
                ))}
              </select>
            </div>

            {!editMode && availableItems.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <h4 style={{ color: 'var(--text-muted)', marginBottom: '12px', fontSize: '0.875rem' }}>Available Unassigned Inventory (Click to assign directly)</h4>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  {availableItems.map(item => (
                    <div 
                      key={item.id} 
                      onClick={() => handleAssignExisting(item)}
                      style={{ 
                        background: 'rgba(59, 130, 246, 0.1)', 
                        border: '1px solid var(--accent-blue)', 
                        padding: '12px 16px', 
                        borderRadius: '8px',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'}
                    >
                      <div style={{ fontWeight: '600', color: 'var(--accent-blue)' }}>{item.id}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-main)', marginTop: '4px' }}>
                        {item.details.substring(0, 40)}{item.details.length > 40 ? '...' : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="glass-panel" style={{ padding: '24px', background: 'rgba(0,0,0,0.2)' }}>
              <form id="asset-assignment-form" onSubmit={handleSaveAsset}>
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label>Vendor *</label>
                  <input name="Vendor" type="text" className="form-control" placeholder="e.g. Amazon, Dell, Local Shop" required />
                </div>
                {selectedAssetType === 'desktop' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. CAB-001" /></div>
                    <div className="form-group"><label>CPU</label><input name="CPU" type="text" className="form-control" placeholder="e.g. Intel i7" /></div>
                    <div className="form-group"><label>RAM</label><input name="RAM" type="text" className="form-control" placeholder="e.g. 16GB" /></div>
                    <div className="form-group"><label>SSD</label><input name="SSD" type="text" className="form-control" placeholder="e.g. 512GB" /></div>
                    <div className="form-group"><label>HDD</label><input name="HDD" type="text" className="form-control" placeholder="e.g. 1TB" /></div>
                    <div className="form-group"><label>GPU</label><input name="GPU" type="text" className="form-control" placeholder="e.g. RTX 3060" /></div>
                  </div>
                )}

                {selectedAssetType === 'monitor' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. MON-001" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. Dell U2720Q" /></div>
                    <div className="form-group"><label>Serial Number</label><input name="Serial Number" type="text" className="form-control" placeholder="e.g. SN12345" /></div>
                  </div>
                )}

                {selectedAssetType === 'laptop' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. LT-001" /></div>
                    <div className="form-group"><label>Laptop Brand</label><input name="Brand" type="text" className="form-control" placeholder="e.g. Apple" /></div>
                    <div className="form-group"><label>Model</label><input name="Model" type="text" className="form-control" placeholder="e.g. MacBook Pro 16" /></div>
                    <div className="form-group"><label>Serial Number</label><input name="Serial Number" type="text" className="form-control" placeholder="e.g. C02DXXXXXXXX" /></div>
                  </div>
                )}

                {selectedAssetType === 'ups' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. UPS-001" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. APC Back-UPS" /></div>
                    <div className="form-group"><label>Capacity (VA/Watts)</label><input name="Capacity" type="text" className="form-control" placeholder="e.g. 1500VA" /></div>
                    <div className="form-group"><label>Battery Replace Date</label><input name="Battery Replace Date" type="date" className="form-control" /></div>
                  </div>
                )}

                {selectedAssetType === 'phone' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. PH-001" /></div>
                    <div className="form-group"><label>Phone Company</label><input name="Phone Company" type="text" className="form-control" placeholder="e.g. Samsung" /></div>
                    <div className="form-group"><label>IMEI</label><input name="IMEI" type="text" className="form-control" placeholder="e.g. 35X XXXXX XXXXX X" /></div>
                    <div className="form-group"><label>SIM Number</label><input name="SIM Number" type="text" className="form-control" placeholder="e.g. 89XX XXXX XXXX XXXX" /></div>
                    <div className="form-group"><label>Mobile Number</label><input name="Mobile Number" type="text" className="form-control" placeholder="e.g. +1 555-0199" /></div>
                  </div>
                )}

                {selectedAssetType === 'tablet' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. TAB-001" /></div>
                    <div className="form-group"><label>Tablet Brand</label><input name="Tablet Brand" type="text" className="form-control" placeholder="e.g. iPad" /></div>
                    <div className="form-group"><label>IMEI / Serial</label><input name="IMEI/Serial" type="text" className="form-control" placeholder="e.g. DLX..." /></div>
                  </div>
                )}

                {selectedAssetType === 'studio' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. STU-001" /></div>
                    <div className="form-group">
                      <label>Category</label>
                      <select name="Category" className="form-control">
                        <option value="Cameras">Cameras</option>
                        <option value="Lenses">Lenses</option>
                        <option value="Lighting">Lighting</option>
                        <option value="Audio">Audio</option>
                        <option value="Video">Video</option>
                        <option value="Tripods & Supports">Tripods & Supports</option>
                        <option value="Background & Studio Setup">Background & Studio Setup</option>
                        <option value="Camera Accessories">Camera Accessories</option>
                        <option value="Lighting Accessories">Lighting Accessories</option>
                        <option value="Power Equipment">Power Equipment</option>
                        <option value="Storage & Data">Storage & Data</option>
                        <option value="Studio Furniture">Studio Furniture</option>
                        <option value="Streaming Equipment">Streaming Equipment</option>
                        <option value="Cables & Adapters">Cables & Adapters</option>
                        <option value="Cleaning & Maintenance">Cleaning & Maintenance</option>
                        <option value="Other Studio Equipment">Other Studio Equipment</option>
                      </select>
                    </div>
                    <div className="form-group"><label>Equipment Name</label><input name="Equipment Name" type="text" className="form-control" placeholder="e.g. Microphone" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. Shure SM7B" /></div>
                  </div>
                )}

                {selectedAssetType === 'custom' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="assetId" type="text" className="form-control" placeholder="e.g. CUS-001" /></div>
                    <div className="form-group"><label>Title</label><input name="Title" type="text" className="form-control" placeholder="Asset title" /></div>
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Description</label><textarea name="Description" className="form-control" rows={3} placeholder="Description..."></textarea></div>
                  </div>
                )}

                <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary">
                    {editMode ? 'Update Asset Specs' : `Assign to ${employee.name.split(' ')[0]}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Maintenance Log Modal */}
      {logModalAsset && createPortal(
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Maintenance Log: {logModalAsset.id}</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setLogModalAsset(null)}><X size={16} /></button>
            </div>
            
            <div className="modal-body">
              <div className="form-group">
                <label>Add New Log Entry</label>
                <textarea 
                  className="form-control" 
                  rows={2} 
                  placeholder="e.g., Upgraded RAM, replaced battery..."
                  value={newLogEntry}
                  onChange={(e) => setNewLogEntry(e.target.value)}
                ></textarea>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                  <button className="btn btn-primary btn-sm" onClick={handleAddLog}>Add Log</button>
                </div>
              </div>
              
              <hr style={{ borderColor: 'var(--border-color)', margin: '24px 0' }} />
              
              <h4>Log History</h4>
              <div style={{ marginTop: '16px' }}>
                {assetLogs.length > 0 ? assetLogs.map((log, index) => (
                  <div key={index} className="log-entry">
                    <div className="log-date">{log.date}</div>
                    <div style={{ fontSize: '0.875rem' }}>{log.entry}</div>
                  </div>
                )) : <p style={{ color: 'var(--text-muted)' }}>No logs found for this asset.</p>}
              </div>
            </div>
            
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setLogModalAsset(null)}>Close</button>
            </div>
          </div>
        </div>, document.body
      )}

      {/* Attachments Modal */}
      {attachmentsAsset && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Attachments: {attachmentsAsset.id}</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setAttachmentsAsset(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <AssetAttachments
                assetId={attachmentsAsset.id}
                attachments={(assignedAssets.find(a => a.id === attachmentsAsset.id) as any)?.attachments || []}
                logActivity={logActivity}
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setAttachmentsAsset(null)}>Close</button>
            </div>
          </div>
        </div>, document.body
      )}

      {/* Print Only Barcode */}
      {printingAsset && (
        <div className="print-only" style={{ display: 'none' }}>
          <div style={{ textAlign: 'center' }}>
            <Barcode value={printingAsset.id} width={2} height={100} fontSize={18} />
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      {scannerTarget && (
        <BarcodeScanner 
          onScan={(decodedText) => {
            const inputElement = document.getElementById(scannerTarget);
            if (inputElement) {
              let finalValue = decodedText;
              if (decodedText.startsWith('asset:')) finalValue = decodedText.replace('asset:', '');
              const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
              nativeInputValueSetter.call(inputElement, finalValue);
              
              const event = new Event('input', { bubbles: true });
              inputElement.dispatchEvent(event);
            }
          }} 
          onClose={() => setScannerTarget(null)} 
        />
      )}
    </>
  );
};

export default EmployeeProfile;

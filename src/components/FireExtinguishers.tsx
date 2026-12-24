import { useState, useMemo, useEffect, useRef } from 'react';
import { Download, Upload, Plus, X, AlertTriangle, Printer, Edit, Trash2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import * as XLSX from 'xlsx';
import { db } from '../firebase';
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

// Helper function to format date from YYYY-MM-DD to DD/MM/YYYY
const formatDate = (dateString: string | undefined) => {
  if (!dateString) return '';
  if (typeof dateString !== 'string') dateString = String(dateString);
  if (!dateString.includes('-')) return dateString;
  const [year, month, day] = dateString.split('-');
  if (!year || !month || !day) return dateString;
  return `${day}/${month}/${year}`;
};

interface FireExtinguishersProps {
  logActivity?: (action: string) => Promise<void>;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (term: string) => void;
}

const FireExtinguishers = ({ logActivity, globalSearchTerm, setGlobalSearchTerm }: FireExtinguishersProps) => {
  const fileInputRef = useRef(null);
  const [isAddFormVisible, setIsAddFormVisible] = useState(false);
  const [editingExtinguisherId, setEditingExtinguisherId] = useState(null);
  const [sortBy, setSortBy] = useState('default');
  const [extinguishers, setExtinguishers] = useState([]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'fireExtinguishers'), (snapshot) => {
      const feData = [];
      snapshot.forEach(doc => {
        feData.push({ id: doc.id, ...doc.data() });
      });
      setExtinguishers(feData);
    });
    return () => unsubscribe();
  }, []);

  const [formData, setFormData] = useState({
    id: '',
    location: '',
    vendor: '',
    type: 'CO2',
    capacity: '',
    expiry: ''
  });

  // Check for any extinguishers expiring within 30 days or already expired
  const expiringAlerts = useMemo(() => {
    return extinguishers.filter(ext => ext.status === 'Refill Needed');
  }, [extinguishers]);

  const sortedExtinguishers = useMemo(() => {
    let sorted = [...extinguishers];
    if (sortBy === 'refillFirst') {
      sorted.sort((a, b) => {
        if (a.status === 'Refill Needed' && b.status !== 'Refill Needed') return -1;
        if (a.status !== 'Refill Needed' && b.status === 'Refill Needed') return 1;
        return 0;
      });
    } else if (sortBy === 'vendor') {
      sorted.sort((a, b) => (a.vendor || 'Unknown').localeCompare(b.vendor || 'Unknown'));
    } else {
      // default: sort by ID
      sorted.sort((a, b) => {
        if (a.id < b.id) return -1;
        if (a.id > b.id) return 1;
        return 0;
      });
    }
    return sorted;
  }, [extinguishers, sortBy]);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleEditClick = (ext) => {
    setFormData({
      id: ext.id,
      location: ext.location,
      vendor: ext.vendor || '',
      type: ext.type,
      capacity: ext.capacity,
      expiry: ext.expiry
    });
    setFormError('');
    setEditingExtinguisherId(ext.id);
    setIsAddFormVisible(true);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this fire extinguisher?")) {
      try {
        await deleteDoc(doc(db, 'fireExtinguishers', String(id)));
        if (logActivity) await logActivity(`deleted fire extinguisher ${id}`);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleCancelForm = () => {
    setIsAddFormVisible(false);
    setEditingExtinguisherId(null);
    setFormError('');
    setFormData({ id: '', location: '', vendor: '', type: 'CO2', capacity: '', expiry: '' });
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    
    const today = new Date();
    const expiryDate = new Date(formData.expiry);
    const diffTime = expiryDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    const status = (diffDays < 30) ? 'Refill Needed' : 'Healthy';

    try {
      if (editingExtinguisherId) {
        await updateDoc(doc(db, 'fireExtinguishers', String(editingExtinguisherId)), {
          location: formData.location,
          vendor: formData.vendor || 'Unknown',
          type: formData.type,
          capacity: formData.capacity,
          expiry: formData.expiry,
          status: status
        });
        if (logActivity) await logActivity(`updated fire extinguisher ${editingExtinguisherId}`);
      } else {
        const trimmedId = formData.id.trim();
        if (!trimmedId) {
          setFormError('Please enter an ID for this fire extinguisher.');
          return;
        }
        // Check for duplicate ID
        const isDuplicate = extinguishers.some(e => e.id === trimmedId);
        if (isDuplicate) {
          setFormError(`ID "${trimmedId}" already exists. Please use a different ID.`);
          return;
        }
        const newExtinguisher = {
          id: trimmedId,
          location: formData.location,
          vendor: formData.vendor || 'Unknown',
          type: formData.type,
          capacity: formData.capacity,
          expiry: formData.expiry,
          status: status
        };
        await setDoc(doc(db, 'fireExtinguishers', String(newExtinguisher.id)), newExtinguisher);
        if (logActivity) await logActivity(`added new fire extinguisher ${newExtinguisher.id} at ${newExtinguisher.location}`);
      }
      handleCancelForm();
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportExcel = () => {
    const ws = XLSX.utils.json_to_sheet(extinguishers.map(e => ({
      "ID": e.id,
      "Location": e.location,
      "Vendor": e.vendor || 'Unknown',
      "Type": e.type,
      "Capacity": e.capacity,
      "Expiry Date": e.expiry,
      "Status": e.status
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Fire Extinguishers");
    XLSX.writeFile(wb, `Fire_Extinguishers.csv`, { bookType: "csv" });
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target.result, { type: 'array' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws);
      
      const imported = data.map((row, index) => {
        let parsedExpiry = row["Expiry Date"];
        if (typeof parsedExpiry === 'number') {
           const date = new Date(Math.round((parsedExpiry - 25569) * 86400 * 1000));
           const y = date.getFullYear();
           const m = String(date.getMonth() + 1).padStart(2, '0');
           const d = String(date.getDate()).padStart(2, '0');
           parsedExpiry = `${y}-${m}-${d}`;
        } else if (typeof parsedExpiry === 'string' && parsedExpiry.includes('/')) {
           const p = parsedExpiry.split('/');
           if (p.length === 3) {
              // assumes MM/DD/YYYY from excel string
              parsedExpiry = `${p[2]}-${p[0].padStart(2, '0')}-${p[1].padStart(2, '0')}`;
           }
        }
        
        return {
          id: String(row["ID"] || `FE-NEW-${Date.now()}-${index}`),
          location: String(row["Location"] || 'Unknown'),
          vendor: String(row["Vendor"] || 'Unknown'),
          type: String(row["Type"] || 'CO2'),
          capacity: String(row["Capacity"] || 'Unknown'),
          expiry: parsedExpiry || new Date().toISOString().split('T')[0],
          status: String(row["Status"] || 'Healthy')
        };
      });

      const existingIds = new Set(extinguishers.map(e => e.id));
      const newItems = imported.filter(i => !existingIds.has(i.id));
      
      Promise.all(newItems.map(item => 
        setDoc(doc(db, 'fireExtinguishers', String(item.id)), item)
      )).catch(err => console.error(err));
      
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <>
      <div className="top-bar">
        <h1 className="header-title">Fire Extinguishers</h1>
        <div className="action-buttons">
          <input 
            type="file" 
            ref={fileInputRef} 
            style={{ display: 'none' }} 
            accept=".csv, .xlsx, .xls" 
            onChange={handleImportExcel}
          />
          <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} /> Import CSV / Excel
          </button>
          <button className="btn btn-primary" onClick={handleExportExcel}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      <div className="content-area">
        {/* Expiry Alerts Banner */}
        {expiringAlerts.length > 0 && (
          <div style={{ 
            background: 'rgba(239, 68, 68, 0.1)', 
            border: '1px solid var(--accent-red)', 
            padding: '16px', 
            borderRadius: '8px', 
            display: 'flex', 
            alignItems: 'flex-start',
            gap: '12px',
            marginBottom: '16px'
          }}>
            <AlertTriangle color="var(--accent-red)" size={24} style={{ flexShrink: 0 }} />
            <div>
              <h4 style={{ color: 'var(--accent-red)', marginBottom: '4px', fontSize: '1rem' }}>Attention Required</h4>
              <p style={{ color: 'var(--text-main)', fontSize: '0.875rem', lineHeight: '1.5' }}>
                You have {expiringAlerts.length} fire extinguisher(s) that are expiring within a month or have already expired. Please arrange for immediate refill or replacement for the following IDs: 
                <strong> {expiringAlerts.map(e => e.id).join(', ')}</strong>.
              </p>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <h3>Asset Registry</h3>
            <select 
              className="form-control" 
              style={{ padding: '6px 12px', width: 'auto', display: 'inline-block' }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="default">Default Sort (by ID)</option>
              <option value="refillFirst">Needs Refill First</option>
              <option value="vendor">Sort by Vendor (A-Z)</option>
            </select>
          </div>
          <button 
            className={`btn ${isAddFormVisible ? 'btn-secondary' : 'btn-primary'}`}
            onClick={() => isAddFormVisible ? handleCancelForm() : setIsAddFormVisible(true)}
          >
            {isAddFormVisible ? <><X size={16} /> Cancel</> : <><Plus size={16} /> Add Extinguisher</>}
          </button>
        </div>

        {isAddFormVisible && (
          <div className="glass-panel" style={{ marginTop: '16px', padding: '24px', animation: 'fadeIn 0.3s ease' }}>
            <h4 style={{ marginBottom: '16px' }}>{editingExtinguisherId ? 'Edit Fire Extinguisher' : 'New Fire Extinguisher'}</h4>
            {formError && (
              <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid var(--accent-red)', color: 'var(--accent-red)', padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', fontSize: '0.875rem' }}>
                {formError}
              </div>
            )}
            <form onSubmit={handleAddSubmit}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Extinguisher Code (ID) *</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="e.g. FE-001"
                    required
                    value={formData.id}
                    onChange={(e) => setFormData({...formData, id: e.target.value})}
                    disabled={!!editingExtinguisherId}
                    style={editingExtinguisherId ? { opacity: 0.5 } : {}}
                  />
                </div>
                <div className="form-group">
                  <label>Location</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="e.g. Server Room (Fl. 2)"
                    required
                    value={formData.location}
                    onChange={(e) => setFormData({...formData, location: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Vendor *</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    name="vendor"
                    placeholder="e.g. Local Fire Co."
                    required
                    value={formData.vendor}
                    onChange={(e) => setFormData({...formData, vendor: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Type</label>
                  <select required name="type" className="form-control" value={formData.type} onChange={handleInputChange}>
                    <option value="CO2">CO2</option>
                    <option value="Water">Water</option>
                    <option value="Foam">Foam</option>
                    <option value="Dry Powder">Dry Powder</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Capacity (e.g. 5kg, 9L)</label>
                  <input required name="capacity" type="text" className="form-control" value={formData.capacity} onChange={handleInputChange} />
                </div>
                <div className="form-group" style={{ zIndex: 100 }}>
                  <label>Expiry / Next Inspection Date</label>
                  <DatePicker 
                    className="form-control"
                    dateFormat="dd/MM/yyyy"
                    placeholderText="DD/MM/YYYY"
                    required
                    selected={formData.expiry ? new Date(formData.expiry) : null} 
                    onChange={(date) => {
                      if (date) {
                        const y = date.getFullYear();
                        const m = String(date.getMonth() + 1).padStart(2, '0');
                        const d = String(date.getDate()).padStart(2, '0');
                        setFormData({ ...formData, expiry: `${y}-${m}-${d}` });
                      } else {
                        setFormData({ ...formData, expiry: '' });
                      }
                    }} 
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
                <button type="submit" className="btn btn-primary">{editingExtinguisherId ? 'Update Extinguisher' : 'Save Extinguisher'}</button>
              </div>
            </form>
          </div>
        )}

        {!isAddFormVisible && (
          <div className="data-table-wrapper glass-panel" style={{ marginTop: '16px' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>QR Code</th>
                  <th>Extinguisher ID</th>
                  <th>Location</th>
                  <th>Vendor</th>
                  <th>Type</th>
                  <th>Capacity</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedExtinguishers.map(ext => (
                  <tr key={ext.id}>
                    <td>
                      <div style={{ background: 'white', padding: '4px', borderRadius: '4px', display: 'inline-block' }}>
                        <QRCodeSVG value={`asset:${ext.id}`} size={48} level="L" />
                      </div>
                    </td>
                    <td style={{ fontWeight: '600' }}>{ext.id}</td>
                    <td>{ext.location}</td>
                    <td>{ext.vendor || 'Unknown'}</td>
                    <td>{ext.type}</td>
                    <td>{ext.capacity}</td>
                    <td>{formatDate(ext.expiry)}</td>
                    <td>
                      <span className={`badge ${ext.status === 'Healthy' ? 'badge-green' : 'badge-red'}`}>
                        {ext.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => handleEditClick(ext)} title="Edit Details">
                          <Edit size={14} />
                        </button>
                        <button className="btn btn-secondary" style={{ padding: '6px', color: 'var(--accent-red)' }} onClick={() => handleDelete(ext.id)} title="Delete Extinguisher">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
};

export default FireExtinguishers;

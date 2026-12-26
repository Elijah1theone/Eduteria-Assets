import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Search, Download, Upload, Edit, Trash2, UserPlus, X, Printer, Plus, ClipboardList, Camera, Paperclip, Eye } from 'lucide-react';
import AssetAttachments from './AssetAttachments';
import AssetDetailDrawer from './AssetDetailDrawer';
import { exportToCsv, parseSpreadsheetFile } from '../utils/csv';
const BarcodeScanner = lazy(() => import('./BarcodeScanner'));
import Barcode from 'react-barcode';
import { db, auth } from '../firebase';
import { collection, onSnapshot, doc, deleteDoc, updateDoc, setDoc, arrayUnion } from 'firebase/firestore';
import { subscribeDepartments, saveDepartment, mergeDepartmentNames, type Department } from '../utils/departments';
import toast from 'react-hot-toast';
import type { Asset, MaintenanceLog, AssetHistoryEntry } from '../types';

interface GlobalAssetPanelProps {
  logActivity?: (action: string) => Promise<void>;
  globalAction?: string | null;
  setGlobalAction?: (action: string | null) => void;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (term: string) => void;
  focusedAssetId?: string | null;
  clearFocusedAssetId?: () => void;
}

const MAIN_WAREHOUSE = 'Main Warehouse (Rajeev Nagar)';

const GlobalAssetPanel = ({ logActivity, globalAction, setGlobalAction, globalSearchTerm, setGlobalSearchTerm, focusedAssetId, clearFocusedAssetId }: GlobalAssetPanelProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [localSearchTerm, setLocalSearchTerm] = useState('');
  const searchTerm = globalSearchTerm !== undefined ? globalSearchTerm : localSearchTerm;
  const handleSearchChange = (val: string) => {
    if (setGlobalSearchTerm) setGlobalSearchTerm(val);
    else setLocalSearchTerm(val);
  };
  const [filterType, setFilterType] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [assigningAsset, setAssigningAsset] = useState<Asset | null>(null);
  const [printingAsset, setPrintingAsset] = useState<Asset | null>(null);
  const [isAddFormVisible, setIsAddFormVisible] = useState(false);
  const [formData, setFormData] = useState({ type: 'Desktop', details: '' });
  const [logModalAsset, setLogModalAsset] = useState<Asset | null>(null);
  const [attachmentsAsset, setAttachmentsAsset] = useState<Asset | null>(null);
  const [newLogEntry, setNewLogEntry] = useState('');
  const [scannerTarget, setScannerTarget] = useState<string | null>(null);
  const [sortOption, setSortOption] = useState('default');
  const [drawerAssetId, setDrawerAssetId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [bulkAssignee, setBulkAssignee] = useState('Unassigned');

  const assetTypes = [
    { id: 'Desktop', label: 'Desktop' },
    { id: 'Laptop', label: 'Laptop' },
    { id: 'Monitor', label: 'Monitor' },
    { id: 'Studio Equipment', label: 'Studio Equipment' },
    { id: 'Phone', label: 'Phone' },
    { id: 'Tablet', label: 'Tablet' },
    { id: 'UPS', label: 'UPS' },
    { id: 'Headphone', label: 'Headphone' },
    { id: 'Custom', label: 'Custom' },
  ];

  const [globalAssets, setGlobalAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [savedDepartments, setSavedDepartments] = useState<Department[]>([]);
  const [showQuickAddDept, setShowQuickAddDept] = useState(false);
  const [quickDeptName, setQuickDeptName] = useState('');
  const [quickDeptError, setQuickDeptError] = useState('');

  useEffect(() => {
    const unsubAssets = onSnapshot(collection(db, 'assets'), (snapshot) => {
      const assetsData: Asset[] = [];
      snapshot.forEach(doc => {
        assetsData.push({ id: doc.id, ...doc.data() } as Asset);
      });
      setGlobalAssets(assetsData);
    });

    const unsubEmployees = onSnapshot(collection(db, 'employees'), (snapshot) => {
      const empData: any[] = [];
      snapshot.forEach(doc => {
        empData.push({ id: doc.id, ...doc.data() });
      });
      setEmployees(empData);
    });

    const unsubDepts = subscribeDepartments(setSavedDepartments);

    return () => {
      unsubAssets();
      unsubEmployees();
      unsubDepts();
    };
  }, []);

  useEffect(() => {
    if (globalAction === 'add-asset') {
      setIsAddFormVisible(true);
      if (setGlobalAction) setGlobalAction(null);
    }
  }, [globalAction, setGlobalAction]);

  useEffect(() => {
    if (focusedAssetId) {
      const match = globalAssets.find(a => String(a.id).toLowerCase() === focusedAssetId.toLowerCase());
      if (match) {
        setDrawerAssetId(match.id);
        if (clearFocusedAssetId) clearFocusedAssetId();
      } else if (globalAssets.length > 0) {
        toast.error(`Asset "${focusedAssetId}" not found.`);
        if (clearFocusedAssetId) clearFocusedAssetId();
      }
    }
  }, [focusedAssetId, globalAssets, clearFocusedAssetId]);

  const calculateSpecScore = (details: string = '') => {
    let score = 0;
    const lowerDetails = details.toLowerCase();

    // RAM Score (2 pts per GB)
    const ramMatch = lowerDetails.match(/ram:\s*(\d+)\s*(gb|tb)?/);
    if (ramMatch) {
      let ramSize = parseInt(ramMatch[1], 10);
      if (ramMatch[2] === 'tb') ramSize *= 1024;
      score += ramSize * 2;
    }

    // Storage Score
    const ssdMatch = lowerDetails.match(/ssd:\s*(\d+)\s*(gb|tb)/);
    if (ssdMatch) {
      let ssdSize = parseInt(ssdMatch[1], 10);
      if (ssdMatch[2] === 'tb') ssdSize *= 1024;
      score += ssdSize / 10;
    }
    const hddMatch = lowerDetails.match(/hdd:\s*(\d+)\s*(gb|tb)/);
    if (hddMatch) {
      let hddSize = parseInt(hddMatch[1], 10);
      if (hddMatch[2] === 'tb') hddSize *= 1024;
      score += hddSize / 20;
    }

    // CPU Score Refined (Accounts for generation)
    let cpuScore = 0;
    const intelMatch = lowerDetails.match(/i([3579])[\s-]*(\d{4,5})/);
    const ryzenMatch = lowerDetails.match(/ryzen\s+([3579])[\s-]*(\d{4})/);
    const mMatch = lowerDetails.match(/m([1-4])\s*(max|pro|ultra)?/);

    if (intelMatch) {
      const tier = parseInt(intelMatch[1], 10); // 3, 5, 7, 9
      const model = intelMatch[2];
      const gen = model.length === 5 ? parseInt(model.substring(0, 2), 10) : parseInt(model.substring(0, 1), 10);
      const tierBase: Record<number, number> = { 9: 50, 7: 40, 5: 30, 3: 20 };
      cpuScore = (tierBase[tier] || 0) + (gen * 5);
    } 
    else if (ryzenMatch) {
      const tier = parseInt(ryzenMatch[1], 10); // 3, 5, 7, 9
      const gen = parseInt(ryzenMatch[2].substring(0, 1), 10);
      const tierBase: Record<number, number> = { 9: 50, 7: 40, 5: 30, 3: 20 };
      // Normalizing Ryzen generation with Intel timeframe (e.g. Ryzen 7000 ≈ Intel 13th/14th)
      cpuScore = (tierBase[tier] || 0) + ((gen + 6) * 5);
    } 
    else if (mMatch) {
      const gen = parseInt(mMatch[1], 10); // 1, 2, 3, 4
      const modifier = mMatch[2]; // max, pro, ultra
      let base = 60;
      if (modifier === 'ultra') base = 100;
      else if (modifier === 'max') base = 85;
      else if (modifier === 'pro') base = 75;
      cpuScore = base + (gen * 10); 
    } 
    else {
      // Fallback for missing generation numbers
      if (lowerDetails.includes('i9') || lowerDetails.includes('ryzen 9')) cpuScore = 80;
      else if (lowerDetails.includes('i7') || lowerDetails.includes('ryzen 7')) cpuScore = 60;
      else if (lowerDetails.includes('i5') || lowerDetails.includes('ryzen 5')) cpuScore = 40;
      else if (lowerDetails.includes('i3') || lowerDetails.includes('ryzen 3')) cpuScore = 20;
    }
    score += cpuScore;

    // GPU Score Refined
    const gpuScores = [
      { regex: /rtx\s*409/i, score: 180 }, { regex: /rx\s*7900/i, score: 170 },
      { regex: /rtx\s*408/i, score: 150 }, { regex: /rtx\s*309/i, score: 140 },
      { regex: /rx\s*7800/i, score: 130 }, { regex: /rtx\s*407/i, score: 120 },
      { regex: /rx\s*7700/i, score: 110 }, { regex: /rtx\s*308/i, score: 110 },
      { regex: /rx\s*6800/i, score: 100 }, { regex: /rtx\s*406/i, score: 90 },
      { regex: /rtx\s*307/i, score: 85 },  { regex: /rx\s*6700/i, score: 80 },
      { regex: /rx\s*7600/i, score: 75 },  { regex: /rtx\s*306/i, score: 70 },
      { regex: /rtx\s*208/i, score: 65 },  { regex: /rtx\s*207/i, score: 55 },
      { regex: /rtx\s*206|gtx\s*108/i, score: 45 },
      { regex: /gtx\s*166|gtx\s*107/i, score: 35 },
      { regex: /gtx\s*165|gtx\s*106/i, score: 25 }
    ];
    
    let gpuScore = 0;
    for (const gpu of gpuScores) {
      if (lowerDetails.match(gpu.regex)) {
        gpuScore = gpu.score;
        break; // Take highest matched score
      }
    }
    // Fallback for general generic GPUs
    if (gpuScore === 0 && (lowerDetails.includes('gtx') || lowerDetails.includes('rtx') || lowerDetails.includes('radeon rx'))) {
      gpuScore = 20;
    }
    score += gpuScore;

    return score;
  };

  const extractRamValue = (details: string = '') => {
    const lowerDetails = details.toLowerCase();
    const ramMatch = lowerDetails.match(/ram:\s*(\d+)\s*(gb|tb)?/);
    if (ramMatch) {
      let ramSize = parseInt(ramMatch[1], 10);
      if (ramMatch[2] === 'tb') ramSize *= 1024;
      return ramSize;
    }
    return 0;
  };

  const filteredAssets = globalAssets.filter(asset => {
    const matchesSearch = (asset.id?.toString().toLowerCase().includes(searchTerm.toLowerCase())) ||
      (asset.type?.toString().toLowerCase().includes(searchTerm.toLowerCase())) ||
      (asset.assignedTo?.toString().toLowerCase().includes(searchTerm.toLowerCase())) ||
      (asset.details?.toString().toLowerCase().includes(searchTerm.toLowerCase())) ||
      (asset.vendor?.toString().toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesType = filterType === 'All' || asset.type === filterType;
    const matchesStatus = filterStatus === 'All' || asset.status === filterStatus;

    return matchesSearch && matchesType && matchesStatus;
  }).sort((a, b) => {
    if (sortOption === 'ram-desc') {
      return extractRamValue(b.details) - extractRamValue(a.details);
    }
    if (sortOption === 'specs-desc') {
      return calculateSpecScore(b.details) - calculateSpecScore(a.details);
    }
    if (sortOption === 'vendor') {
      const vA = a.vendor || 'Unknown';
      const vB = b.vendor || 'Unknown';
      return vA.localeCompare(vB);
    }
    return 0;
  });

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

  const handleDelete = async (asset: Asset) => {
    if (!window.confirm(`Delete asset "${asset.id}"? This cannot be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'assets', String(asset.id)));
      if (logActivity) await logActivity(`deleted asset ${asset.id} (${asset.type})`);
      toast.success(`Asset ${asset.id} deleted.`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete asset.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    const historyEntry = makeHistoryEntry('Edited', `Details and/or vendor updated`);
    try {
      await updateDoc(doc(db, 'assets', String(editingAsset.id)), {
        details: editingAsset.details,
        vendor: editingAsset.vendor || 'Unknown',
        purchaseDate: editingAsset.purchaseDate || null,
        purchasePrice: editingAsset.purchasePrice ? Number(editingAsset.purchasePrice) : null,
        lifespanMonths: editingAsset.lifespanMonths ? Number(editingAsset.lifespanMonths) : null,
        nextMaintenanceDate: editingAsset.nextMaintenanceDate || null,
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`edited asset ${editingAsset.id} specs`);
      toast.success(`Asset ${editingAsset.id} updated!`);
      setEditingAsset(null);
    } catch (err) {
      console.error(err);
      toast.error('Failed to update asset.');
    }
  };

  const handleSaveAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningAsset) return;
    const isStorage = assigningAsset.assignedTo === 'Unassigned';
    const newStatus = isStorage ? 'In Storage' : 'Active';
    const action = isStorage ? `Returned to ${MAIN_WAREHOUSE}` : `Assigned to ${assigningAsset.assignedTo}`;
    const historyEntry = makeHistoryEntry(action);
    try {
      await updateDoc(doc(db, 'assets', String(assigningAsset.id)), {
        assignedTo: assigningAsset.assignedTo,
        status: newStatus,
        warehouse: isStorage ? MAIN_WAREHOUSE : '',
        history: arrayUnion(historyEntry),
      });
      if (logActivity) await logActivity(`transferred asset ${assigningAsset.id} to ${isStorage ? MAIN_WAREHOUSE : assigningAsset.assignedTo}`);
      toast.success(`Asset ${assigningAsset.id} assigned to ${isStorage ? MAIN_WAREHOUSE : assigningAsset.assignedTo}!`);
      setAssigningAsset(null);
    } catch (err) {
      console.error(err);
      toast.error('Failed to transfer asset.');
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredAssets.length && filteredAssets.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAssets.map(a => a.id)));
    }
  };

  const handleBulkAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const isStorage = bulkAssignee === 'Unassigned';
    const newStatus = isStorage ? 'In Storage' : 'Active';
    const label = isStorage ? MAIN_WAREHOUSE : bulkAssignee;
    const historyEntry = makeHistoryEntry(isStorage ? `Returned to ${MAIN_WAREHOUSE}` : `Bulk assigned to ${bulkAssignee}`);
    try {
      await Promise.all(ids.map(id =>
        updateDoc(doc(db, 'assets', String(id)), {
          assignedTo: bulkAssignee,
          status: newStatus,
          warehouse: isStorage ? MAIN_WAREHOUSE : '',
          history: arrayUnion(historyEntry),
        })
      ));
      if (logActivity) await logActivity(`bulk assigned ${ids.length} assets to ${label}`);
      toast.success(`Assigned ${ids.length} assets to ${label}!`);
      setIsBulkAssignOpen(false);
      setSelectedIds(new Set());
    } catch (err) {
      console.error(err);
      toast.error('Bulk assign failed.');
    }
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!window.confirm(`Delete ${ids.length} selected assets? This cannot be undone.`)) return;
    try {
      await Promise.all(ids.map(id => deleteDoc(doc(db, 'assets', String(id)))));
      if (logActivity) await logActivity(`bulk deleted ${ids.length} assets`);
      toast.success(`Deleted ${ids.length} assets.`);
      setSelectedIds(new Set());
    } catch (err) {
      console.error(err);
      toast.error('Bulk delete failed.');
    }
  };

  const handleAddSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.target as HTMLFormElement);
    const detailsArray: string[] = [];
    let customId: string | null = null;
    const vendor = ((form.get('Vendor') as string) || '').trim() || 'Unknown';
    const purchaseDate = ((form.get('purchaseDate') as string) || '').trim();
    const rawPrice = ((form.get('purchasePrice') as string) || '').trim();
    const rawLifespan = ((form.get('lifespanMonths') as string) || '').trim();
    const nextMaintenanceDate = ((form.get('nextMaintenanceDate') as string) || '').trim();

    for (const [key, value] of form.entries()) {
      const strVal = String(value).trim();
      if (key === 'Asset Code' && strVal !== '') {
        customId = strVal;
      } else if (['Vendor', 'purchaseDate', 'purchasePrice', 'lifespanMonths', 'nextMaintenanceDate'].includes(key)) {
        // Handled above
      } else if (key !== 'type' && strVal !== '') {
        detailsArray.push(`${key}: ${strVal}`);
      }
    }

    if (!customId) {
      customId = `AST-${Date.now().toString().slice(-4)}`;
    }

    if (globalAssets.some(a => String(a.id) === customId)) {
      toast.error(`Asset ID "${customId}" already exists. Please use a unique Asset Code.`);
      return;
    }

    const historyEntry = makeHistoryEntry('Created', `Added to inventory`);
    const newAsset: Asset = {
      id: customId,
      type: formData.type || 'Custom',
      details: detailsArray.join(', ') || 'No details provided',
      assignedTo: 'Unassigned',
      status: 'In Storage',
      vendor,
      history: [historyEntry],
    };
    if (purchaseDate) newAsset.purchaseDate = purchaseDate;
    if (rawPrice !== '' && !Number.isNaN(Number(rawPrice))) newAsset.purchasePrice = Number(rawPrice);
    if (rawLifespan !== '' && !Number.isNaN(Number(rawLifespan))) newAsset.lifespanMonths = Number(rawLifespan);
    if (nextMaintenanceDate) newAsset.nextMaintenanceDate = nextMaintenanceDate;

    try {
      await setDoc(doc(db, 'assets', newAsset.id), newAsset);
      if (logActivity) await logActivity(`added new asset ${newAsset.id} (${newAsset.type})`);
      toast.success(`Asset ${newAsset.id} added!`);
      setIsAddFormVisible(false);
      setFormData({ type: 'Desktop', details: '' });
    } catch (err) {
      console.error(err);
      toast.error('Failed to add asset. Please try again.');
    }
  };

  const handleExportExcel = () => {
    const exportData = globalAssets.map(a => {
      const row: Record<string, any> = {
        "Asset ID": a.id,
        "Type": a.type,
        "Vendor": a.vendor || 'Unknown',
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

      row["Assigned Employee"] = a.assignedTo;
      row["Status"] = a.status;
      return row;
    });

    exportToCsv(`Global_Asset_Registry.csv`, exportData);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await parseSpreadsheetFile(file);
      const importedAssets: Asset[] = data.map((row, index) => ({
        id: String(row["Asset ID"] || `NEW-00${index}`),
        type: String(row["Type"] || 'Custom'),
        vendor: String(row["Vendor"] || 'Unknown'),
        details: String(row["Details"] || ''),
        assignedTo: String(row["Assigned Employee"] || 'Unassigned'),
        status: String(row["Status"] || 'In Storage'),
        history: [makeHistoryEntry('Imported from CSV/Excel')],
      }));

      const existingIds = new Set(globalAssets.map(a => a.id));
      const newAssets = importedAssets.filter(a => !existingIds.has(a.id));

      await Promise.all(newAssets.map(asset =>
        setDoc(doc(db, 'assets', String(asset.id)), asset)
      ));
      if (logActivity) logActivity(`imported ${newAssets.length} assets`);
      toast.success(`Successfully imported ${newAssets.length} assets!`, { style: { background: '#1e293b', color: '#fff' } });
    } catch (err) {
      console.error(err);
      toast.error("Failed to import assets.", { style: { background: '#1e293b', color: '#fff' } });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePrintBarcode = (asset: Asset) => {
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

  const handleAddLog = async () => {
    if (!newLogEntry.trim() || !logModalAsset) return;
    const newLog: MaintenanceLog = {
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

  const currentLogAsset = logModalAsset ? globalAssets.find(a => a.id === logModalAsset.id) : null;
  const assetLogs = currentLogAsset?.logs || [];
  const assetHistory = currentLogAsset?.history || [];

  const currentAttachmentsAsset = attachmentsAsset ? globalAssets.find(a => a.id === attachmentsAsset.id) : null;

  return (
    <>
      <div className="top-bar">
        <h1 className="header-title">Global Asset Registry</h1>
        <div className="action-buttons">
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept=".csv, .xlsx, .xls"
            onChange={handleImportExcel}
          />
          <button className="btn btn-primary" onClick={() => setIsAddFormVisible(true)}>
            <Plus size={16} /> Add Asset
          </button>
          <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} /> Import CSV / Excel
          </button>
          <button className="btn btn-primary" onClick={handleExportExcel}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      <div className="content-area">
        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
          <div className="form-control" style={{ display: 'flex', alignItems: 'center', gap: '8px', maxWidth: '400px', flexGrow: 1 }}>
            <Search size={16} color="var(--text-muted)" />
            <input
              type="text"
              id="global-search-input"
              placeholder="Search by ID, Type, or Employee..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', outline: 'none', width: '100%' }}
            />
          </div>
          <button className="btn btn-primary" onClick={() => setScannerTarget('global-search-input')} title="Scan Barcode to Search">
            <Camera size={16} /> Scan to Search
          </button>

          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px' }}
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="All">All Types</option>
            {assetTypes.map(type => (
              <option key={type.id} value={type.label}>{type.label}</option>
            ))}
          </select>

          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px' }}
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="In Storage">In Storage ({MAIN_WAREHOUSE})</option>
          </select>
          
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px' }}
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value)}
          >
            <option value="default">Default Sort</option>
            <option value="ram-desc">Highest RAM</option>
            <option value="specs-desc">Highest Specifications</option>
            <option value="vendor">Sort by Vendor (A-Z)</option>
          </select>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.size > 0 && (
          <div className="glass-panel" style={{ padding: '12px 16px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', border: '1px solid var(--primary)' }}>
            <span style={{ fontWeight: 600, color: 'var(--text-heading)' }}>
              {selectedIds.size} asset{selectedIds.size > 1 ? 's' : ''} selected
            </span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.8125rem' }} onClick={() => setIsBulkAssignOpen(true)}>
                <UserPlus size={14} /> Bulk Assign / Move
              </button>
              <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8125rem', color: 'var(--accent-red)' }} onClick={handleBulkDelete}>
                <Trash2 size={14} /> Bulk Delete
              </button>
              <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8125rem' }} onClick={() => setSelectedIds(new Set())}>
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="data-table-wrapper glass-panel">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '36px' }}>
                  <input
                    type="checkbox"
                    checked={filteredAssets.length > 0 && selectedIds.size === filteredAssets.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>Asset ID</th>
                <th>Type</th>
                <th>Vendor</th>
                <th>Details</th>
                <th>Assigned To / Warehouse</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map(asset => (
                <tr key={asset.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(asset.id)}
                      onChange={() => toggleSelectId(asset.id)}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setDrawerAssetId(asset.id)}
                      style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '600', color: 'var(--accent-blue)', cursor: 'pointer', textDecoration: 'underline' }}
                      title="Open Asset Details"
                    >
                      {asset.id}
                    </button>
                  </td>
                  <td>{asset.type}</td>
                  <td>{asset.vendor || 'Unknown'}</td>
                  <td>{asset.details}</td>
                  <td>{asset.assignedTo === 'Unassigned' ? <span style={{ color: 'var(--text-muted)' }}>📦 {MAIN_WAREHOUSE}</span> : asset.assignedTo}</td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                      <span className={`badge ${asset.status === 'Active' ? 'badge-green' : 'badge-red'}`}>
                        {asset.status}
                      </span>
                      {asset.nextMaintenanceDate && new Date(asset.nextMaintenanceDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && (
                        <span className="badge" style={{ background: 'var(--warning)', color: '#fff', fontSize: '0.7rem' }}>
                          Maint. Due
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setDrawerAssetId(asset.id)} title="View Details">
                        <Eye size={14} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => handlePrintBarcode(asset)} title="Print Barcode">
                        <Printer size={14} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setEditingAsset(asset)} title="Edit Specs">
                        <Edit size={14} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setLogModalAsset(asset)} title="Maintenance Log & History">
                        <ClipboardList size={14} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setAttachmentsAsset(asset)} title="Attachments">
                        <Paperclip size={14} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '6px' }} onClick={() => setAssigningAsset(asset)} title="Transfer/Assign">
                        <UserPlus size={14} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '6px', color: 'var(--accent-red)' }} onClick={() => handleDelete(asset)} title="Delete Asset">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredAssets.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                    No assets match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Asset Modal */}
      {isAddFormVisible && createPortal(
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Add New Asset</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setIsAddFormVisible(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Asset Type</label>
                  <select
                    name="type"
                    className="form-control"
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    required
                  >
                    <option value="Desktop">Desktop</option>
                    <option value="Laptop">Laptop</option>
                    <option value="Monitor">Monitor</option>
                    <option value="Studio Equipment">Studio Equipment</option>
                    <option value="Phone">Phone</option>
                    <option value="Tablet">Tablet</option>
                    <option value="UPS">UPS</option>
                    <option value="Headphone">Headphone</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Vendor (Optional)</label>
                  <input name="Vendor" type="text" className="form-control" placeholder="e.g. Amazon, Dell, Local Shop" />
                </div>

                {formData.type === 'Desktop' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. CAB-001" /></div>
                    <div className="form-group"><label>CPU</label><input name="CPU" type="text" className="form-control" placeholder="e.g. Intel i7" /></div>
                    <div className="form-group"><label>RAM</label><input name="RAM" type="text" className="form-control" placeholder="e.g. 16GB" /></div>
                    <div className="form-group"><label>SSD</label><input name="SSD" type="text" className="form-control" placeholder="e.g. 512GB" /></div>
                    <div className="form-group"><label>HDD</label><input name="HDD" type="text" className="form-control" placeholder="e.g. 1TB" /></div>
                    <div className="form-group"><label>GPU</label><input name="GPU" type="text" className="form-control" placeholder="e.g. RTX 3060" /></div>
                    <div className="form-group"><label>UPS</label><input name="UPS" type="text" className="form-control" placeholder="e.g. UPS-001" /></div>
                  </div>
                )}
                {formData.type === 'Laptop' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. LT-001" /></div>
                    <div className="form-group"><label>Brand</label><input name="Brand" type="text" className="form-control" placeholder="e.g. Dell" /></div>
                    <div className="form-group"><label>Model</label><input name="Model" type="text" className="form-control" placeholder="e.g. XPS 15" /></div>
                    <div className="form-group"><label>Serial Number</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input name="Serial Number" type="text" className="form-control" placeholder="e.g. 123456789" id="global-serial-laptop" style={{ flexGrow: 1 }} />
                        <button type="button" className="btn btn-secondary" style={{ padding: '8px', flexShrink: 0 }} onClick={() => setScannerTarget('global-serial-laptop')} title="Scan Barcode"><Camera size={16} /></button>
                      </div>
                    </div>
                  </div>
                )}
                {formData.type === 'Monitor' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. MON-001" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. Dell U2720Q" /></div>
                    <div className="form-group"><label>Serial Number</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input name="Serial Number" type="text" className="form-control" placeholder="e.g. SN123..." id="global-serial-monitor" style={{ flexGrow: 1 }} />
                        <button type="button" className="btn btn-secondary" style={{ padding: '8px', flexShrink: 0 }} onClick={() => setScannerTarget('global-serial-monitor')} title="Scan Barcode"><Camera size={16} /></button>
                      </div>
                    </div>
                  </div>
                )}
                {formData.type === 'Studio Equipment' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. STU-001" /></div>
                    <div className="form-group">
                      <label>Category</label>
                      <select name="Category" className="form-control">
                        <option value="Cameras">Cameras</option>
                        <option value="Lenses">Lenses</option>
                        <option value="Lighting">Lighting</option>
                        <option value="Audio">Audio</option>
                        <option value="Video">Video</option>
                        <option value="Tripods & Supports">Tripods &amp; Supports</option>
                        <option value="Background & Studio Setup">Background &amp; Studio Setup</option>
                        <option value="Camera Accessories">Camera Accessories</option>
                        <option value="Lighting Accessories">Lighting Accessories</option>
                        <option value="Power Equipment">Power Equipment</option>
                        <option value="Storage & Data">Storage &amp; Data</option>
                        <option value="Studio Furniture">Studio Furniture</option>
                        <option value="Streaming Equipment">Streaming Equipment</option>
                        <option value="Cables & Adapters">Cables &amp; Adapters</option>
                        <option value="Cleaning & Maintenance">Cleaning &amp; Maintenance</option>
                        <option value="Other Studio Equipment">Other Studio Equipment</option>
                      </select>
                    </div>
                    <div className="form-group"><label>Equipment Name</label><input name="Name" type="text" className="form-control" placeholder="e.g. Microphone" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. Shure SM7B" /></div>
                  </div>
                )}
                {formData.type === 'Phone' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. PH-001" /></div>
                    <div className="form-group"><label>Phone Company</label><input name="Company" type="text" className="form-control" placeholder="e.g. Samsung" /></div>
                    <div className="form-group"><label>IMEI</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input name="IMEI" type="text" className="form-control" placeholder="e.g. 35X XXXXX XXXXX X" id="global-imei-phone" style={{ flexGrow: 1 }} />
                        <button type="button" className="btn btn-secondary" style={{ padding: '8px', flexShrink: 0 }} onClick={() => setScannerTarget('global-imei-phone')} title="Scan Barcode"><Camera size={16} /></button>
                      </div>
                    </div>
                    <div className="form-group"><label>Mobile Number</label><input name="Mobile" type="text" className="form-control" placeholder="e.g. +1 555-0199" /></div>
                  </div>
                )}
                {formData.type === 'Tablet' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. TAB-001" /></div>
                    <div className="form-group"><label>Tablet Brand</label><input name="Brand" type="text" className="form-control" placeholder="e.g. iPad" /></div>
                    <div className="form-group"><label>IMEI / Serial</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input name="Serial" type="text" className="form-control" placeholder="e.g. DLX..." id="global-serial-tablet" style={{ flexGrow: 1 }} />
                        <button type="button" className="btn btn-secondary" style={{ padding: '8px', flexShrink: 0 }} onClick={() => setScannerTarget('global-serial-tablet')} title="Scan Barcode"><Camera size={16} /></button>
                      </div>
                    </div>
                  </div>
                )}
                {formData.type === 'UPS' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. UPS-001" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. APC Back-UPS" /></div>
                    <div className="form-group"><label>Capacity (VA/Watts)</label><input name="Capacity" type="text" className="form-control" placeholder="e.g. 1500VA" /></div>
                    <div className="form-group"><label>Battery Replace Date</label><input name="Battery Replace Date" type="date" className="form-control" /></div>
                  </div>
                )}
                {formData.type === 'Headphone' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. HP-001" /></div>
                    <div className="form-group"><label>Brand / Model</label><input name="Brand/Model" type="text" className="form-control" placeholder="e.g. Sony WH-1000XM5" /></div>
                    <div className="form-group"><label>Connectivity</label><input name="Connectivity" type="text" className="form-control" placeholder="e.g. Wired / Bluetooth" /></div>
                  </div>
                )}
                {formData.type === 'Custom' && (
                  <div className="form-grid">
                    <div className="form-group"><label>Asset Code *</label><input required name="Asset Code" type="text" className="form-control" placeholder="e.g. CUS-001" /></div>
                    <div className="form-group"><label>Title</label><input name="Title" type="text" className="form-control" placeholder="Asset title" /></div>
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Description</label><textarea name="Description" className="form-control" rows={3} placeholder="Description..."></textarea></div>
                  </div>
                )}
                
                {/* Pro Features: Financial & Maintenance */}
                <h4 style={{ marginTop: '24px', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-heading)' }}>Financial & Maintenance</h4>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Purchase Date (Optional)</label>
                    <input name="purchaseDate" type="date" className="form-control" />
                  </div>
                  <div className="form-group">
                    <label>Purchase Price ($) (Optional)</label>
                    <input name="purchasePrice" type="number" step="0.01" className="form-control" placeholder="e.g. 1200.00" />
                  </div>
                  <div className="form-group">
                    <label>Expected Lifespan (Months) (Optional)</label>
                    <input name="lifespanMonths" type="number" className="form-control" placeholder="e.g. 36" />
                  </div>
                  <div className="form-group">
                    <label>Next Maintenance Date (Optional)</label>
                    <input name="nextMaintenanceDate" type="date" className="form-control" />
                  </div>
                </div>

              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddFormVisible(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Add Asset</button>
              </div>
            </form>
          </div>
        </div>, document.body
      )}

      {/* Edit Specs Modal */}
      {editingAsset && createPortal(
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Edit Asset: {editingAsset.id}</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setEditingAsset(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Vendor</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editingAsset.vendor || ''}
                    onChange={(e) => setEditingAsset({ ...editingAsset, vendor: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Asset Details (Specs, Model, Serial)</label>
                  <textarea
                    className="form-control"
                    rows={4}
                    value={editingAsset.details}
                    onChange={(e) => setEditingAsset({ ...editingAsset, details: e.target.value })}
                    required
                  ></textarea>
                </div>
                
                <h4 style={{ marginTop: '16px', marginBottom: '8px', color: 'var(--text-heading)' }}>Financial & Maintenance</h4>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Purchase Date</label>
                    <input type="date" className="form-control" value={editingAsset.purchaseDate || ''} onChange={(e) => setEditingAsset({...editingAsset, purchaseDate: e.target.value})} />
                  </div>
                  <div className="form-group">
                    <label>Purchase Price</label>
                    <input type="number" step="0.01" className="form-control" value={editingAsset.purchasePrice || ''} onChange={(e) => setEditingAsset({...editingAsset, purchasePrice: Number(e.target.value)})} />
                  </div>
                  <div className="form-group">
                    <label>Next Maintenance Date</label>
                    <input type="date" className="form-control" value={editingAsset.nextMaintenanceDate || ''} onChange={(e) => setEditingAsset({...editingAsset, nextMaintenanceDate: e.target.value})} />
                  </div>
                </div>

              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditingAsset(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Changes</button>
              </div>
            </form>
          </div>
        </div>, document.body
      )}

      {/* Assign/Transfer Modal */}
      {assigningAsset && createPortal(
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Assign Asset: {assigningAsset.id}</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => { setAssigningAsset(null); setShowQuickAddDept(false); setQuickDeptName(''); setQuickDeptError(''); }}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveAssign}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>Current Holder: <strong>{assigningAsset.assignedTo}</strong></p>
                <div className="form-group">
                  <label>Transfer To Employee, Whole Department, or Unassign</label>
                  <select
                    className="form-control"
                    value={assigningAsset.assignedTo}
                    onChange={(e) => setAssigningAsset({ ...assigningAsset, assignedTo: e.target.value })}
                  >
                    <option value="Unassigned">-- {MAIN_WAREHOUSE} (In Storage) --</option>
                    <optgroup label="Whole Department">
                      {mergeDepartmentNames(savedDepartments, employees).map(dept => (
                        <option key={`dept-${dept}`} value={`Department: ${dept}`}>
                          🏢 {dept} (Whole Department)
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Employees">
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.name}>{emp.name}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {!showQuickAddDept ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ alignSelf: 'flex-start', fontSize: '0.8125rem', padding: '6px 10px' }}
                    onClick={() => { setShowQuickAddDept(true); setQuickDeptError(''); }}
                  >
                    <Plus size={14} /> Add New Department
                  </button>
                ) : (
                  <div style={{ padding: '12px', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 500 }}>New Department Name</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Accounts, IT, HR"
                        value={quickDeptName}
                        onChange={(e) => setQuickDeptName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ whiteSpace: 'nowrap' }}
                        onClick={async () => {
                          setQuickDeptError('');
                          try {
                            const added = await saveDepartment(quickDeptName);
                            setAssigningAsset({ ...assigningAsset, assignedTo: `Department: ${added}` });
                            setQuickDeptName('');
                            setShowQuickAddDept(false);
                          } catch (err: any) {
                            setQuickDeptError(err?.message || 'Failed to add department.');
                          }
                        }}
                      >
                        Add & Select
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => { setShowQuickAddDept(false); setQuickDeptName(''); setQuickDeptError(''); }}
                      >
                        Cancel
                      </button>
                    </div>
                    {quickDeptError && <span style={{ color: 'var(--accent-red)', fontSize: '0.8125rem' }}>{quickDeptError}</span>}
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setAssigningAsset(null); setShowQuickAddDept(false); setQuickDeptName(''); setQuickDeptError(''); }}>Cancel</button>
                <button type="submit" className="btn btn-primary">Transfer Asset</button>
              </div>
            </form>
          </div>
        </div>, document.body
      )}

      {/* Maintenance Log & History Modal */}
      {logModalAsset && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '640px' }}>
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

              <h4>Maintenance Log History</h4>
              <div style={{ marginTop: '12px', maxHeight: '200px', overflowY: 'auto' }}>
                {assetLogs.length > 0 ? assetLogs.map((log, index) => (
                  <div key={index} className="log-entry">
                    <div className="log-date">{log.date}</div>
                    <div style={{ fontSize: '0.875rem' }}>{log.entry}</div>
                  </div>
                )) : <p style={{ color: 'var(--text-muted)' }}>No maintenance logs yet.</p>}
              </div>

              <hr style={{ borderColor: 'var(--border-color)', margin: '24px 0' }} />

              <h4>📋 Full Asset History</h4>
              <div style={{ marginTop: '12px', maxHeight: '200px', overflowY: 'auto' }}>
                {assetHistory.length > 0 ? [...assetHistory].reverse().map((entry, index) => (
                  <div key={index} style={{
                    display: 'flex', gap: '12px', padding: '10px 0',
                    borderBottom: '1px solid var(--border-color)', alignItems: 'flex-start'
                  }}>
                    <div style={{
                      width: '8px', height: '8px', borderRadius: '50%',
                      background: 'var(--accent-blue)', marginTop: '6px', flexShrink: 0
                    }} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{entry.action}</div>
                      {entry.details && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{entry.details}</div>}
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {entry.date} · by {entry.by}
                      </div>
                    </div>
                  </div>
                )) : <p style={{ color: 'var(--text-muted)' }}>No history recorded yet. History is recorded automatically from now on.</p>}
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setLogModalAsset(null)}>Close</button>
            </div>
          </div>
        </div>, document.body
      )}

      {/* Attachments Modal */}
      {attachmentsAsset && currentAttachmentsAsset && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Attachments: {attachmentsAsset.id}</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setAttachmentsAsset(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <AssetAttachments
                assetId={attachmentsAsset.id}
                attachments={currentAttachmentsAsset.attachments || []}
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
        <Suspense fallback={null}>
          <BarcodeScanner
            onScan={(decodedText: string) => {
              const inputElement = document.getElementById(scannerTarget) as HTMLInputElement;
              if (inputElement) {
                let finalValue = decodedText;
                if (decodedText.startsWith('asset:')) {
                  finalValue = decodedText.replace('asset:', '');
                }
                const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
                nativeInputValueSetter.call(inputElement, finalValue);
                const event = new Event('input', { bubbles: true });
                inputElement.dispatchEvent(event);
              }
            }}
            onClose={() => setScannerTarget(null)}
          />
        </Suspense>
      )}

      {/* Bulk Assign Modal */}
      {isBulkAssignOpen && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Bulk Assign ({selectedIds.size} Assets)</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => setIsBulkAssignOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleBulkAssignSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Assign Selected Assets To</label>
                  <select className="form-control" value={bulkAssignee} onChange={(e) => setBulkAssignee(e.target.value)}>
                    <option value="Unassigned">-- {MAIN_WAREHOUSE} (In Storage) --</option>
                    <optgroup label="Whole Department">
                      {mergeDepartmentNames(savedDepartments, employees).map(dept => (
                        <option key={`bulk-dept-${dept}`} value={`Department: ${dept}`}>
                          🏢 {dept} (Whole Department)
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Employees">
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.name}>{emp.name}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsBulkAssignOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Apply to {selectedIds.size} Assets</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Slide-Over Asset Detail Drawer */}
      <AssetDetailDrawer
        asset={drawerAssetId ? globalAssets.find(a => a.id === drawerAssetId) || null : null}
        onClose={() => setDrawerAssetId(null)}
        employees={employees}
        departments={mergeDepartmentNames(savedDepartments, employees)}
        onPrintBarcode={handlePrintBarcode}
        logActivity={logActivity}
      />
    </>
  );
};

export default GlobalAssetPanel;

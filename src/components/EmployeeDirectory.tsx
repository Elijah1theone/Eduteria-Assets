import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Plus, UserCircle, Search, X, Trash2, Upload, Download, Users, ChevronDown, Building2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { subscribeDepartments, saveDepartment, removeDepartment, mergeDepartmentNames, type Department } from '../utils/departments';

interface EmployeeDirectoryProps {
  employees?: any[];
  isLoading?: boolean;
  onSelectEmployee?: (emp: any) => void;
  onAddEmployee?: (emp: any) => void;
  onDeleteEmployee?: (id: string, e: any) => void;
  globalAction?: string | null;
  setGlobalAction?: (action: string | null) => void;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (term: string) => void;
}

const EmployeeDirectory = ({ employees = [], isLoading = false, onSelectEmployee, onAddEmployee, onDeleteEmployee, globalAction, setGlobalAction, globalSearchTerm, setGlobalSearchTerm }: EmployeeDirectoryProps) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [savedDepartments, setSavedDepartments] = useState<Department[]>([]);
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [deptError, setDeptError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (globalSearchTerm !== undefined) {
      setSearchTerm(globalSearchTerm);
    }
  }, [globalSearchTerm]);

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    if (setGlobalSearchTerm) setGlobalSearchTerm(val);
  };

  useEffect(() => {
    if (globalAction === 'add-employee') {
      setIsModalOpen(true);
      if (setGlobalAction) setGlobalAction(null);
    }
  }, [globalAction, setGlobalAction]);

  useEffect(() => {
    const unsub = subscribeDepartments(setSavedDepartments);
    return () => unsub();
  }, []);

  // Derive unique sorted department list (saved in Firestore + existing employee departments)
  const mergedDepartmentNames = mergeDepartmentNames(savedDepartments, employees);
  const departments = ['All', ...mergedDepartmentNames];

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError('');
    try {
      await saveDepartment(newDeptName);
      setNewDeptName('');
    } catch (err: any) {
      setDeptError(err?.message || 'Failed to add department.');
    }
  };

  const handleExport = () => {
    if (!employees || employees.length === 0) return;
    const exportData = employees.map(emp => ({
      'Employee ID': emp.empId || '',
      Name: emp.name,
      'Phone Number': emp.mobile,
      Department: emp.department,
      Designation: emp.role,
      Floor: emp.floor,
      Center: emp.center
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Employees");
    XLSX.writeFile(wb, "Employees.csv", { bookType: "csv" });
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const data = new Uint8Array(event.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const json = XLSX.utils.sheet_to_json(worksheet);

      json.forEach((row, index) => {
        const name = row['Name'] || row['name'] || '';
        const mobile = row['Phone Number'] || row['phone'] || row['mobile'] || row['Mobile'] || '';
        
        if (!name || !mobile) return; 

        if (employees.find(emp => emp.mobile === String(mobile))) {
          return; 
        }

        const newEmp = {
          id: crypto.randomUUID(),
          empId: row['Employee ID'] || row['employee id'] || row['EmpId'] || '',
          name: name,
          mobile: String(mobile),
          department: row['Department'] || row['department'] || '',
          role: row['Designation'] || row['designation'] || row['Role'] || row['role'] || '',
          floor: row['Floor'] || row['floor'] || '',
          center: row['Center'] || row['center'] || ''
        };
        onAddEmployee(newEmp);
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Form State
  const [formData, setFormData] = useState({
    empId: '',
    name: '',
    mobile: '',
    department: '',
    role: '', // maps to designation
    floor: '',
    center: ''
  });

  const handleInputChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const resetForm = () => {
    setFormData({ empId: '', name: '', mobile: '', department: '', role: '', floor: '', center: '' });
    setErrorMsg('');
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg('');

    // Unique ID check based on Phone Number
    const existingUser = employees.find(emp => emp.mobile === formData.mobile);
    
    if (existingUser) {
      setErrorMsg(`User already detected! Navigating to ${existingUser.name}'s profile...`);
      setTimeout(() => {
        setIsModalOpen(false);
        onSelectEmployee(existingUser);
      }, 1500);
      return;
    }

    const newEmp = {
      id: Date.now(),
      empId: formData.empId,
      name: formData.name,
      mobile: formData.mobile,
      department: formData.department,
      role: formData.role,
      floor: formData.floor,
      center: formData.center
    };

    onAddEmployee(newEmp);
    setIsModalOpen(false);
    onSelectEmployee(newEmp); // Go directly to their new profile
  };

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch =
      (emp.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (emp.empId || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (emp.mobile || '').includes(searchTerm);
    const matchesDept =
      selectedDepartment === 'All' || (emp.department || '') === selectedDepartment;
    return matchesSearch && matchesDept;
  });

  return (
    <>
      <div className="top-bar">
        <h1 className="header-title">Employee Directory</h1>
        <div className="action-buttons" style={{ display: 'flex', gap: '8px' }}>
          <input 
            type="file" 
            accept=".csv, .xlsx, .xls" 
            style={{ display: 'none' }} 
            ref={fileInputRef}
            onChange={handleImport}
          />
          <button className="btn btn-secondary" onClick={() => fileInputRef.current.click()}>
            <Upload size={16} /> Import
          </button>
          <button className="btn btn-secondary" onClick={handleExport}>
            <Download size={16} /> Export
          </button>
          <button className="btn btn-secondary" onClick={() => setIsDeptModalOpen(true)}>
            <Building2 size={16} /> Departments
          </button>
          <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
            <Plus size={16} /> Add New Employee
          </button>
        </div>
      </div>

      <div className="content-area">
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Search Box */}
          <div className="form-control" style={{ display: 'flex', alignItems: 'center', gap: '8px', maxWidth: '400px', flexGrow: 1 }}>
            <Search size={16} color="var(--text-muted)" />
            <input 
              id="employee-search-input"
              type="text" 
              placeholder="Search by Name or Mobile..." 
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', outline: 'none', width: '100%' }}
            />
          </div>

          {/* Department Filter */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <select
              id="department-filter"
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              style={{
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                color: 'var(--text-heading)',
                cursor: 'pointer',
                fontSize: '0.875rem',
                fontWeight: '500',
                outline: 'none',
                padding: '8px 36px 8px 12px',
                transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                minWidth: '180px',
              }}
              onFocus={e => {
                e.target.style.borderColor = 'var(--primary)';
                e.target.style.boxShadow = '0 0 0 3px rgba(60, 80, 224, 0.15)';
              }}
              onBlur={e => {
                e.target.style.borderColor = 'var(--border-color)';
                e.target.style.boxShadow = 'none';
              }}
            >
              {departments.map(dept => (
                <option key={dept} value={dept} style={{ background: 'var(--bg-panel)', color: 'var(--text-heading)' }}>
                  {dept === 'All' ? '🏢 All Departments' : dept}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              style={{ position: 'absolute', right: '10px', pointerEvents: 'none', color: '#94a3b8' }}
            />
          </div>

          {/* Result count badge */}
          {!isLoading && (
            <span style={{
              background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
              borderRadius: '999px',
              color: '#fff',
              fontSize: '0.75rem',
              fontWeight: '600',
              padding: '5px 14px',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(99,102,241,0.3)',
            }}>
              {filteredEmployees.length} {filteredEmployees.length === 1 ? 'employee' : 'employees'}
            </span>
          )}
        </div>

        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
            {[1, 2, 3, 4, 5, 6].map((skel) => (
              <div key={skel} className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                  <div className="skeleton" style={{ width: '48px', height: '48px', borderRadius: '50%' }}></div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '4px' }}>
                    <div className="skeleton" style={{ height: '20px', width: '70%' }}></div>
                    <div className="skeleton" style={{ height: '14px', width: '50%' }}></div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                  <div className="skeleton" style={{ height: '14px', width: '90%' }}></div>
                  <div className="skeleton" style={{ height: '14px', width: '80%' }}></div>
                  <div className="skeleton" style={{ height: '14px', width: '85%' }}></div>
                </div>
                <div className="skeleton" style={{ height: '36px', width: '100%', marginTop: 'auto' }}></div>
              </div>
            ))}
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="empty-state">
            <Users size={48} style={{ opacity: 0.5, marginBottom: '16px' }} />
            <h3>No employees found</h3>
            <p>Get started by adding a new employee or importing a list.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
            {filteredEmployees.map(emp => (
              <div 
                key={emp.id} 
                className="glass-panel" 
                style={{ padding: '24px', cursor: 'pointer', transition: 'transform 0.2s ease', display: 'flex', flexDirection: 'column', gap: '16px' }}
                onClick={() => onSelectEmployee(emp)}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <UserCircle size={48} color="var(--accent-blue)" />
                    <div>
                      <h3 style={{ fontSize: '1.125rem', fontWeight: '600', marginBottom: '4px' }}>{emp.name}</h3>
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{emp.role}</p>
                    </div>
                  </div>
                  <button 
                    className="btn btn-secondary" 
                    style={{ padding: '6px', color: 'var(--accent-red)' }} 
                    onClick={(e) => onDeleteEmployee(emp.id, e)}
                    title="Delete Employee"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {emp.empId && <p><strong>Emp ID:</strong> {emp.empId}</p>}
                  <p><strong>Mobile:</strong> {emp.mobile}</p>
                  <p><strong>Dept:</strong> {emp.department}</p>
                  <p><strong>Location:</strong> {emp.floor}, {emp.center}</p>
                </div>
                <button className="btn btn-secondary" style={{ marginTop: 'auto', justifyContent: 'center' }}>
                  View Profile & Assets
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Employee Modal */}
      {isModalOpen && createPortal(
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Add New Employee</h3>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={handleCloseModal}>
                <X size={16} />
              </button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                
                {errorMsg && (
                  <div style={{ padding: '12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--accent-red)', color: 'var(--accent-red)', borderRadius: '8px' }}>
                    {errorMsg}
                  </div>
                )}

                <div className="form-group">
                  <label>Employee ID</label>
                  <input name="empId" type="text" className="form-control" placeholder="e.g. EMP-001" value={formData.empId} onChange={handleInputChange} />
                </div>
                <div className="form-group">
                  <label>Name *</label>
                  <input required name="name" type="text" className="form-control" value={formData.name} onChange={handleInputChange} />
                </div>
                <div className="form-group">
                  <label>Phone Number (Unique ID) *</label>
                  <input required name="mobile" type="text" className="form-control" placeholder="e.g. +1234567890" value={formData.mobile} onChange={handleInputChange} />
                </div>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Department</label>
                    <input name="department" type="text" list="department-suggestions" className="form-control" value={formData.department} onChange={handleInputChange} />
                    <datalist id="department-suggestions">
                      {mergedDepartmentNames.map(dept => (
                        <option key={dept} value={dept} />
                      ))}
                    </datalist>
                  </div>
                  <div className="form-group">
                    <label>Designation</label>
                    <input name="role" type="text" className="form-control" value={formData.role} onChange={handleInputChange} />
                  </div>
                </div>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Floor</label>
                    <input name="floor" type="text" className="form-control" value={formData.floor} onChange={handleInputChange} />
                  </div>
                  <div className="form-group">
                    <label>Center</label>
                    <input name="center" type="text" className="form-control" value={formData.center} onChange={handleInputChange} />
                  </div>
                </div>
              </div>
              
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Employee</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Manage / Add Department Modal */}
      {isDeptModalOpen && createPortal(
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2>Manage Departments</h2>
              <button className="btn btn-secondary" style={{ padding: '4px' }} onClick={() => { setIsDeptModalOpen(false); setDeptError(''); }}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <form onSubmit={handleAddDepartment} style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Enter new department name (e.g. Sales)"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
                  <Plus size={16} /> Add
                </button>
              </form>

              {deptError && (
                <div style={{ padding: '10px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--accent-red)', color: 'var(--accent-red)', borderRadius: '8px', fontSize: '0.875rem' }}>
                  {deptError}
                </div>
              )}

              <div>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  Available Departments ({mergedDepartmentNames.length})
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '240px', overflowY: 'auto' }}>
                  {mergedDepartmentNames.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No departments yet.</p>
                  ) : (
                    mergedDepartmentNames.map(name => {
                      const saved = savedDepartments.find(d => d.name.toLowerCase() === name.toLowerCase());
                      return (
                        <div key={name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                          <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{name}</span>
                          {saved ? (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '4px 8px', color: '#f87171' }}
                              onClick={() => removeDepartment(saved.id)}
                              title="Remove saved department"
                            >
                              <Trash2 size={14} />
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>From employees</span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => { setIsDeptModalOpen(false); setDeptError(''); }}>Done</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default EmployeeDirectory;

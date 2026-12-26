import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Search, Bell, Moon, Sun, User, AlertTriangle, Plus, Users, Box, Palette, Check, QrCode, Building2, Flame, X } from 'lucide-react';
import { auth } from '../firebase';

const BarcodeScanner = lazy(() => import('./BarcodeScanner'));

const THEME_PRESETS = [
  { id: 'midnight-violet', label: 'Midnight Violet', swatch: '#8b5cf6' },
  { id: 'clean-light', label: 'Clean Light', swatch: '#2563eb' },
  { id: 'ocean-blue', label: 'Ocean Blue', swatch: '#0ea5e9' },
  { id: 'emerald-slate', label: 'Emerald Slate', swatch: '#10b981' },
];

interface HeaderProps {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  theme?: string;
  setTheme?: (theme: string) => void;
  globalAssets?: any[];
  employees?: any[];
  fireExtinguishers?: any[];
  setActiveTab?: (tab: string) => void;
  setGlobalAction?: (action: string) => void;
  globalSearchTerm?: string;
  setGlobalSearchTerm?: (term: string) => void;
  activeTab?: string;
  onSelectEmployee?: (emp: any) => void;
  onOpenAssetById?: (assetId: string) => void;
}

const Header: React.FC<HeaderProps> = ({
  isDarkMode,
  toggleDarkMode,
  theme = 'midnight-violet',
  setTheme,
  globalAssets = [],
  employees = [],
  fireExtinguishers = [],
  setActiveTab,
  setGlobalAction,
  globalSearchTerm = '',
  setGlobalSearchTerm,
  onSelectEmployee,
  onOpenAssetById,
}) => {
  const user = auth.currentUser;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [showHeaderScanner, setShowHeaderScanner] = useState(false);

  // Ctrl+K / Cmd+K shortcut to focus universal search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setShowQuickSearch(true);
      } else if (e.key === 'Escape') {
        setShowQuickSearch(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Compute Maintenance Alerts
  const maintenanceAlerts = globalAssets.filter(asset => {
    if (!asset.nextMaintenanceDate) return false;
    const maintenanceDate = new Date(asset.nextMaintenanceDate);
    const thresholdDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return maintenanceDate < thresholdDate;
  });

  // Universal Search Results across Employees, Assets, Departments, Fire Extinguishers
  const q = globalSearchTerm.trim().toLowerCase();
  const matchedEmployees = q
    ? employees.filter(e =>
        (e.name || '').toLowerCase().includes(q) ||
        (e.empId || '').toLowerCase().includes(q) ||
        (e.mobile || '').includes(q)
      ).slice(0, 4)
    : [];

  const matchedAssets = q
    ? globalAssets.filter(a =>
        String(a.id || '').toLowerCase().includes(q) ||
        String(a.type || '').toLowerCase().includes(q) ||
        String(a.details || '').toLowerCase().includes(q) ||
        String(a.assignedTo || '').toLowerCase().includes(q) ||
        String(a.warehouse || '').toLowerCase().includes(q)
      ).slice(0, 5)
    : [];

  const uniqueDepts = Array.from(new Set(employees.map(e => (e.department || '').trim()).filter(Boolean)));
  const matchedDepts = q
    ? uniqueDepts.filter(d => d.toLowerCase().includes(q)).slice(0, 3)
    : [];

  const matchedFire = q
    ? fireExtinguishers.filter(f =>
        String(f.id || '').toLowerCase().includes(q) ||
        String(f.location || '').toLowerCase().includes(q)
      ).slice(0, 3)
    : [];

  const hasAnyResults = matchedEmployees.length + matchedAssets.length + matchedDepts.length + matchedFire.length > 0;

  return (
    <header className="header">
      <div className="header-container">
        <div className="header-search" style={{ position: 'relative' }}>
          <Search size={18} color="var(--text-main)" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search employees, assets, departments... (Ctrl+K)"
            value={globalSearchTerm}
            onFocus={() => setShowQuickSearch(true)}
            onChange={(e) => {
              if (setGlobalSearchTerm) setGlobalSearchTerm(e.target.value);
              setShowQuickSearch(true);
            }}
          />
          {globalSearchTerm && (
            <button
              type="button"
              onClick={() => {
                if (setGlobalSearchTerm) setGlobalSearchTerm('');
                setShowQuickSearch(false);
              }}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', cursor: 'pointer', display: 'flex', padding: '2px' }}
              title="Clear search"
            >
              <X size={14} />
            </button>
          )}

          {/* Ctrl+K Universal Quick-Search Dropdown */}
          {showQuickSearch && q.length > 0 && (
            <div style={{
              position: 'absolute',
              top: 'calc(100% + 10px)',
              left: 0,
              right: 0,
              minWidth: '340px',
              maxHeight: '420px',
              overflowY: 'auto',
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              boxShadow: 'var(--shadow-default)',
              backdropFilter: 'blur(16px)',
              zIndex: 1100,
            }}>
              {!hasAnyResults ? (
                <div style={{ padding: '16px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-main)' }}>
                  No matches found for "{globalSearchTerm}"
                </div>
              ) : (
                <>
                  {matchedEmployees.length > 0 && (
                    <div>
                      <div style={{ padding: '8px 14px', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)' }}>
                        Employees
                      </div>
                      {matchedEmployees.map(emp => (
                        <button
                          key={emp.id}
                          className="hover-bg-body"
                          style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', textAlign: 'left', color: 'var(--text-heading)' }}
                          onClick={() => {
                            setShowQuickSearch(false);
                            if (onSelectEmployee) onSelectEmployee(emp);
                          }}
                        >
                          <Users size={15} color="var(--primary)" />
                          <div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{emp.name}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-main)' }}>{emp.department || 'No Dept'} • {emp.empId || emp.mobile}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedAssets.length > 0 && (
                    <div>
                      <div style={{ padding: '8px 14px', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)' }}>
                        Assets
                      </div>
                      {matchedAssets.map(asset => (
                        <button
                          key={asset.id}
                          className="hover-bg-body"
                          style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', textAlign: 'left', color: 'var(--text-heading)' }}
                          onClick={() => {
                            setShowQuickSearch(false);
                            if (onOpenAssetById) onOpenAssetById(asset.id);
                          }}
                        >
                          <Box size={15} color="var(--success)" />
                          <div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{asset.id} ({asset.type})</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-main)' }}>
                              {asset.assignedTo === 'Unassigned' ? `Warehouse: ${asset.warehouse || 'Main Warehouse'}` : asset.assignedTo}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedDepts.length > 0 && (
                    <div>
                      <div style={{ padding: '8px 14px', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)' }}>
                        Departments
                      </div>
                      {matchedDepts.map(dept => (
                        <button
                          key={dept}
                          className="hover-bg-body"
                          style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', textAlign: 'left', color: 'var(--text-heading)' }}
                          onClick={() => {
                            setShowQuickSearch(false);
                            if (setActiveTab) setActiveTab('departments');
                          }}
                        >
                          <Building2 size={15} color="var(--accent-blue)" />
                          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{dept}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedFire.length > 0 && (
                    <div>
                      <div style={{ padding: '8px 14px', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)' }}>
                        Fire Safety
                      </div>
                      {matchedFire.map(fe => (
                        <button
                          key={fe.id}
                          className="hover-bg-body"
                          style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', textAlign: 'left', color: 'var(--text-heading)' }}
                          onClick={() => {
                            setShowQuickSearch(false);
                            if (setActiveTab) setActiveTab('fire');
                          }}
                        >
                          <Flame size={15} color="var(--warning)" />
                          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{fe.id} — {fe.location}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        
        <div className="header-actions">
          {/* Scan-to-Lookup Button */}
          <button
            className="icon-btn"
            onClick={() => setShowHeaderScanner(true)}
            title="Scan Barcode / QR to Lookup Asset"
          >
            <QrCode size={20} />
          </button>

          {/* Universal Create Button */}
          <div style={{ position: 'relative' }}>
            <button 
              className="btn btn-primary" 
              style={{ width: '36px', height: '36px', padding: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', borderRadius: '50%' }}
              onClick={() => setShowAddMenu(!showAddMenu)}
              title="Create New..."
            >
              <Plus size={20} />
            </button>
            
            {showAddMenu && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 12px)',
                right: 0,
                width: '200px',
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                boxShadow: 'var(--shadow-default)',
                zIndex: 1000,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.02)' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', textTransform: 'uppercase' }}>Create New</span>
                </div>
                <button 
                  style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', border: 'none', background: 'transparent', color: 'var(--text-heading)', cursor: 'pointer', textAlign: 'left', width: '100%', fontSize: '0.875rem' }} 
                  className="hover-bg-body"
                  onClick={() => {
                    setShowAddMenu(false);
                    if (setActiveTab) setActiveTab('employees');
                    if (setGlobalAction) setGlobalAction('add-employee');
                  }}
                >
                  <Users size={16} color="var(--primary)" /> Employee
                </button>
                <button 
                  style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', border: 'none', background: 'transparent', color: 'var(--text-heading)', cursor: 'pointer', textAlign: 'left', width: '100%', fontSize: '0.875rem' }} 
                  className="hover-bg-body"
                  onClick={() => {
                    setShowAddMenu(false);
                    if (setActiveTab) setActiveTab('all-assets');
                    if (setGlobalAction) setGlobalAction('add-asset');
                  }}
                >
                  <Box size={16} color="var(--success)" /> Asset
                </button>
              </div>
            )}
          </div>

          {/* Theme Switcher */}
          <div style={{ position: 'relative' }}>
            <button className="icon-btn" onClick={() => setShowThemeMenu(!showThemeMenu)} title="Switch UI Theme">
              <Palette size={20} />
            </button>

            {showThemeMenu && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 12px)',
                right: 0,
                width: '210px',
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                boxShadow: 'var(--shadow-default)',
                zIndex: 1000,
                overflow: 'hidden',
                backdropFilter: 'blur(16px)',
              }}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', textTransform: 'uppercase' }}>
                  UI Theme
                </div>
                {THEME_PRESETS.map(preset => (
                  <button
                    key={preset.id}
                    className="hover-bg-body"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '10px 14px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-heading)',
                      cursor: 'pointer',
                      fontSize: '0.875rem',
                    }}
                    onClick={() => {
                      if (setTheme) setTheme(preset.id);
                      setShowThemeMenu(false);
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: preset.swatch, display: 'inline-block' }} />
                      {preset.label}
                    </span>
                    {theme === preset.id && <Check size={15} color="var(--primary)" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Light / Dark Quick Toggle */}
          <button className="icon-btn" onClick={toggleDarkMode} title="Toggle Light / Dark Mode">
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          
          {/* Notifications */}
          <div style={{ position: 'relative' }}>
            <button className="icon-btn" style={{ position: 'relative' }} onClick={() => setShowNotifications(!showNotifications)}>
              <Bell size={20} />
              {maintenanceAlerts.length > 0 && <span className="notification-dot"></span>}
            </button>
            
            {showNotifications && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 12px)',
                right: 0,
                width: '320px',
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                boxShadow: 'var(--shadow-default)',
                zIndex: 1000,
                display: 'flex',
                flexDirection: 'column'
              }}>
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-heading)' }}>Notifications</h4>
                  <span style={{ fontSize: '0.75rem', background: 'var(--primary)', color: 'white', padding: '2px 8px', borderRadius: '999px' }}>
                    {maintenanceAlerts.length} New
                  </span>
                </div>
                
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {maintenanceAlerts.length === 0 ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-main)' }}>
                      No new notifications.
                    </div>
                  ) : (
                    maintenanceAlerts.map(asset => (
                      <div
                        key={asset.id}
                        style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', gap: '12px', cursor: 'pointer' }}
                        className="hover-bg-body"
                        onClick={() => {
                          setShowNotifications(false);
                          if (onOpenAssetById) onOpenAssetById(asset.id);
                        }}
                      >
                        <div style={{ color: 'var(--warning)', marginTop: '2px' }}>
                          <AlertTriangle size={18} />
                        </div>
                        <div>
                          <p style={{ margin: '0 0 4px 0', fontSize: '0.875rem', color: 'var(--text-heading)', fontWeight: 500 }}>
                            Maintenance Due
                          </p>
                          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-main)' }}>
                            {asset.type} ({asset.id}) is due for maintenance on {new Date(asset.nextMaintenanceDate).toLocaleDateString()}.
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          
          {/* Profile Dropdown (Simplified) */}
          <div className="header-profile">
            <div className="profile-info">
              <span className="profile-name">{user?.displayName || user?.email?.split('@')[0] || 'User'}</span>
              <span className="profile-role">Admin</span>
            </div>
            <div className="profile-avatar">
              <User size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* Header Scan-to-Lookup Scanner */}
      {showHeaderScanner && (
        <Suspense fallback={null}>
          <BarcodeScanner
            onScan={(decodedText: string) => {
              const cleaned = decodedText.startsWith('asset:') ? decodedText.replace('asset:', '') : decodedText;
              setShowHeaderScanner(false);
              if (onOpenAssetById) onOpenAssetById(cleaned.trim());
            }}
            onClose={() => setShowHeaderScanner(false)}
          />
        </Suspense>
      )}
    </header>
  );
};

export default Header;

import { useState, useEffect, lazy, Suspense, type ComponentType } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { Toaster, toast } from 'react-hot-toast';
import Sidebar from './components/Sidebar';
import Login from './components/Login';
import Header from './components/Header';

/**
 * Wraps React.lazy so stale hashed chunk errors after a new deploy
 * automatically trigger a one-time page reload to fetch the latest index.html.
 */
function lazyWithRetry<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await factory();
      sessionStorage.removeItem('chunk_reload_attempted');
      return mod;
    } catch (err) {
      const alreadyReloaded = sessionStorage.getItem('chunk_reload_attempted');
      if (!alreadyReloaded) {
        sessionStorage.setItem('chunk_reload_attempted', '1');
        window.location.reload();
      }
      throw err;
    }
  });
}

const EmployeeDirectory = lazyWithRetry(() => import('./components/EmployeeDirectory'));
const Departments = lazyWithRetry(() => import('./components/Departments'));
const EmployeeProfile = lazyWithRetry(() => import('./components/EmployeeProfile'));
const FireExtinguishers = lazyWithRetry(() => import('./components/FireExtinguishers'));
const UserControl = lazyWithRetry(() => import('./components/UserControl'));
const BulkBarcodeGenerator = lazyWithRetry(() => import('./components/BulkBarcodeGenerator'));
const GlobalAssetPanel = lazyWithRetry(() => import('./components/GlobalAssetPanel'));
const Dashboard = lazyWithRetry(() => import('./components/Dashboard'));
import { auth, db } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, doc, setDoc, deleteDoc, updateDoc, addDoc, serverTimestamp, query, orderBy, limit } from 'firebase/firestore';
import { useSessionTimeout } from './hooks/useSessionTimeout';
import { useSessionGuard } from './hooks/useSessionGuard';
import { Employee, ActivityLogEntry } from './types';

function FallbackRender({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  const isChunkError = /dynamically imported module|loading chunk/i.test(error.message);
  return (
    <div style={{ padding: '40px', color: '#ef4444' }}>
      <h2 style={{ marginBottom: '16px' }}>Something went wrong.</h2>
      <pre style={{ background: 'rgba(239,68,68,0.1)', padding: '16px', borderRadius: '8px', overflowX: 'auto' }}>
        {error.message}
      </pre>
      <button
        className="btn btn-primary"
        style={{ marginTop: '16px' }}
        onClick={() => (isChunkError ? window.location.reload() : resetErrorBoundary())}
      >
        {isChunkError ? 'Reload App' : 'Try again'}
      </button>
    </div>
  );
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsAuthenticated(!!user);
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Theme State
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('eduteria_theme') || 'midnight-violet');
  const [lastDarkTheme, setLastDarkTheme] = useState<string>(() => localStorage.getItem('eduteria_last_dark_theme') || 'midnight-violet');
  const isDarkMode = theme !== 'clean-light';

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('eduteria_theme', theme);
    if (theme === 'clean-light') {
      document.body.classList.remove('dark');
    } else {
      document.body.classList.add('dark');
      setLastDarkTheme(theme);
      localStorage.setItem('eduteria_last_dark_theme', theme);
    }
  }, [theme]);

  const toggleDarkMode = () => {
    setTheme(isDarkMode ? 'clean-light' : lastDarkTheme);
  };

  // Session security hooks
  const { warningVisible, minutesLeft } = useSessionTimeout(isAuthenticated);
  useSessionGuard(isAuthenticated);
  
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [globalAction, setGlobalAction] = useState<string | null>(null);
  const [globalSearchTerm, setGlobalSearchTerm] = useState('');
  const [focusedAssetId, setFocusedAssetId] = useState<string | null>(null);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setGlobalSearchTerm('');
  };

  const handleOpenAssetById = (assetId: string) => {
    setFocusedAssetId(assetId);
    setActiveTab('all-assets');
  };

  // Lifted state for employees so it can be modified
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [globalAssets, setGlobalAssets] = useState<any[]>([]);
  const [fireExtinguishers, setFireExtinguishers] = useState<any[]>([]);
  const [isEmployeesLoading, setIsEmployeesLoading] = useState(true);
  
  // Activity Log State
  const [recentActivities, setRecentActivities] = useState<ActivityLogEntry[]>([]);

  // Fetch employees and assets
  useEffect(() => {
    if (isAuthenticated) {
      const unsubscribeEmp = onSnapshot(collection(db, 'employees'), (snapshot) => {
        const empData: Employee[] = [];
        snapshot.forEach(doc => {
          empData.push({ id: doc.id, ...doc.data() } as Employee);
        });
        setEmployees(empData);
        setIsEmployeesLoading(false);
      });

      const unsubscribeAssets = onSnapshot(collection(db, 'assets'), (snapshot) => {
        const assetsData: any[] = [];
        snapshot.forEach(doc => {
          assetsData.push({ id: doc.id, ...doc.data() });
        });
        setGlobalAssets(assetsData);
      });

      const unsubscribeFire = onSnapshot(collection(db, 'fireExtinguishers'), (snapshot) => {
        const fireData: any[] = [];
        snapshot.forEach(doc => {
          fireData.push({ id: doc.id, ...doc.data() });
        });
        setFireExtinguishers(fireData);
      });

      return () => {
        unsubscribeEmp();
        unsubscribeAssets();
        unsubscribeFire();
      };
    }
  }, [isAuthenticated]);

  // Fetch recent activity
  useEffect(() => {
    if (isAuthenticated) {
      const q = query(collection(db, 'activity_log'), orderBy('timestamp', 'desc'), limit(20));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const activities: ActivityLogEntry[] = [];
        snapshot.forEach(doc => {
          activities.push({ id: doc.id, ...doc.data() } as ActivityLogEntry);
        });
        setRecentActivities(activities);
      });
      return () => unsubscribe();
    }
  }, [isAuthenticated]);

  const logActivity = async (actionDesc: string) => {
    try {
      const user = auth.currentUser;
      const userName = user?.displayName || user?.email?.split('@')[0] || "Unknown User";
      await addDoc(collection(db, 'activity_log'), {
        user: userName,
        action: actionDesc,
        timestamp: serverTimestamp(),
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(userName)}&background=random`
      });
    } catch (err) {
      console.error("Failed to log activity:", err);
    }
  };

  const handleNavigateToProfile = (employee: Employee) => {
    setSelectedEmployee(employee);
    setActiveTab('employee-profile');
  };

  const handleBackToDirectory = () => {
    setSelectedEmployee(null);
    setActiveTab('employees');
  };

  const addEmployee = async (newEmp: Employee) => {
    try {
      await setDoc(doc(db, 'employees', String(newEmp.id)), newEmp);
      await logActivity(`added new employee ${newEmp.name}`);
      toast.success(`Employee ${newEmp.name} added!`, { style: { background: '#1e293b', color: '#fff' } });
    } catch (err) {
      console.error(err);
      toast.error("Failed to add employee.", { style: { background: '#1e293b', color: '#fff' } });
    }
  };

  const updateEmployee = async (updatedEmp: Employee) => {
    try {
      await updateDoc(doc(db, 'employees', String(updatedEmp.id)), updatedEmp as any);
      setSelectedEmployee(updatedEmp);
      await logActivity(`updated employee profile for ${updatedEmp.name}`);
      toast.success(`Employee ${updatedEmp.name} updated!`, { style: { background: '#1e293b', color: '#fff' } });
    } catch (err) {
      console.error(err);
      toast.error("Failed to update employee.", { style: { background: '#1e293b', color: '#fff' } });
    }
  };

  const deleteEmployee = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const empName = employees.find(emp => String(emp.id) === String(id))?.name || "an employee";
      await deleteDoc(doc(db, 'employees', String(id)));
      await logActivity(`deleted employee record for ${empName}`);
      toast.success(`Employee ${empName} deleted!`, { style: { background: '#1e293b', color: '#fff' } });
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete employee.", { style: { background: '#1e293b', color: '#fff' } });
    }
  };


  if (isAuthLoading) {
    return <div style={{ height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'white' }}>Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <div className="app-container">
      <Toaster position="bottom-right" reverseOrder={false} />
      <Sidebar activeTab={activeTab} setActiveTab={handleTabChange} />
      
      <div className="main-wrapper">
        <Header 
          isDarkMode={isDarkMode} 
          toggleDarkMode={toggleDarkMode}
          theme={theme}
          setTheme={setTheme}
          globalAssets={globalAssets}
          employees={employees}
          fireExtinguishers={fireExtinguishers}
          setActiveTab={setActiveTab} 
          setGlobalAction={setGlobalAction} 
          globalSearchTerm={globalSearchTerm}
          setGlobalSearchTerm={setGlobalSearchTerm}
          activeTab={activeTab}
          onSelectEmployee={handleNavigateToProfile}
          onOpenAssetById={handleOpenAssetById}
        />
        
        <main className="main-content">
          {/* Inactivity warning banner */}
          {warningVisible && (
          <div style={{
            position: 'sticky',
            top: 0,
            zIndex: 100,
            background: 'linear-gradient(90deg, rgba(245,158,11,0.15), rgba(245,158,11,0.08))',
            border: '1px solid rgba(245,158,11,0.3)',
            borderRadius: '10px',
            padding: '10px 18px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            color: '#f59e0b',
            fontSize: '0.875rem',
            fontWeight: 500,
            animation: 'pulse 2s infinite',
          }}>
            <span style={{ fontSize: '1.1rem' }}>⚠️</span>
            <span>
              Your session will expire in <strong>{minutesLeft} minute{minutesLeft !== 1 ? 's' : ''}</strong> due to inactivity.
              Move your mouse or press a key to stay signed in.
            </span>
          </div>
        )}

        <ErrorBoundary FallbackComponent={FallbackRender} onReset={() => {}}>
          <Suspense fallback={<div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-main)' }}>Loading view...</div>}>
            <div key={activeTab} className="view-transition" style={{ width: '100%', height: '100%' }}>
              {activeTab === 'dashboard' && (
                <Dashboard setActiveTab={setActiveTab} recentActivities={recentActivities} employees={employees} globalAssets={globalAssets} fireExtinguishers={fireExtinguishers} setGlobalSearchTerm={setGlobalSearchTerm} />
              )}
              {activeTab === 'employees' && (
                <EmployeeDirectory 
                  employees={employees}
                  isLoading={isEmployeesLoading}
                  onSelectEmployee={handleNavigateToProfile} 
                  onAddEmployee={addEmployee}
                  onDeleteEmployee={deleteEmployee}
                  globalAction={globalAction}
                  setGlobalAction={setGlobalAction}
                  globalSearchTerm={globalSearchTerm}
                  setGlobalSearchTerm={setGlobalSearchTerm}
                />
              )}
              {activeTab === 'employee-profile' && (
                <EmployeeProfile 
                  employee={selectedEmployee} 
                  onBack={handleBackToDirectory} 
                  onUpdateEmployee={updateEmployee}
                  logActivity={logActivity}
                />
              )}
              {activeTab === 'all-assets' && (
                <GlobalAssetPanel
                  logActivity={logActivity}
                  globalAction={globalAction}
                  setGlobalAction={setGlobalAction}
                  globalSearchTerm={globalSearchTerm}
                  setGlobalSearchTerm={setGlobalSearchTerm}
                  focusedAssetId={focusedAssetId}
                  clearFocusedAssetId={() => setFocusedAssetId(null)}
                />
              )}
              {activeTab === 'departments' && <Departments employees={employees} globalAssets={globalAssets} logActivity={logActivity} />}
              {activeTab === 'fire' && <FireExtinguishers logActivity={logActivity} globalSearchTerm={globalSearchTerm} setGlobalSearchTerm={setGlobalSearchTerm} />}
              {activeTab === 'users' && <UserControl />}
              {activeTab === 'barcode' && <BulkBarcodeGenerator />}
            </div>
          </Suspense>
        </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export default App;

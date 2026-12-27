import { Users, Flame, Monitor, Barcode, Settings, LogOut, Home, Building2 } from 'lucide-react';
import { auth, db } from '../firebase';
import { signOut } from 'firebase/auth';
import { doc, deleteDoc } from '../lib/mongoClient';

const Sidebar = ({ activeTab, setActiveTab }) => {
  const handleSignOut = async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        // Delete the session document so Firestore stays clean
        await deleteDoc(doc(db, 'sessions', user.uid));
      }
    } catch (e) {
      // Non-critical: still sign out even if delete fails
      console.error('Failed to clear session doc:', e);
    }
    await signOut(auth);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2>Eduteria Asset Manager</h2>
      </div>

      <nav className="nav-menu">
        <button 
          className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <Home size={20} />
          <span>Dashboard</span>
        </button>

        <button 
          className={`nav-item ${activeTab === 'employees' || activeTab === 'employee-profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('employees')}
        >
          <Users size={20} />
          <span>Employees</span>
        </button>

        <button 
          className={`nav-item ${activeTab === 'departments' ? 'active' : ''}`}
          onClick={() => setActiveTab('departments')}
        >
          <Building2 size={20} />
          <span>Departments</span>
        </button>

        <button 
          className={`nav-item ${activeTab === 'all-assets' ? 'active' : ''}`}
          onClick={() => setActiveTab('all-assets')}
        >
          <Monitor size={20} />
          <span>All Assets</span>
        </button>

        <button 
          className={`nav-item ${activeTab === 'fire' ? 'active' : ''}`}
          onClick={() => setActiveTab('fire')}
        >
          <Flame size={20} />
          <span>Fire Safety</span>
        </button>
        
        <button 
          className={`nav-item ${activeTab === 'barcode' ? 'active' : ''}`}
          onClick={() => setActiveTab('barcode')}
        >
          <Barcode size={20} />
          <span>Barcode Generator</span>
        </button>
        
        <button 
          className={`nav-item ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          <Settings size={20} />
          <span>User Control</span>
        </button>
        <div style={{ flexGrow: 1 }} />
        
        <button 
          className="nav-item"
          onClick={handleSignOut}
          style={{ marginTop: 'auto', color: '#f87171' }}
        >
          <LogOut size={20} />
          <span>Sign Out</span>
        </button>
      </nav>
    </aside>
  );
};

export default Sidebar;

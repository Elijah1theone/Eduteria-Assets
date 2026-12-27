import { useState, useEffect } from 'react';
import { Shield, Key, CheckCircle, Plus, Users, Trash2 } from 'lucide-react';
import { auth as primaryAuth, db } from '../firebase';
import { firebaseConfig } from '../firebase';
import { updatePassword, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { initializeApp } from 'firebase/app';
import { collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp } from '../lib/mongoClient';
import toast from 'react-hot-toast';

// Initialize a secondary Firebase App specifically for creating users without logging out the admin
const secondaryApp = initializeApp(firebaseConfig, "SecondaryApp");
const secondaryAuth = getAuth(secondaryApp);

const UserControl = () => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [users, setUsers] = useState<any[]>([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('Editor');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'user_roles'), (snapshot) => {
      const usersData: any[] = [];
      snapshot.forEach(d => {
        usersData.push({ id: d.id, ...d.data() });
      });
      setUsers(usersData);
    });
    return () => unsub();
  }, []);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    
    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    try {
      await updatePassword(primaryAuth.currentUser!, newPassword);
      setSuccessMsg('Admin password updated successfully!');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      if (err.code === 'auth/requires-recent-login') {
        setErrorMsg('Session expired. Please sign out and sign back in, then try again.');
      } else {
        setErrorMsg('Failed to update password: ' + err.message);
      }
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserEmail || newUserPassword.length < 6) {
      toast.error('Valid email and 6+ char password required.');
      return;
    }
    
    setIsCreating(true);
    try {
      // Create user in Auth using the secondary instance so primary admin isn't logged out
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, newUserEmail, newUserPassword);
      const newUid = userCredential.user.uid;
      
      // Immediately sign out the secondary instance to prevent state issues
      await secondaryAuth.signOut();

      // Save to Firestore roles collection
      await setDoc(doc(db, 'user_roles', newUid), {
        email: newUserEmail,
        role: newUserRole,
        createdAt: serverTimestamp()
      });

      toast.success(`User ${newUserEmail} created as ${newUserRole}!`);
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('Editor');
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to create user: ' + err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteUser = async (id: string, email: string) => {
    if (window.confirm(`Are you sure you want to revoke access for ${email}? This will remove their role assignment.`)) {
      try {
        await deleteDoc(doc(db, 'user_roles', id));
        toast.success(`Access revoked for ${email}`);
      } catch (err: any) {
        toast.error('Failed to remove user: ' + err.message);
      }
    }
  };

  return (
    <>
      <div className="top-bar">
        <h1 className="header-title">User Control & Settings</h1>
      </div>

      <div className="content-area">
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
          
          {/* Admin Credentials Panel */}
          <div className="glass-panel" style={{ padding: '24px', height: 'fit-content' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
              <div style={{ background: 'var(--accent-blue)', padding: '8px', borderRadius: '8px' }}>
                <Key size={20} color="white" />
              </div>
              <h3 style={{ margin: 0 }}>Change Your Password</h3>
            </div>

            {successMsg && (
              <div style={{ background: 'rgba(34, 197, 94, 0.1)', border: '1px solid var(--success)', color: 'var(--success)', padding: '12px', borderRadius: '8px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle size={16} /> {successMsg}
              </div>
            )}

            {errorMsg && (
              <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--danger)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            <form onSubmit={handlePasswordChange}>
              <div className="form-group">
                <label>Current Account Email</label>
                <input type="text" className="form-control" value={primaryAuth.currentUser?.email || "admin"} disabled style={{ opacity: 0.5 }} />
              </div>
              <div className="form-group">
                <label>New Password</label>
                <input 
                  type="password" 
                  className="form-control" 
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required 
                />
              </div>
              <div className="form-group">
                <label>Confirm New Password</label>
                <input 
                  type="password" 
                  className="form-control" 
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required 
                />
              </div>
              
              <button type="submit" className="btn btn-primary" style={{ marginTop: '8px', width: '100%', justifyContent: 'center' }}>
                Update Password
              </button>
            </form>
          </div>

          {/* Create System User Panel */}
          <div className="glass-panel" style={{ padding: '24px', height: 'fit-content' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
              <div style={{ background: 'var(--accent-purple)', padding: '8px', borderRadius: '8px' }}>
                <Shield size={20} color="white" />
              </div>
              <h3 style={{ margin: 0 }}>Create System User</h3>
            </div>

            <form onSubmit={handleCreateUser}>
              <div className="form-group">
                <label>Email Address</label>
                <input 
                  type="email" 
                  className="form-control" 
                  placeholder="user@eduteria.com"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  required 
                />
              </div>
              <div className="form-group">
                <label>Password (Min 6 chars)</label>
                <input 
                  type="password" 
                  className="form-control" 
                  placeholder="Temporary password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  required 
                />
              </div>
              <div className="form-group">
                <label>Clearance Level</label>
                <select 
                  className="form-control" 
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                >
                  <option value="Admin">Admin (Full Access)</option>
                  <option value="Editor">Editor (Can Add/Edit)</option>
                  <option value="Viewer">Viewer (Read Only)</option>
                </select>
              </div>
              
              <button disabled={isCreating} type="submit" className="btn btn-primary" style={{ marginTop: '8px', width: '100%', justifyContent: 'center', background: 'var(--accent-purple)' }}>
                {isCreating ? 'Creating User...' : 'Create Account'}
              </button>
            </form>
          </div>

        </div>

        {/* System Users Table */}
        <div className="glass-panel" style={{ padding: '24px', marginTop: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
            <div style={{ background: 'var(--accent-green)', padding: '8px', borderRadius: '8px' }}>
              <Users size={20} color="white" />
            </div>
            <h3 style={{ margin: 0 }}>System Users</h3>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>Email</th>
                  <th style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>Clearance Role</th>
                  <th style={{ padding: '12px 16px', color: 'var(--text-muted)', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No additional users found.
                    </td>
                  </tr>
                ) : (
                  users.map(u => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: '500' }}>{u.email}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ 
                          padding: '4px 12px', 
                          borderRadius: '20px', 
                          fontSize: '0.8rem',
                          background: u.role === 'Admin' ? 'rgba(239,68,68,0.1)' : u.role === 'Editor' ? 'rgba(59,130,246,0.1)' : 'rgba(16,185,129,0.1)',
                          color: u.role === 'Admin' ? 'var(--danger)' : u.role === 'Editor' ? 'var(--primary)' : 'var(--success)'
                        }}>
                          {u.role}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: '6px', color: 'var(--danger)', borderColor: 'transparent' }}
                          onClick={() => handleDeleteUser(u.id, u.email)}
                          title="Revoke Access"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </>
  );
};

export default UserControl;

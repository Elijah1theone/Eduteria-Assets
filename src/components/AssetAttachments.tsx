import { useState, useRef } from 'react';
import { Upload, X, FileImage, FileText, Download, Trash2, Loader } from 'lucide-react';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { doc, updateDoc, arrayUnion, arrayRemove } from '../lib/mongoClient';
import { storage, auth, db } from '../firebase';
import type { AssetAttachment } from '../types';

interface AssetAttachmentsProps {
  assetId: string;
  attachments: AssetAttachment[];
  logActivity?: (action: string) => Promise<void>;
}

const AssetAttachments = ({ assetId, attachments = [], logActivity }: AssetAttachmentsProps) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Limit to 10MB
    if (file.size > 10 * 1024 * 1024) {
      setError('File is too large. Maximum size is 10MB.');
      return;
    }

    setError('');
    setUploading(true);
    setUploadProgress(0);

    const user = auth.currentUser;
    const userName = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    const storagePath = `assets/${assetId}/${Date.now()}_${file.name}`;
    const storageRef = ref(storage, storagePath);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(Math.round(progress));
      },
      (err) => {
        console.error('Upload error:', err);
        setError('Upload failed. Please try again.');
        setUploading(false);
      },
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          const attachment: AssetAttachment = {
            name: file.name,
            url,
            type: file.type,
            uploadedAt: new Date().toLocaleString(),
            uploadedBy: userName,
            storagePath,
          };
          await updateDoc(doc(db, 'assets', assetId), {
            attachments: arrayUnion(attachment),
          });
          if (logActivity) {
            await logActivity(`uploaded file "${file.name}" to asset ${assetId}`);
          }
        } catch (err) {
          console.error('Firestore update error:', err);
          setError('File uploaded but failed to save metadata. Contact support.');
        } finally {
          setUploading(false);
          setUploadProgress(0);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      }
    );
  };

  const handleDelete = async (attachment: AssetAttachment) => {
    if (!window.confirm(`Delete "${attachment.name}"?`)) return;
    try {
      // Remove from Storage
      const storageRef = ref(storage, attachment.storagePath);
      await deleteObject(storageRef).catch(() => {}); // Don't fail if already deleted
      // Remove from Firestore
      await updateDoc(doc(db, 'assets', assetId), {
        attachments: arrayRemove(attachment),
      });
      if (logActivity) {
        await logActivity(`deleted file "${attachment.name}" from asset ${assetId}`);
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const isImage = (type: string) => type.startsWith('image/');

  return (
    <div style={{ marginTop: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <h4 style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-muted)' }}>
          📎 Attachments ({attachments.length})
        </h4>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            style={{ display: 'none' }}
            accept="image/*,.pdf,.xlsx,.xls,.doc,.docx"
            onChange={handleUpload}
          />
          <button
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? (
              <><Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> Uploading {uploadProgress}%</>
            ) : (
              <><Upload size={14} /> Upload File</>
            )}
          </button>
        </div>
      </div>

      {error && (
        <p style={{ color: 'var(--accent-red)', fontSize: '0.8rem', marginBottom: '8px' }}>{error}</p>
      )}

      {attachments.length === 0 && !uploading && (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: '12px 0' }}>
          No attachments yet. Upload photos, invoices, or warranty documents.
        </p>
      )}

      {/* Attachment Grid */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        {attachments.map((att, idx) => (
          <div
            key={idx}
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '6px',
              width: '110px',
              position: 'relative',
            }}
          >
            {/* Delete button */}
            <button
              onClick={() => handleDelete(att)}
              style={{
                position: 'absolute', top: '4px', right: '4px',
                background: 'rgba(239,68,68,0.15)', border: 'none',
                borderRadius: '4px', padding: '2px', cursor: 'pointer',
                color: 'var(--accent-red)', display: 'flex'
              }}
              title="Delete"
            >
              <X size={10} />
            </button>

            {/* Preview */}
            {isImage(att.type) ? (
              <img
                src={att.url}
                alt={att.name}
                style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '4px' }}
              />
            ) : (
              <div style={{ width: '80px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {att.type === 'application/pdf' ? <FileText size={32} color="var(--accent-blue)" /> : <FileImage size={32} color="var(--accent-blue)" />}
              </div>
            )}

            {/* Name */}
            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'center', wordBreak: 'break-all', lineHeight: 1.2 }}>
              {att.name.length > 20 ? att.name.substring(0, 17) + '...' : att.name}
            </span>

            {/* Download link */}
            <a
              href={att.url}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: '0.65rem', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '2px' }}
            >
              <Download size={10} /> Open
            </a>

            <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
              By {att.uploadedBy}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AssetAttachments;

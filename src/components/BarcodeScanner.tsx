import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

const BarcodeScanner = ({ onScan, onClose }) => {
  const scannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);

  useEffect(() => {
    const scannerId = 'barcode-scanner-region';
    
    // Small delay to ensure the DOM element is mounted
    const timer = setTimeout(() => {
      const html5QrCode = new Html5Qrcode(scannerId);
      html5QrCodeRef.current = html5QrCode;

      html5QrCode.start(
        { facingMode: 'environment' }, // Use rear camera
        {
          fps: 10,
          qrbox: { width: 280, height: 150 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          // On successful scan
          html5QrCode.stop().then(() => {
            onScan(decodedText);
            onClose();
          }).catch(console.error);
        },
        () => {
          // Scan failure — ignore, keep scanning
        }
      ).catch((err) => {
        console.error('Failed to start scanner:', err);
      });
    }, 300);

    return () => {
      clearTimeout(timer);
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.stop().catch(console.error);
      }
    };
  }, [onScan, onClose]);

  return createPortal(
    <div className="modal-overlay" style={{ zIndex: 2000 }}>
      <div style={{
        background: 'var(--bg-dark)',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.1)',
        width: '400px',
        maxWidth: '95vw',
        overflow: 'hidden',
        boxShadow: '0 24px 48px rgba(0,0,0,0.5)',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Camera size={20} color="var(--accent-blue)" />
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Scan Barcode</h3>
          </div>
          <button
            className="btn btn-secondary"
            style={{ padding: '6px' }}
            onClick={() => {
              if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
                html5QrCodeRef.current.stop().catch(console.error);
              }
              onClose();
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scanner Region */}
        <div style={{ padding: '16px' }}>
          <div
            id="barcode-scanner-region"
            ref={scannerRef}
            style={{
              width: '100%',
              borderRadius: '8px',
              overflow: 'hidden',
            }}
          />
          <p style={{
            color: 'var(--text-muted)',
            fontSize: '0.8rem',
            textAlign: 'center',
            marginTop: '12px'
          }}>
            Point your camera at a barcode. It will auto-detect and fill the field.
          </p>
        </div>
      </div>
    </div>, document.body
  );
};

export default BarcodeScanner;

import { useState, useEffect } from 'react';
import Barcode from 'react-barcode';
import { Printer } from 'lucide-react';
import { db } from '../firebase';
import { collection, onSnapshot } from 'firebase/firestore';

const BulkBarcodeGenerator = () => {
  const [allAssets, setAllAssets] = useState([]);

  useEffect(() => {
    let assetsData = [];
    let feData = [];

    const updateAllAssets = () => {
      setAllAssets([...assetsData, ...feData]);
    };

    const unsubAssets = onSnapshot(collection(db, 'assets'), (snapshot) => {
      assetsData = [];
      snapshot.forEach(doc => {
        assetsData.push({ id: doc.id, type: doc.data().type, assignedTo: doc.data().assignedTo });
      });
      updateAllAssets();
    });

    const unsubFE = onSnapshot(collection(db, 'fireExtinguishers'), (snapshot) => {
      feData = [];
      snapshot.forEach(doc => {
        feData.push({ id: doc.id, type: 'Fire Extinguisher', assignedTo: doc.data().location });
      });
      updateAllAssets();
    });

    return () => {
      unsubAssets();
      unsubFE();
    };
  }, []);

  const handlePrint = () => {
    document.body.classList.add('bulk-print');

    // Wait for the DOM to update, then call print
    setTimeout(() => {
      const cleanup = () => {
        document.body.classList.remove('bulk-print');
        window.removeEventListener('afterprint', cleanup);
      };

      window.addEventListener('afterprint', cleanup);
      window.print();
    }, 100);
  };

  return (
    <>
      <div className="top-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 className="header-title">Bulk Barcode Generator</h1>
        <button className="btn btn-primary" onClick={handlePrint}>
          <Printer size={16} /> Print Labels
        </button>
      </div>

      <div className="content-area">
        <div className="glass-panel" style={{ padding: '24px' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
            Click 'Print Labels' to print a physical sheet of Barcodes. You can cut these out and stick them to the assets.
          </p>

          <div className="print-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
            {allAssets.map(asset => (
              <div key={asset.id} className="barcode-label glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'rgba(255,255,255,0.05)' }}>
                <Barcode value={asset.id} width={1.5} height={35} fontSize={12} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};

export default BulkBarcodeGenerator;

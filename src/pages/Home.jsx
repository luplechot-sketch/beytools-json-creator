import React, { useState } from "react";
import { toast } from "react-hot-toast";
import { Download, Layers, Boxes, FileSpreadsheet, ImagePlus } from "lucide-react";
import PiecesManager from "@/components/PiecesManager";
import CombosManager from "@/components/CombosManager";
import ImportFromSheetsModal from "@/components/ImportFromSheetsModal";
import BulkImagesModal from "@/components/BulkImagesModal";
import { exportDatabase } from "@/lib/exportJson";

export default function Home() {
  const [tab, setTab] = useState("pieces");
  const [exporting, setExporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportDatabase();
      toast.success("Database exported");
    } catch (e) {
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-white text-slate-900">
      {/* Header */}
      <header className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
            BX
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-tight">
              BuildX Database Manager
            </h1>
            <p className="text-xs leading-tight text-slate-400">BeyTools</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Import from Sheets
          </button>
          {tab === "pieces" && (
            <button
              onClick={() => setBulkOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ImagePlus className="h-4 w-4" />
              Bulk import images
            </button>
          )}
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exporting ? "Exporting..." : "Export JSON"}
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b px-6">
        <TabButton
          active={tab === "pieces"}
          onClick={() => setTab("pieces")}
          icon={<Boxes className="h-4 w-4" />}
          label="Individual Pieces"
        />
        <TabButton
          active={tab === "combos"}
          onClick={() => setTab("combos")}
          icon={<Layers className="h-4 w-4" />}
          label="Combos"
        />
      </div>

      {/* Content */}
      <main className="flex-1 overflow-hidden">
        {tab === "pieces" ? (
          <PiecesManager key={refreshKey} />
        ) : (
          <CombosManager />
        )}
      </main>

      {importOpen && (
        <ImportFromSheetsModal
          onClose={() => setImportOpen(false)}
          onImported={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {bulkOpen && (
        <BulkImagesModal
          onClose={() => setBulkOpen(false)}
          onImported={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </div>
  );
}

function TabButton({ active, onClick, icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
        active
          ? "border-slate-900 text-slate-900"
          : "border-transparent text-slate-400 hover:text-slate-600"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
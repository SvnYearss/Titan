
import { useState } from 'react';
import Papa from 'papaparse';
import { Upload, ArrowRight, Check, X, FileSpreadsheet, AlertCircle } from 'lucide-react';
import { useAccountStore } from '../../stores/useAccountStore';

interface CSVImportModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function CSVImportModal({ isOpen, onClose }: CSVImportModalProps) {
    const { accounts } = useAccountStore();
    const [step, setStep] = useState(1);
    const [file, setFile] = useState<File | null>(null);
    const [previewData, setPreviewData] = useState<any[]>([]);
    const [headers, setHeaders] = useState<string[]>([]);
    const [mapping, setMapping] = useState({
        date: '',
        description: '',
        amount: '',
        isDebitPositive: true
    });
    const [targetAccount, setTargetAccount] = useState('');
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<{ success: number, failed: number } | null>(null);

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const uploadedFile = e.target.files?.[0];
        if (uploadedFile) {
            setFile(uploadedFile);
            Papa.parse(uploadedFile, {
                header: true,
                preview: 5,
                skipEmptyLines: true,
                complete: (results) => {
                    setHeaders(results.meta.fields || []);
                    setPreviewData(results.data);
                }
            });
        }
    };

    const handleImport = async () => {
        if (!file || !targetAccount) return;
        setImporting(true);

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: async (results) => {
                const transactionsStr = results.data.map((row: any) => {
                    // Normalize Amount
                    let amount = parseFloat(row[mapping.amount]?.replace(/[^0-9.-]+/g, ''));
                    if (isNaN(amount)) return null;

                    // Simple Logic: If Amount is Negative, it's an Expense
                    // Or if "isDebitPositive" is true, a positive number is an expense?
                    // Let's assume standard bank csv: -100 is expense, +100 is income

                    const isExpense = amount < 0;
                    amount = Math.abs(amount);

                    return {
                        description: row[mapping.description] || 'Unknown Transaction',
                        date: new Date(row[mapping.date]).toISOString().split('T')[0],
                        amount: amount,
                        fromAccount: isExpense ? targetAccount : '4001', // Default to Salary if Income (Simplification)
                        toAccount: isExpense ? '6005' : targetAccount, // Default to Misc Expense (Simplification)
                        // In a real app, we'd have a smart matcher here
                    };
                }).filter(t => t !== null);

                // Send to backend
                const result = await window.electron.createTransactionsBatch(transactionsStr);
                setImportResult({ success: result.count || 0, failed: 0 }); // Simplification
                setImporting(false);
                setStep(3);
            }
        });
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden glass-strong flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-6 border-b border-slate-700/50 flex justify-between items-center">
                    <h2 className="text-xl font-bold flex items-center gap-2 text-slate-100">
                        <FileSpreadsheet className="text-primary-400" />
                        CSV Import Wizard
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={20} /></button>
                </div>

                {/* Content */}
                <div className="p-8 overflow-y-auto flex-1">
                    {step === 1 && (
                        <div className="flex flex-col items-center justify-center space-y-6 py-10">
                            <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center">
                                <Upload size={32} className="text-slate-400" />
                            </div>
                            <div className="text-center">
                                <h3 className="text-lg font-medium text-slate-200">Upload your Bank Statement</h3>
                                <p className="text-slate-400 text-sm mt-1">Supports .csv files from major banks</p>
                            </div>
                            <input
                                type="file"
                                accept=".csv"
                                onChange={handleFileUpload}
                                className="block w-full text-sm text-slate-500
                                  file:mr-4 file:py-2 file:px-4
                                  file:rounded-full file:border-0
                                  file:text-sm file:font-semibold
                                  file:bg-primary-500 file:text-white
                                  file:cursor-pointer hover:file:bg-primary-600
                                "
                            />

                            {file && (
                                <div className="w-full bg-slate-800/50 rounded-lg p-4 mt-4">
                                    <p className="text-sm font-medium text-slate-300 mb-2">Preview:</p>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-xs text-left text-slate-400">
                                            <thead>
                                                <tr>{headers.map(h => <th key={h} className="p-1">{h}</th>)}</tr>
                                            </thead>
                                            <tbody>
                                                {previewData.map((row, i) => (
                                                    <tr key={i} className="border-t border-slate-700/30">
                                                        {headers.map(h => <td key={h} className="p-1">{row[h]}</td>)}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="mt-4 flex justify-end">
                                        <button
                                            onClick={() => setStep(2)}
                                            className="btn-premium px-6 py-2 rounded-lg flex items-center gap-2"
                                        >
                                            Next: Map Columns <ArrowRight size={16} />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {step === 2 && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Target Account</label>
                                    <select
                                        value={targetAccount}
                                        onChange={e => setTargetAccount(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 outline-none focus:border-primary-500"
                                    >
                                        <option value="">Select Account...</option>
                                        {accounts.filter(a => a.type === 'asset' || a.type === 'liability').map(acc => (
                                            <option key={acc.id} value={acc.id}>{acc.name} ({acc.type})</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Date Column</label>
                                    <select
                                        value={mapping.date}
                                        onChange={e => setMapping(prev => ({ ...prev, date: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 outline-none focus:border-primary-500"
                                    >
                                        <option value="">Select Column...</option>
                                        {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Description Column</label>
                                    <select
                                        value={mapping.description}
                                        onChange={e => setMapping(prev => ({ ...prev, description: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 outline-none focus:border-primary-500"
                                    >
                                        <option value="">Select Column...</option>
                                        {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Amount Column</label>
                                    <select
                                        value={mapping.amount}
                                        onChange={e => setMapping(prev => ({ ...prev, amount: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 outline-none focus:border-primary-500"
                                    >
                                        <option value="">Select Column...</option>
                                        {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex gap-3 text-yellow-200 text-sm">
                                <AlertCircle size={20} />
                                <p>Note: Negative amounts will be treated as Expenses (Credit Target {'->'} Debit Misc Expense). Positive amounts as Income (Credit Salary {'->'} Debit Target).</p>
                            </div>

                            <div className="flex justify-between pt-6 border-t border-slate-700/50">
                                <button onClick={() => setStep(1)} className="text-slate-400 hover:text-white">Back</button>
                                <button
                                    onClick={handleImport}
                                    disabled={importing || !targetAccount || !mapping.amount || !mapping.date}
                                    className="btn-premium px-6 py-2 rounded-lg flex items-center gap-2 disabled:opacity-50"
                                >
                                    {importing ? 'Importing...' : 'Start Import'} <Check size={16} />
                                </button>
                            </div>
                        </div>
                    )}

                    {step === 3 && (
                        <div className="flex flex-col items-center justify-center py-10 space-y-4">
                            <div className="w-16 h-16 rounded-full bg-green-500/20 text-green-500 flex items-center justify-center">
                                <Check size={32} />
                            </div>
                            <h3 className="text-2xl font-bold text-slate-100">Import Complete!</h3>
                            <p className="text-slate-400">Successfully imported {importResult?.success} transactions.</p>
                            <button
                                onClick={onClose}
                                className="mt-6 btn-premium px-8 py-2 rounded-lg"
                            >
                                Done
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

import { useEffect, useState } from 'react';
import { Plus, TrendingUp, Wallet, RefreshCw, Trash2, Edit2 } from 'lucide-react';
import { StockSearch } from '../components/Investment/StockSearch';
import { StockDetailModal } from '../components/Investment/StockDetailModal';

interface Investment {
    symbol: string;
    quantity: number;
    avgCost: number;
    currentPriceNative: number;
    currentPriceMYR: number;
    currency: string;
    exchangeRate: number;
    marketValueNative: number;
    marketValueMYR: number;
    unrealizedPL: number; // in MYR
    unrealizedPLPercent: number;
    periodChangeNative?: number;
    periodChangePercent?: number;
    periodChangeMYR?: number;
}

interface Portfolio {
    investments: Investment[];
    totalValue: number;
    totalCost: number;
    totalPL: number;
}

export default function InvestmentsPage() {
    const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false); // For Add Investment Modal
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null); // For Stock Detail Modal
    const [editingSymbol, setEditingSymbol] = useState<string | null>(null); // For Edit Mode
    const [timeRange, setTimeRange] = useState<'1d' | '5d' | '1mo' | '6mo' | 'ytd' | '1y'>('1d');

    // Form State
    const [formData, setFormData] = useState({
        accountId: '',
        symbol: '',
        currency: 'MYR',
        quantity: '',
        avgCost: '', // in native currency
    });
    const [lastQuote, setLastQuote] = useState<any>(null);
    const [accounts, setAccounts] = useState<any[]>([]);

    useEffect(() => {
        loadPortfolio();
        loadAccounts();
    }, [timeRange]);

    async function loadPortfolio() {
        setIsRefreshing(true);
        try {
            const data = await window.electron.getPortfolio();
            const enrichedInvestments: Investment[] = [];
            let totalValue = 0;
            let totalCost = 0;

            for (const inv of data.investments) {
                let price = inv.currentPrice;
                let currency = inv.currency || 'MYR';
                let rate = 1;

                // Dynamic Data
                let periodChange = 0;
                let periodChangePercent = 0;

                try {
                    // 1. Get Current Quote (always needed for current value)
                    const quote = await window.electron.getStockQuote(inv.symbol);
                    if (quote && quote.price) {
                        price = quote.price;
                        currency = quote.currency || currency;
                    }

                    // 2. Get FX Rate
                    rate = await window.electron.getExchangeRate(currency, 'MYR');

                    // 3. Calculate Period Change
                    if (timeRange === '1d') {
                        // For 1D, use the quote's regularMarketChange
                        if (quote) {
                            periodChange = quote.change || 0;
                            periodChangePercent = (quote.changePercent || 0) * 100;
                        }
                    } else {
                        // For other ranges, fetch history
                        let interval = '1d';
                        if (timeRange === '5d') interval = '60m';

                        const history = await window.electron.getStockHistory(inv.symbol, timeRange, interval);
                        if (history && history.length > 0) {
                            const startPrice = history[0].close;
                            periodChange = price - startPrice;
                            periodChangePercent = (periodChange / startPrice) * 100;
                        }
                    }

                } catch (e) {
                    console.error('Failed to enrich ' + inv.symbol, e);
                }

                const marketValueNative = price * inv.quantity;
                const marketValueMYR = marketValueNative * rate;
                const costMYR = inv.avgCost * inv.quantity * rate;

                enrichedInvestments.push({
                    ...inv,
                    currentPriceNative: price,
                    currentPriceMYR: price * rate,
                    currency: currency,
                    exchangeRate: rate,
                    marketValueNative: marketValueNative,
                    marketValueMYR: marketValueMYR,
                    unrealizedPL: marketValueMYR - costMYR,
                    unrealizedPLPercent: costMYR > 0 ? ((marketValueMYR - costMYR) / costMYR) * 100 : 0,
                    periodChangeNative: periodChange,
                    periodChangePercent: periodChangePercent,
                    periodChangeMYR: periodChange * rate * inv.quantity
                });

                totalValue += marketValueMYR;
                totalCost += costMYR;
            }

            setPortfolio({
                investments: enrichedInvestments,
                totalValue,
                totalCost,
                totalPL: totalValue - totalCost
            });

        } catch (error) {
            console.error('Failed to load portfolio:', error);
        } finally {
            setIsRefreshing(false);
        }
    }

    async function loadAccounts() {
        try {
            const data = await window.electron.getAccounts();
            setAccounts(data.filter((a: any) => a.name.includes('Investment') || a.type === 'asset'));
        } catch (error) {
            console.error('Failed to load accounts:', error);
        }
    }

    async function handleSymbolSelect(symbol: string) {
        setFormData({ ...formData, symbol });
        try {
            const quote = await window.electron.getStockQuote(symbol);
            if (quote) {
                setLastQuote(quote);
                setFormData(prev => ({
                    ...prev,
                    symbol: quote.symbol,
                    currency: quote.currency || 'MYR',
                    currentPrice: quote.price
                }));
            }
        } catch (e) {
            console.error(e);
        }
    }

    async function handleSaveInvestment(e: React.FormEvent) {
        e.preventDefault();
        try {
            let result;
            if (editingSymbol) {
                // Edit Mode
                result = await window.electron.editInvestment({
                    symbol: formData.symbol,
                    quantity: parseFloat(formData.quantity),
                    avgCost: parseFloat(formData.avgCost),
                    currency: formData.currency,
                });
            } else {
                // Create Mode
                result = await window.electron.createInvestment({
                    accountId: formData.accountId,
                    symbol: formData.symbol,
                    quantity: parseFloat(formData.quantity),
                    avgCost: parseFloat(formData.avgCost),
                    currency: formData.currency,
                    currentPrice: lastQuote?.price || parseFloat(formData.avgCost)
                });
            }

            if (result && !result.success) {
                alert('Operation failed: ' + result.error);
                return;
            }

            setIsModalOpen(false);
            setEditingSymbol(null);
            setFormData({ accountId: '', symbol: '', currency: 'MYR', quantity: '', avgCost: '' });
            setLastQuote(null);
            loadPortfolio();
        } catch (error) {
            alert('Failed to save investment: ' + (error as Error).message);
        }
    }

    function openAddModal() {
        setEditingSymbol(null);
        setFormData({ accountId: '', symbol: '', currency: 'MYR', quantity: '', avgCost: '' });
        setIsModalOpen(true);
    }

    function openEditModal(e: React.MouseEvent, inv: Investment) {
        e.stopPropagation();
        setEditingSymbol(inv.symbol);
        setFormData({
            accountId: 'existing', // Not editable/needed for update in this simplified logic
            symbol: inv.symbol,
            currency: inv.currency,
            quantity: inv.quantity.toString(),
            avgCost: inv.avgCost.toString()
        });
        setIsModalOpen(true);
    }

    async function handleDeleteInvestment(e: React.MouseEvent, symbol: string) {
        e.stopPropagation(); // Prevent row click
        if (confirm(`Are you sure you want to delete ${symbol}? This cannot be undone.`)) {
            try {
                // @ts-ignore
                const result = await window.electron.deleteInvestment(symbol);
                if (result && !result.success) {
                    alert('Failed to delete: ' + result.error);
                } else {
                    loadPortfolio();
                }
            } catch (error) {
                console.error('Failed to delete investment:', error);
                alert(`An error occurred while deleting: ${(error as Error).message}\n\nThis usually happens if the backend hasn't restarted. Please try restarting the app.`);
            }
        }
    }

    return (
        <div className="animate-fadeIn">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-4xl font-bold gradient-text">Investments</h1>
                    <p className="text-slate-400 mt-2">Real-time Portfolio Tracking</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => loadPortfolio()}
                        className={`p-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-white transition-all ${isRefreshing ? 'animate-spin' : ''}`}
                    >
                        <RefreshCw size={20} />
                    </button>
                    <button
                        onClick={openAddModal}
                        className="btn-premium flex items-center gap-2 text-white px-6 py-3 rounded-xl font-medium shadow-2xl shadow-primary-500/40 hover:scale-105 transition-all"
                    >
                        <Plus size={20} />
                        Add Investment
                    </button>
                </div>
            </div>

            {/* Portfolio Summary */}
            {portfolio && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    <div className="glass-strong rounded-xl p-6 border border-blue-500/30 bg-blue-500/5">
                        <div className="flex items-center justify-between mb-4">
                            <p className="text-slate-400 text-sm font-medium uppercase tracking-wider">Total Value (MYR)</p>
                            <div className="p-3 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-lg">
                                <Wallet className="text-white" size={22} />
                            </div>
                        </div>
                        <p className="text-3xl font-bold text-slate-100">
                            RM {portfolio.totalValue.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                        </p>
                    </div>

                    <div className="glass-strong rounded-xl p-6 border border-slate-700/50">
                        {/* Calculate total period P&L sum */}
                        {(() => {
                            const totalPeriodPL = portfolio.investments.reduce((sum, inv) => sum + ((inv as any).periodChangeMYR || 0), 0);
                            const isPos = totalPeriodPL >= 0;
                            return (
                                <>
                                    <div className="flex items-center justify-between mb-4">
                                        <p className="text-slate-400 text-sm font-medium uppercase tracking-wider">{timeRange.toUpperCase()} P&L (MYR)</p>
                                        <TrendingUp className={isPos ? "text-green-400" : "text-red-400"} size={24} />
                                    </div>
                                    <p className={`text-3xl font-bold ${isPos ? 'text-green-400' : 'text-red-400'}`}>
                                        {isPos ? '+' : ''}RM {Math.abs(totalPeriodPL).toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                    </p>
                                </>
                            );
                        })()}
                    </div>

                    <div className={`glass-strong rounded-xl p-6 border ${portfolio.totalPL >= 0 ? 'border-green-500/30 bg-green-500/5' : 'border-red-500/30 bg-red-500/5'}`}>
                        <div className="flex items-center justify-between mb-4">
                            <p className="text-slate-400 text-sm font-medium uppercase tracking-wider">Total Unrealized P&L</p>
                            <div className={`p-3 rounded-xl ${portfolio.totalPL >= 0 ? 'bg-gradient-to-br from-green-500 to-green-600' : 'bg-gradient-to-br from-red-500 to-red-600'} shadow-lg`}>
                                <TrendingUp className="text-white" size={22} />
                            </div>
                        </div>
                        <p className={`text-3xl font-bold ${portfolio.totalPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                            {portfolio.totalPL >= 0 ? '+' : ''}RM {portfolio.totalPL.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                        </p>
                        <p className={`text-sm mt-2 ${portfolio.totalPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                            {portfolio.totalPL >= 0 ? '+' : ''}{portfolio.totalCost > 0 ? ((portfolio.totalPL / portfolio.totalCost) * 100).toFixed(2) : 0}%
                        </p>
                    </div>
                </div>
            )}

            {/* Holdings Table */}
            <div className="glass-strong rounded-xl border border-slate-800/50 overflow-hidden shadow-2xl">
                <div className="p-6 border-b border-slate-800/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <h2 className="text-xl font-semibold text-slate-100">Holdings</h2>

                    {/* Period Selector */}
                    <div className="flex gap-1 bg-slate-800/50 p-1 rounded-lg border border-slate-700/50">
                        {['1d', '5d', '1mo', '6mo', 'ytd', '1y'].map((r) => (
                            <button
                                key={r}
                                onClick={() => setTimeRange(r as any)}
                                className={`
                                    px-3 py-1 rounded-md text-xs font-medium transition-all uppercase
                                    ${timeRange === r
                                        ? 'bg-primary-500 text-white shadow-lg'
                                        : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                                    }
                                `}
                            >
                                {r}
                            </button>
                        ))}
                    </div>
                </div>

                {!portfolio || portfolio.investments.length === 0 ? (
                    <div className="p-12 text-center text-slate-400">
                        <p className="text-lg mb-2">No investments yet</p>
                        <p className="text-sm text-slate-500">Click "Add Investment" to start tracking</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-slate-800/30">
                                <tr>
                                    <th className="p-4 text-left font-medium text-slate-400">Symbol</th>
                                    <th className="p-4 text-right font-medium text-slate-400">Qty</th>
                                    <th className="p-4 text-right font-medium text-slate-400">Avg Price</th>
                                    <th className="p-4 text-right font-medium text-slate-400">Price (Native)</th>
                                    <th className="p-4 text-right font-medium text-slate-400">Value (MYR)</th>
                                    <th className="p-4 text-right font-medium text-slate-400">{timeRange.toUpperCase()} Change</th>
                                    <th className="p-4 text-right font-medium text-slate-400">Total P&L (MYR)</th>
                                    <th className="p-4 text-right font-medium text-slate-400 w-24">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {portfolio.investments.map((inv: any) => (
                                    <tr
                                        key={inv.symbol}
                                        onClick={() => setSelectedSymbol(inv.symbol)}
                                        className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors cursor-pointer group"
                                    >
                                        <td className="p-4">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-slate-200 group-hover:text-primary-400 transition-colors">{inv.symbol}</span>
                                                <span className="text-xs text-slate-500">{inv.currency}</span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right text-slate-300">{inv.quantity.toLocaleString()}</td>
                                        <td className="p-4 text-right text-slate-300">
                                            {inv.currency} {inv.avgCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex flex-col items-end">
                                                <span className="text-slate-200">{inv.currentPriceNative.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right font-medium text-slate-200">
                                            RM {inv.marketValueMYR.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className={`flex flex-col items-end ${inv.periodChangePercent >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                                <span className="text-sm font-medium">
                                                    {inv.periodChangePercent >= 0 ? '+' : ''}{inv.periodChangePercent?.toFixed(2) || '0.00'}%
                                                </span>
                                                <span className="text-xs opacity-70">
                                                    {inv.periodChangeNative >= 0 ? '+' : ''}{inv.periodChangeNative?.toFixed(2) || '0.00'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className={`flex flex-col items-end ${inv.unrealizedPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                                <span className="font-medium">{inv.unrealizedPL >= 0 ? '+' : ''}RM {inv.unrealizedPL.toLocaleString('en-MY', { minimumFractionDigits: 2 })}</span>
                                                <span className="text-xs opacity-70">
                                                    {inv.unrealizedPLPercent.toFixed(2)}%
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    onClick={(e) => openEditModal(e, inv)}
                                                    className="p-2 text-slate-500 hover:text-blue-400 hover:bg-blue-400/10 rounded-lg transition-colors"
                                                    title="Edit Holding"
                                                >
                                                    <Edit2 size={18} />
                                                </button>
                                                <button
                                                    onClick={(e) => handleDeleteInvestment(e, inv.symbol)}
                                                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                                                    title="Delete Holding"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Stock Detail Modal */}
            {selectedSymbol && (
                <StockDetailModal
                    symbol={selectedSymbol}
                    onClose={() => setSelectedSymbol(null)}
                />
            )}

            {/* Add Investment Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn">
                    <div className="glass-strong rounded-2xl border border-slate-800/50 w-full max-w-lg shadow-2xl">
                        <div className="flex items-center justify-between p-6 border-b border-slate-800/50">
                            <h2 className="text-2xl font-bold gradient-text">
                                {editingSymbol ? 'Edit Investment' : 'Add Investment'}
                            </h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-slate-400 hover:text-slate-200 transition-colors hover:rotate-90 transform duration-200"
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={handleSaveInvestment} className="p-6 space-y-4">
                            {!editingSymbol && (
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        Account <span className="text-red-400">*</span>
                                    </label>
                                    <select
                                        required
                                        value={formData.accountId}
                                        onChange={(e) => setFormData({ ...formData, accountId: e.target.value })}
                                        className="w-full"
                                    >
                                        <option value="">Select account</option>
                                        {accounts.map((account) => (
                                            <option key={account.id} value={account.id}>
                                                {account.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Stock Symbol <span className="text-red-400">*</span>
                                </label>
                                {editingSymbol ? (
                                    <input
                                        type="text"
                                        value={formData.symbol}
                                        disabled
                                        className="w-full bg-slate-800/50 text-slate-400 cursor-not-allowed border border-slate-700/50 rounded-lg p-3"
                                    />
                                ) : (
                                    <>
                                        <StockSearch onSelect={handleSymbolSelect} />
                                        {formData.symbol && (
                                            <div className="mt-2 p-3 bg-slate-800/50 rounded-lg flex justify-between items-center text-sm">
                                                <span className="text-primary-400 font-bold">{formData.symbol}</span>
                                                <span className="text-slate-400">{formData.currency}</span>
                                                {lastQuote && (
                                                    <span className="text-green-400">
                                                        Curr: {lastQuote.price}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        Quantity <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        step="0.0001"
                                        required
                                        value={formData.quantity}
                                        onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                                        className="w-full"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        Avg Cost ({formData.currency}) <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        value={formData.avgCost}
                                        onChange={(e) => setFormData({ ...formData, avgCost: e.target.value })}
                                        className="w-full"
                                    />
                                </div>
                            </div>

                            <div className="flex gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 bg-slate-800/50 hover:bg-slate-700/70 border border-slate-700 text-slate-300 py-3 rounded-xl font-medium transition-all"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 btn-premium text-white py-3 rounded-xl font-medium transition-all hover:scale-105"
                                >
                                    {editingSymbol ? 'Save Changes' : 'Confirm Add'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
